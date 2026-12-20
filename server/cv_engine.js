const { Jimp, intToRGBA } = require('jimp');

const DISEASE_DATABASE = {
    healthy: {
        name: "Healthy",
        scientific_name: "No Pathogen Detected",
        pathogen: "None",
        crops: ["All Crops"],
        severity: "None",
        urgency: "Routine Monitoring",
        symptoms: [
            "Uniform vibrant green leaf lamina",
            "No necrotic spots, water-soaked lesions, or fungal dusting",
            "Normal turgor and intact leaf margins"
        ],
        spread_risk: "Low — maintain regular scouting during humid spells.",
        recommendations: {
            pesticides: [],
            organic_solutions: [
                "Apply preventive neem oil (3 ml/L) every 15–20 days during humid weather.",
                "Maintain soil health with well-decomposed vermicompost or FYM."
            ],
            preventive_steps: [
                "Inspect undersides of leaves weekly for early pest or spore signs.",
                "Irrigate at the root zone in the morning so foliage dries quickly.",
                "Apply balanced NPK and micronutrients based on soil test reports."
            ]
        }
    },
    powdery_mildew: {
        name: "Powdery Mildew",
        scientific_name: "Podosphaera xanthii / Erysiphe cichoracearum",
        pathogen: "Fungal",
        crops: ["Tomato", "Cotton", "Beans", "Grapes", "Chilli", "Wheat", "Mango"],
        severity: "Medium",
        urgency: "Treat within 2–3 days",
        symptoms: [
            "White to grayish dusty powdery patches on upper leaf surfaces",
            "Affected leaves may curl upward, yellow, and dry prematurely",
            "Patches spread rapidly in warm days with cool humid nights"
        ],
        spread_risk: "High in moderate temps (20–28°C) with high humidity & poor airflow.",
        recommendations: {
            pesticides: [
                "Wettable Sulfur 80% WP (2–3 g/L water) — avoid spraying above 35°C",
                "Hexaconazole 5% EC (1 ml/L) or Myclobutanil 10% WP (0.5 g/L)",
                "Azoxystrobin 23% SC (1 ml/L) for severe outbreaks"
            ],
            organic_solutions: [
                "Baking soda spray (5 g + 2 ml mild soap/L water).",
                "Diluted milk spray (1:9 milk to water) in morning sunlight.",
                "Cold-pressed neem oil (3–5 ml/L with emulsifier)."
            ],
            preventive_steps: [
                "Prune dense lower foliage to improve air circulation.",
                "Avoid excessive nitrogen fertilizer.",
                "Remove and destroy heavily coated leaves away from the field."
            ]
        }
    },
    early_blight: {
        name: "Early Blight",
        scientific_name: "Alternaria solani",
        pathogen: "Fungal",
        crops: ["Tomato", "Potato", "Chilli", "Brinjal"],
        severity: "High",
        urgency: "Treat within 24–48 hours",
        symptoms: [
            "Dark brown spots with concentric 'target-board' rings",
            "Yellow chlorotic halo surrounding older lesions on lower leaves",
            "Progressive leaf drop moving upward from bottom of plant"
        ],
        spread_risk: "High during warm weather (24–29°C) with alternating wet and dry periods.",
        recommendations: {
            pesticides: [
                "Mancozeb 75% WP (2.5 g/L water) at first symptom",
                "Chlorothalonil 75% WP (2 g/L water) every 7–10 days",
                "Azoxystrobin + Difenoconazole (1 ml/L) for advanced infection"
            ],
            organic_solutions: [
                "Trichoderma viride or Bacillus subtilis bio-fungicide (5 g/L).",
                "Copper oxychloride / Bordeaux mixture (1%).",
                "Neem oil (3 ml/L) plus prompt removal of lower blighted leaves."
            ],
            preventive_steps: [
                "Stake plants and mulch soil to prevent spore splash.",
                "Prefer drip irrigation over overhead watering.",
                "Rotate away from tomato/potato/brinjal for 2–3 years."
            ]
        }
    },
    late_blight: {
        name: "Late Blight",
        scientific_name: "Phytophthora infestans",
        pathogen: "Oomycete (Fungal-like)",
        crops: ["Potato", "Tomato"],
        severity: "Critical",
        urgency: "Immediate action required today",
        symptoms: [
            "Large irregular dark brown to purplish-black water-soaked blotches",
            "Lesions expand rapidly across leaf margins and tips",
            "White fuzzy growth under leaves during high humidity"
        ],
        spread_risk: "Extreme during cool (12–22°C), cloudy, rainy, or foggy weather.",
        recommendations: {
            pesticides: [
                "Metalaxyl + Mancozeb / Ridomil Gold (2.5 g/L water)",
                "Cymoxanil + Mancozeb (3 g/L water) for curative control",
                "Dimethomorph 50% WP (1 g/L) alternated with Chlorothalonil"
            ],
            organic_solutions: [
                "Preventive Copper Hydroxide or Bordeaux mixture before rain.",
                "Immediately bag and destroy heavily infected leaves/plants.",
                "Apply potassium silicate foliar strengthening spray early."
            ],
            preventive_steps: [
                "Plant certified disease-free seed tubers/seedlings.",
                "Ensure good field drainage.",
                "Destroy crop residue and volunteer plants after harvest."
            ]
        }
    },
    bacterial_blight: {
        name: "Bacterial Blight",
        scientific_name: "Xanthomonas oryzae / X. axonopodis",
        pathogen: "Bacterial",
        crops: ["Cotton", "Rice", "Beans", "Tomato", "Chilli"],
        severity: "High",
        urgency: "Treat within 24–48 hours",
        symptoms: [
            "Angular water-soaked spots or yellowing from leaf tips/margins",
            "Yellow halos around dark necrotic lesions drying to straw-brown",
            "Worse after wind-driven rain or overhead irrigation"
        ],
        spread_risk: "High in warm (25–34°C), humid, rainy, and windy conditions.",
        recommendations: {
            pesticides: [
                "Copper Oxychloride 50% WP (2.5–3 g/L water)",
                "Kasugamycin 3% SL (2 ml/L) for bacterial blight suppression"
            ],
            organic_solutions: [
                "Pseudomonas fluorescens foliar spray (5 g/L water).",
                "Copper soap fungicide per label dosage.",
                "Avoid working in wet fields and remove severely blighted shoots."
            ],
            preventive_steps: [
                "Use certified pathogen-free seed.",
                "Avoid excess urea/nitrogen during active outbreaks.",
                "Sanitize pruning tools between rows."
            ]
        }
    },
    septoria_leaf_spot: {
        name: "Septoria Leaf Spot",
        scientific_name: "Septoria lycopersici / Cercospora spp.",
        pathogen: "Fungal",
        crops: ["Tomato", "Wheat", "Groundnut", "Beans", "Rice"],
        severity: "Medium",
        urgency: "Treat within 2–3 days",
        symptoms: [
            "Numerous tiny circular brown-to-gray spots scattered on leaves",
            "Dark margins with pale centers containing tiny black speckles",
            "Lower leaves yellow and drop early"
        ],
        spread_risk: "High with prolonged leaf wetness, heavy dew, and rain splash.",
        recommendations: {
            pesticides: [
                "Chlorothalonil 75% WP (2 g/L water) every 7–10 days",
                "Mancozeb 75% WP (2.5 g/L water) rotating with Copper fungicide"
            ],
            organic_solutions: [
                "Organic copper spray at 7-day intervals in rainy weather.",
                "Bacillus subtilis bio-fungicide for emerging foliage.",
                "Remove infected lower leaves cleanly."
            ],
            preventive_steps: [
                "Mulch soil to prevent rain splash.",
                "Space rows to speed morning leaf drying.",
                "Rotate non-host crops for 2 seasons."
            ]
        }
    },
    leaf_rust: {
        name: "Leaf Rust",
        scientific_name: "Puccinia triticina / Phakopsora spp.",
        pathogen: "Fungal (Biotrophic)",
        crops: ["Wheat", "Maize", "Groundnut", "Beans", "Cotton"],
        severity: "Medium",
        urgency: "Treat within 2–4 days",
        symptoms: [
            "Small orange, cinnamon, or reddish-brown raised pustules",
            "Powdery rust spores rub off on fingers",
            "Surrounding leaf tissue yellows under heavy infection"
        ],
        spread_risk: "High in cool-to-warm humid weather (15–25°C) with light wind.",
        recommendations: {
            pesticides: [
                "Propiconazole 25% EC (1 ml/L water) at early pustule stage",
                "Tebuconazole 25.9% EC (1 ml/L) or Azoxystrobin (1 ml/L)"
            ],
            organic_solutions: [
                "Wettable sulfur spray (2 g/L) in cool mornings.",
                "Neem oil (3 ml/L) to suppress spore germination.",
                "Clear alternate weed hosts near field bunds."
            ],
            preventive_steps: [
                "Select rust-resistant hybrids.",
                "Avoid excessive nitrogen application.",
                "Scout downwind field edges first."
            ]
        }
    },
    anthracnose: {
        name: "Anthracnose",
        scientific_name: "Colletotrichum gloeosporioides",
        pathogen: "Fungal",
        crops: ["Chilli", "Beans", "Mango", "Banana", "Grapes", "Tomato"],
        severity: "Medium",
        urgency: "Treat within 2–3 days",
        symptoms: [
            "Sunken dark brown or black irregular spots on leaves/stems/fruits",
            "Lesions merge along veins and leaf edges in wet weather",
            "May cause tip dieback or fruit rot"
        ],
        spread_risk: "High in warm (25–30°C), wet, rainy weather.",
        recommendations: {
            pesticides: [
                "Carbendazim 50% WP (1 g/L) or Captan 50% WP (2 g/L)",
                "Azoxystrobin 23% SC (1 ml/L) or Difenoconazole 25% EC (0.5 ml/L)"
            ],
            organic_solutions: [
                "Trichoderma harzianum bio-fungicide (5 g/L).",
                "Neem oil (3 ml/L) and pruning dead twigs/fruits."
            ],
            preventive_steps: [
                "Use certified disease-free seed.",
                "Improve field drainage.",
                "Destroy infected plant debris after harvest."
            ]
        }
    },
    verticillium_wilt: {
        name: "Verticillium / Fusarium Wilt",
        scientific_name: "Verticillium dahliae / Fusarium oxysporum",
        pathogen: "Soil-borne Fungal",
        crops: ["Cotton", "Tomato", "Potato", "Banana", "Chilli"],
        severity: "High",
        urgency: "Isolate & protect soil immediately",
        symptoms: [
            "V-shaped yellowing and browning along leaf margins",
            "One-sided wilting even when soil is moist",
            "Lower leaves dry brown and stay attached"
        ],
        spread_risk: "Soil-borne — persists for years in infected beds.",
        recommendations: {
            pesticides: [
                "Soil drench Carbendazim 50% WP (1.5–2 g/L) around root zone"
            ],
            organic_solutions: [
                "Trichoderma viride enriched compost (2.5 kg/acre).",
                "Summer soil solarization for 4–6 weeks.",
                "Remove and destroy wilted plants including roots."
            ],
            preventive_steps: [
                "Use wilt-resistant hybrids or grafted seedlings.",
                "Rotate with grasses/cereals for 3–4 years."
            ]
        }
    },
    nitrogen_deficiency: {
        name: "Nitrogen Deficiency (Chlorosis)",
        scientific_name: "Macronutrient Deficiency (N)",
        pathogen: "Nutrient Deficiency",
        crops: ["All Crops"],
        severity: "Medium",
        urgency: "Correct within 3–5 days",
        symptoms: [
            "Uniform pale green to golden yellowing across leaf blades",
            "Starts on older lower leaves while younger tips stay greener",
            "Stunted vigor and thin stems"
        ],
        spread_risk: "Non-contagious — caused by leaching or low organic matter.",
        recommendations: {
            pesticides: [
                "No pesticide needed — nutritional deficiency.",
                "Foliar Urea 1–2% spray (10–20 g/L water) for quick recovery",
                "Water-soluble NPK 19:19:19 (5 g/L)"
            ],
            organic_solutions: [
                "Top-dress vermicompost or well-rotted FYM.",
                "Apply neem cake or legume green manure."
            ],
            preventive_steps: [
                "Split nitrogen doses across vegetative stages.",
                "Prevent waterlogging and run seasonal soil tests."
            ]
        }
    },
    not_a_crop: {
        name: "Not a Crop",
        scientific_name: "",
        pathogen: "Unknown",
        crops: ["Unknown Object"],
        severity: "None",
        urgency: "Re-upload a clear leaf photo",
        symptoms: [
            "Insufficient plant leaf tissue detected in frame",
            "Image may be a non-plant object, screenshot, or too dark/blurry"
        ],
        spread_risk: "N/A",
        recommendations: {
            pesticides: [],
            organic_solutions: [],
            preventive_steps: [
                "Hold camera 15–20 cm from a single affected leaf.",
                "Use natural daylight and avoid harsh glare.",
                "Keep the leaf centered against a plain background."
            ]
        }
    }
};

