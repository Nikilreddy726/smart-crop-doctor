// Fast HSV + Excess-Green plant leaf verifier with photo quality checks
const rgbToHsv = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const v = max;
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, v];
};

export const verifyPlantImage = (imageUrl) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageUrl;

    img.onload = () => {
      const SIZE = 128;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = SIZE;
      canvas.height = SIZE;

      if (!ctx) {
        resolve({
          isPlant: true,
          message: 'Image verification skipped.',
          quality: { score: 80, warnings: [], brightness: 128, leafCoverage: 50 }
        });
        return;
      }

      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
      const totalPixels = SIZE * SIZE;

      let greenCount = 0;
      let foliageWarnCount = 0; // yellow / brown / rust diseased leaf tissue
      let skyCount = 0;
      let skinCount = 0;
      let brightnessSum = 0;
      const gray = new Float32Array(totalPixels);

      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[p] = luma;
        brightnessSum += luma;

        const [h, s, v] = rgbToHsv(r, g, b);
        const exg = 2 * g - r - b;

        if (h >= 185 && h <= 255 && s > 0.22 && v > 0.35) {
          skyCount++;
        } else if (h >= 5 && h <= 32 && s >= 0.22 && s <= 0.68 && v >= 0.32 && v <= 0.92 && r > g + 16 && g > b + 6) {
          skinCount++;
        }

        if ((exg > 16 || (h >= 70 && h <= 165 && s > 0.18)) && v > 0.12 && v < 0.96) {
          greenCount++;
        } else if (
          ((h >= 34 && h < 70 && s >= 0.24 && v >= 0.26) || // yellow chlorosis
           (h >= 8 && h < 42 && s >= 0.20 && v >= 0.10 && v < 0.75)) // brown/rust lesions
        ) {
          foliageWarnCount++;
        }
      }

      // Rough sharpness proxy (Laplacian variance)
      let lapSum = 0;
      let lapSq = 0;
      let lapN = 0;
      for (let y = 1; y < SIZE - 1; y++) {
        for (let x = 1; x < SIZE - 1; x++) {
          const i = y * SIZE + x;
          const lap = gray[i - SIZE] + gray[i + SIZE] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
          lapSum += lap;
          lapSq += lap * lap;
          lapN++;
        }
      }
      const lapMean = lapSum / Math.max(lapN, 1);
      const sharpness = Math.max(0, lapSq / Math.max(lapN, 1) - lapMean * lapMean);

      const brightness = brightnessSum / totalPixels;
      const greenRatio = greenCount / totalPixels;
      const totalFoliage = (greenCount + foliageWarnCount) / totalPixels;
      const skyRatio = skyCount / totalPixels;
      const skinRatio = skinCount / totalPixels;

      const warnings = [];
      let score = 100;
      if (sharpness < 110) {
        warnings.push('Slightly blurry photo — hold steady closer to the leaf.');
        score -= 18;
      }
      if (brightness < 55) {
        warnings.push('Low lighting detected — natural daylight improves accuracy.');
        score -= 16;
      } else if (brightness > 220) {
        warnings.push('Overexposed image — avoid harsh glare or flash.');
        score -= 12;
      }
      if (totalFoliage < 0.22) {
        warnings.push('Leaf looks small in frame — capture from 15–20 cm away.');
        score -= 16;
      }
      score = Math.max(25, Math.min(100, score));

      const quality = {
        score,
        brightness: Math.round(brightness),
        sharpness: Math.round(sharpness),
        leafCoverage: Math.round(totalFoliage * 100),
        warnings
      };

      if (skinRatio > 0.28 && greenRatio < 0.14) {
        resolve({
          isPlant: false,
          message: 'Human skin detected instead of a plant leaf. Please photograph the crop leaf closely.',
          quality
        });
        return;
      }

      if (skyRatio > 0.50 && greenRatio < 0.15) {
        resolve({
          isPlant: false,
          message: 'Too much sky in frame. Please move closer so the leaf fills the box.',
          quality
        });
        return;
      }

      // Accept both healthy green leaves AND heavily diseased yellow/brown leaves
      if (greenRatio >= 0.08 || totalFoliage >= 0.18) {
        resolve({
          isPlant: true,
          message: 'Valid plant leaf detected.',
          quality
        });
      } else {
        resolve({
          isPlant: false,
          message: "This doesn't appear to be a plant leaf. Please upload a clear close-up photo of the affected leaf.",
          quality
        });
      }
    };

    img.onerror = () => {
      resolve({
        isPlant: false,
        message: 'Unable to process image. Please try uploading a different JPG, PNG, or WEBP photo.',
        quality: { score: 0, warnings: ['Could not decode image file.'], brightness: 0, leafCoverage: 0 }
      });
    };
  });
};