function rgbToHsv(r, g, b) {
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
}

async function analyzeCropImage(buffer, cropHint = "") {
    const SIZE = 192;
    const total = SIZE * SIZE;
    const image = await Jimp.read(buffer);
    image.resize({ w: SIZE, h: SIZE });

    const greenMask = new Uint8Array(total);
    const yellowMask = new Uint8Array(total);
    const rustMask = new Uint8Array(total);
    const brownMask = new Uint8Array(total);
    const darkMask = new Uint8Array(total);
    const paleMask = new Uint8Array(total);
    const grayArr = new Float32Array(total);
    const satArr = new Float32Array(total);
    const valArr = new Float32Array(total);
    const skyMask = new Uint8Array(total);

    let uniqueCount = 0;
    const uniqueSet = new Set();
    let pureCount = 0;
    let skinCount = 0;
    let skyCount = 0;
    let greenSum = 0;
    let brightnessSum = 0;

    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const idx = y * SIZE + x;
            const { r, g, b } = intToRGBA(image.getPixelColor(x, y));
            uniqueSet.add((r << 16) | (g << 8) | b);

            const gray = 0.299 * r + 0.587 * g + 0.114 * b;
            grayArr[idx] = gray;
            brightnessSum += gray;

            const [h, s, v] = rgbToHsv(r, g, b);
            satArr[idx] = s;
            valArr[idx] = v;
            const exg = 2 * g - r - b;

            if ((r < 2 && g < 2 && b < 2) || (r > 253 && g > 253 && b > 253)) pureCount++;
            if (h >= 185 && h <= 255 && s > 0.22 && v > 0.35) { skyMask[idx] = 1; skyCount++; continue; }
            if (h >= 5 && h <= 32 && s >= 0.22 && s <= 0.68 && v >= 0.32 && v <= 0.92 && r > g + 16 && g > b + 6) skinCount++;

            if ((exg > 18 || (h >= 72 && h <= 165 && s > 0.18)) && v > 0.14 && v < 0.96) {
                greenMask[idx] = 1; greenSum++;
            } else if (h >= 62 && h <= 95 && s >= 0.16 && s <= 0.55 && v >= 0.42) {
                paleMask[idx] = 1;
            } else if (h >= 34 && h < 68 && s >= 0.24 && v >= 0.28) {
                yellowMask[idx] = 1;
            } else if (h >= 10 && h < 34 && s >= 0.38 && v >= 0.22 && v <= 0.85) {
                rustMask[idx] = 1;
            } else if (h >= 8 && h <= 42 && s >= 0.18 && v >= 0.08 && v < 0.48) {
                brownMask[idx] = 1;
            } else if (v < 0.22 && s < 0.55 && exg < 10) {
                darkMask[idx] = 1;
            }
        }
    }
    uniqueCount = uniqueSet.size;

    // Strict 4-direction leaf-interior check so white/gray backgrounds & dark soil never trigger false mildew/blight
    const isFoliageBase = (idx) => greenMask[idx] || paleMask[idx] || yellowMask[idx] || rustMask[idx] || brownMask[idx];
    const isInterior = (x, y) => {
        const R = 10;
        let hasL = false, hasR = false, hasU = false, hasD = false;
        for (let d = 1; d <= R; d++) {
            if (!hasL && x - d >= 0 && isFoliageBase(y * SIZE + (x - d))) hasL = true;
            if (!hasR && x + d < SIZE && isFoliageBase(y * SIZE + (x + d))) hasR = true;
            if (!hasU && y - d >= 0 && isFoliageBase((y - d) * SIZE + x)) hasU = true;
            if (!hasD && y + d < SIZE && isFoliageBase((y + d) * SIZE + x)) hasD = true;
            if (hasL && hasR && hasU && hasD) return true;
        }
        return false;
    };

    let healthyCnt = 0, paleCnt = 0, yellowCnt = 0, rustCnt = 0, brownCnt = 0, darkCnt = 0, whiteCnt = 0;
    let leafCnt = 0, leafHueSum = 0, leafHueCnt = 0;
    let grayLeafSum = 0, grayLeafSq = 0;

    const leafMask = new Uint8Array(total);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const idx = y * SIZE + x;
            const isBase = isFoliageBase(idx);
            const candidateWhite = !isBase && satArr[idx] < 0.14 && valArr[idx] > 0.72 && !skyMask[idx];
            const candidateDark = !isBase && darkMask[idx];
            const enclosed = (candidateWhite || candidateDark) && isInterior(x, y);

            if (isBase) {
                leafMask[idx] = 1;
                leafCnt++;
                if (greenMask[idx]) healthyCnt++;
                else if (paleMask[idx]) paleCnt++;
                else if (yellowMask[idx]) yellowCnt++;
                else if (rustMask[idx]) rustCnt++;
                else if (brownMask[idx]) brownCnt++;
                grayLeafSum += grayArr[idx];
                grayLeafSq += grayArr[idx] * grayArr[idx];
            } else if (candidateWhite && enclosed) {
                leafMask[idx] = 1; leafCnt++; whiteCnt++;
                grayLeafSum += grayArr[idx]; grayLeafSq += grayArr[idx] * grayArr[idx];
            } else if (candidateDark && enclosed) {
                leafMask[idx] = 1; leafCnt++; darkCnt++;
                grayLeafSum += grayArr[idx]; grayLeafSq += grayArr[idx] * grayArr[idx];
            }
            if (greenMask[idx] || yellowMask[idx]) {
                const { r, g, b } = intToRGBA(image.getPixelColor(x, y));
                leafHueSum += rgbToHsv(r, g, b)[0];
                leafHueCnt++;
            }
        }
    }

    const leafCoverage = leafCnt / total;
    const meanBrightness = brightnessSum / total;
    const uniqueRatio = uniqueCount / total;
    const pureRatio = pureCount / total;
    const skinRatio = skinCount / total;
    const skyRatio = skyCount / total;
    const greenOverall = greenSum / total;
    const meanGray = leafCnt > 0 ? grayLeafSum / leafCnt : meanBrightness;
    const stdGray = leafCnt > 0 ? Math.sqrt(Math.max(0, grayLeafSq / leafCnt - meanGray * meanGray)) : 0;

    // 32x32 overlay grid for Plantix-style pixel heatmap toggle
    const cell = SIZE / 32;
    const overlay_grid = [];
    for (let gy = 0; gy < 32; gy++) {
        const row = [];
        for (let gx = 0; gx < 32; gx++) {
            let nC = 0, rC = 0, wC = 0, yC = 0, hC = 0;
            for (let y = gy * cell; y < (gy + 1) * cell; y++) {
                for (let x = gx * cell; x < (gx + 1) * cell; x++) {
                    const idx = y * SIZE + x;
                    if (!leafMask[idx]) continue;
                    if (brownMask[idx] || darkMask[idx]) nC++;
                    else if (rustMask[idx]) rC++;
                    else if (yellowMask[idx]) yC++;
                    else if (greenMask[idx] || paleMask[idx]) hC++;
                    else wC++;
                }
            }
            const area = cell * cell;
            if (nC > area * 0.22) row.push(3);
            else if (rC > area * 0.22) row.push(4);
            else if (wC > area * 0.24) row.push(5);
            else if (yC > area * 0.28) row.push(2);
            else if (hC > area * 0.28) row.push(1);
            else row.push(0);
        }
        overlay_grid.push(row);
    }

    const warnings = [];
    let qualityScore = 100;
    if (meanBrightness < 55) { warnings.push("Lighting is too dark — retake in natural daylight."); qualityScore -= 16; }
    else if (meanBrightness > 218) { warnings.push("Image is overexposed — avoid direct glare or flash."); qualityScore -= 12; }
    if (leafCoverage < 0.20) { warnings.push("Leaf fills a small part of the frame — move closer (15–20 cm)."); qualityScore -= 16; }
    qualityScore = Math.max(25, Math.min(100, qualityScore));

    if (uniqueRatio < 0.04 || pureRatio > 0.40 || stdGray < 12 || (skinRatio > 0.22 && greenOverall < 0.15) || (skyRatio > 0.45 && greenOverall < 0.15) || leafCoverage < 0.09) {
        const info = DISEASE_DATABASE.not_a_crop;
        return {
            engine: "node-cv-v3",
            disease: info.name,
            scientific_name: "",
            pathogen: "Unknown",
            crop: "Unknown Object",
            severity: "None",
            urgency: info.urgency,
            confidence: 0,
            symptoms: info.symptoms,
            spread_risk: info.spread_risk,
            alternatives: [],
            recommendations: info.recommendations,
            quality: { score: qualityScore, warnings, brightness: Number(meanBrightness.toFixed(1)), leaf_coverage: Number((leafCoverage * 100).toFixed(1)) },
            analysis: { health_index: 0, chlorosis_index: 0, necrosis_index: 0, rust_index: 0, powdery_index: 0, affected_area: 0, leaf_coverage: Number((leafCoverage * 100).toFixed(1)) },
            overlay_grid
        };
    }

    const denom = Math.max(leafCnt, 1);
    const h = healthyCnt / denom;
    const p = paleCnt / denom;
    const y = yellowCnt / denom;
    const ru = rustCnt / denom;
    const br = brownCnt / denom;
    const dk = darkCnt / denom;
    const ne = Math.min(1, br + dk);
    const wh = whiteCnt / denom;

    const avgHue = leafHueCnt > 0 ? leafHueSum / leafHueCnt : 110;
    const cropName = (cropHint && cropHint.toLowerCase() !== 'auto')
        ? cropHint.trim()
        : (avgHue >= 118 && avgHue <= 165 ? "Cotton / Broadleaf Crop" : avgHue >= 85 ? "Tomato / Potato" : "Rice / Wheat / Maize");

    const scores = {
        healthy: Math.max(0.01, h * 1.4 - (ne * 2.4 + ru * 2 + y * 1.1 + wh * 1.8) * 1.5),
        powdery_mildew: wh * 3.8 + (wh > 0.07 && h > 0.2 ? 0.35 : 0) - (ne > 0.25 ? 0.45 : 0),
        late_blight: dk * 3.4 + ne * 2.0 + (ne > 0.16 ? 0.28 : 0),
        early_blight: br * 2.6 + Math.min(y, 0.3) * 1.4 + (br > 0.05 && y > 0.05 ? 0.3 : 0),
        leaf_rust: ru * 4.0 + (ru > 0.06 ? 0.26 : 0),
        septoria_leaf_spot: br * 2.0 + Math.min(y, 0.25) * 0.9 + (ne > 0.04 && ne < 0.25 ? 0.2 : 0),
        bacterial_blight: y * 1.7 + br * 1.6 + dk * 1.2 + (y > 0.1 && ne > 0.06 ? 0.28 : 0),
        anthracnose: br * 2.1 + dk * 1.5 + (ne > 0.04 && ne < 0.22 ? 0.18 : 0),
        verticillium_wilt: br * 1.9 + y * 1.5 + (br > 0.12 && ru < 0.08 && wh < 0.06 ? 0.26 : 0),
        nitrogen_deficiency: (y * 2.4 + p * 1.8) + ((y + p) > 0.2 && ne < 0.06 ? 0.35 : 0) - ne * 2.8
    };

    const ranked = Object.entries(scores)
        .map(([k, v]) => [k, Math.max(0.01, v)])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);

    const totalTop = ranked.reduce((acc, [, v]) => acc + v, 0) || 1;
    const qualityFactor = 0.82 + 0.18 * (qualityScore / 100);
    const calibratedTop = Math.max(0.48, Math.min(0.92, (0.42 + (ranked[0][1] / totalTop) * 0.56) * qualityFactor));
    const remaining = Math.max(0, 1 - calibratedTop);
    const restSum = ranked.slice(1).reduce((acc, [, v]) => acc + v, 0) || 1;

    const topResults = ranked.map(([k, v], i) => {
        const info = DISEASE_DATABASE[k];
        return {
            key: k,
            disease: info.name,
            scientific_name: info.scientific_name,
            pathogen: info.pathogen,
            severity: info.severity,
            probability: Number((i === 0 ? calibratedTop : remaining * (v / restSum)).toFixed(4))
        };
    });

    const primaryInfo = DISEASE_DATABASE[topResults[0].key];
    return {
        engine: "node-cv-v3",
        disease: primaryInfo.name,
        scientific_name: primaryInfo.scientific_name,
        pathogen: primaryInfo.pathogen,
        crop: cropName,
        severity: primaryInfo.severity,
        urgency: primaryInfo.urgency,
        confidence: topResults[0].probability,
        symptoms: primaryInfo.symptoms,
        spread_risk: primaryInfo.spread_risk,
        alternatives: topResults.slice(1),
        recommendations: primaryInfo.recommendations,
        quality: { score: qualityScore, warnings, brightness: Number(meanBrightness.toFixed(1)), leaf_coverage: Number((leafCoverage * 100).toFixed(1)) },
        analysis: {
            health_index: Number((h * 100).toFixed(1)),
            chlorosis_index: Number((y * 100).toFixed(1)),
            necrosis_index: Number((ne * 100).toFixed(1)),
            rust_index: Number((ru * 100).toFixed(1)),
            powdery_index: Number((wh * 100).toFixed(1)),
            affected_area: Number(Math.min(100, (y + ne + ru + wh) * 100).toFixed(1)),
            leaf_coverage: Number((leafCoverage * 100).toFixed(1))
        },
        overlay_grid
    };
}

module.exports = { analyzeCropImage };
