from fastapi import FastAPI, File, UploadFile, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
from PIL import Image, ImageOps
import io
import json
import os
from pathlib import Path
import numpy as np

# ---------------------------------------------------------------------------
# Calibrated EfficientNet-B0 ONNX Runtime Loader (tiny RAM, ideal for Render)
# ---------------------------------------------------------------------------
MODELS_DIR = Path(__file__).resolve().parent / "models"
ONNX_PATH = MODELS_DIR / "efficientnet_crop_disease.onnx"
CLASSES_PATH = MODELS_DIR / "classes.json"
CALIBRATION_PATH = MODELS_DIR / "calibration.json"

_onnx_session = None
_onnx_input_name = None
_onnx_classes = []
_onnx_calibration = {}

CLASS_TO_DB_KEY = {
    "Pepper__bell___Bacterial_spot": ("Bell Pepper", "bacterial_leaf_spot"),
    "Pepper__bell___healthy": ("Bell Pepper", "healthy"),
    "Potato___Early_blight": ("Potato", "early_blight"),
    "Potato___Late_blight": ("Potato", "late_blight"),
    "Potato___healthy": ("Potato", "healthy"),
    "Tomato_Bacterial_spot": ("Tomato", "bacterial_leaf_spot"),
    "Tomato_Early_blight": ("Tomato", "early_blight"),
    "Tomato_Late_blight": ("Tomato", "late_blight"),
    "Tomato_Leaf_Mold": ("Tomato", "leaf_mold"),
    "Tomato_Septoria_leaf_spot": ("Tomato", "septoria_leaf_spot"),
    "Tomato_Spider_mites_Two_spotted_spider_mite": ("Tomato", "spider_mites"),
    "Tomato__Target_Spot": ("Tomato", "early_blight"),
    "Tomato__Tomato_YellowLeaf__Curl_Virus": ("Tomato", "viral_mosaic"),
    "Tomato__Tomato_mosaic_virus": ("Tomato", "viral_mosaic"),
    "Tomato_healthy": ("Tomato", "healthy"),
}

def _load_onnx_model():
    global _onnx_session, _onnx_input_name, _onnx_classes, _onnx_calibration
    if not (ONNX_PATH.exists() and CLASSES_PATH.exists()):
        print("[ONNX] Model files not found — using python-cv-v3 fallback.")
        return
    try:
        import onnxruntime as ort
        _onnx_classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
        if CALIBRATION_PATH.exists():
            _onnx_calibration = json.loads(CALIBRATION_PATH.read_text(encoding="utf-8"))
        _onnx_session = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
        _onnx_input_name = _onnx_session.get_inputs()[0].name
        print(f"[ONNX] Loaded EfficientNet-B0 ({len(_onnx_classes)} classes, T={_onnx_calibration.get('temperature', 1.0):.4f})")
    except Exception as e:
        _onnx_session = None
        print(f"[ONNX] Could not load model ({e}) — using python-cv-v3 fallback.")

def _run_onnx_predict(pil_image: Image.Image):
    if _onnx_session is None or not _onnx_classes:
        return None
    img = pil_image.resize((224, 224), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    arr = (arr - mean) / std
    inp = np.transpose(arr, (2, 0, 1))[None, ...]  # NCHW

    logits = _onnx_session.run(None, {_onnx_input_name: inp})[0][0]
    temp = float(_onnx_calibration.get("temperature", 1.0)) or 1.0
    scaled = logits / max(0.1, temp)
    scaled = scaled - np.max(scaled)
    probs = np.exp(scaled) / np.sum(np.exp(scaled))

    top_idx = np.argsort(probs)[::-1]
    results = []
    seen_diseases = set()
    for idx in top_idx:
        raw_label = _onnx_classes[int(idx)]
        crop_label, db_key = CLASS_TO_DB_KEY.get(raw_label, ("Unknown", "healthy"))
        if db_key not in DISEASE_DATABASE:
            db_key = "healthy"
        info = DISEASE_DATABASE[db_key]
        if info["name"] in seen_diseases:
            continue
        seen_diseases.add(info["name"])
        pretty_name = raw_label.replace("___", " ").replace("__", " ").replace("_", " ").strip()
        results.append({
            "raw_label": raw_label,
            "pretty_name": pretty_name,
            "crop": crop_label,
            "key": db_key,
            "disease": info["name"],
            "scientific_name": info["scientific_name"],
            "pathogen": info["pathogen"],
            "severity": info["severity"],
            "probability": round(float(probs[int(idx)]), 4),
        })
        if len(results) >= 3:
            break
    return results

_load_onnx_model()

app = FastAPI(title="Smart Crop Doctor - Plant Pathology CV Engine v3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Plantix-style Comprehensive Agricultural Disease Database
# ---------------------------------------------------------------------------
DISEASE_DATABASE = {
    "healthy": {
        "name": "Healthy",
        "scientific_name": "No Pathogen Detected",
        "pathogen": "None",
        "crops": ["All Crops"],
        "severity": "None",
        "urgency": "Routine Monitoring",
        "symptoms": [
            "Uniform vibrant green leaf lamina",
            "No necrotic spots, water-soaked lesions, or fungal dusting",
            "Normal turgor and intact leaf margins",
        ],
        "spread_risk": "Low — maintain regular scouting during humid spells.",
        "recommendations": {
            "pesticides": [],
            "organic_solutions": [
                "Apply preventive neem oil (3 ml/L) every 15–20 days during humid weather.",
                "Maintain soil health with well-decomposed vermicompost or FYM.",
            ],
            "preventive_steps": [
                "Inspect undersides of leaves weekly for early pest or spore signs.",
                "Irrigate at the root zone in the morning so foliage dries quickly.",
                "Apply balanced NPK and micronutrients based on soil test reports.",
            ],
        },
    },
    "powdery_mildew": {
        "name": "Powdery Mildew",
        "scientific_name": "Podosphaera xanthii / Erysiphe cichoracearum",
        "pathogen": "Fungal",
        "crops": ["Tomato", "Cotton", "Beans", "Grapes", "Chilli", "Wheat", "Mango"],
        "severity": "Medium",
        "urgency": "Treat within 2–3 days",
        "symptoms": [
            "White to grayish dusty powdery patches on upper leaf surfaces",
            "Affected leaves may curl upward, yellow, and dry prematurely",
            "Patches spread rapidly in warm, dry days with cool humid nights",
        ],
        "spread_risk": "High in moderate temps (20–28°C) with high humidity & poor airflow.",
        "recommendations": {
            "pesticides": [
                "Wettable Sulfur 80% WP (2–3 g/L water) — avoid spraying above 35°C",
                "Hexaconazole 5% EC (1 ml/L) or Myclobutanil 10% WP (0.5 g/L)",
                "Azoxystrobin 23% SC (1 ml/L) for severe outbreaks",
            ],
            "organic_solutions": [
                "Potassium bicarbonate or baking soda spray (5 g + 2 ml soap/L water).",
                "Diluted milk spray (1 part milk : 9 parts water) in morning sunlight.",
                "Cold-pressed neem oil (3–5 ml/L with mild emulsifier).",
            ],
            "preventive_steps": [
                "Prune dense lower foliage to improve air circulation and sunlight.",
                "Avoid excessive nitrogen fertilizer that creates soft susceptible shoots.",
                "Remove and destroy heavily coated leaves away from the field.",
            ],
        },
    },
    "early_blight": {
        "name": "Early Blight",
        "scientific_name": "Alternaria solani",
        "pathogen": "Fungal",
        "crops": ["Tomato", "Potato", "Chilli", "Brinjal"],
        "severity": "High",
        "urgency": "Treat within 24–48 hours",
        "symptoms": [
            "Dark brown to black spots with concentric 'target-board' rings",
            "Yellow chlorotic halo surrounding older lesions on lower leaves",
            "Progressive leaf drop moving upward from the bottom of the plant",
        ],
        "spread_risk": "High during warm weather (24–29°C) with alternating wet and dry periods.",
        "recommendations": {
            "pesticides": [
                "Mancozeb 75% WP (2.5 g/L water) at first symptom appearance",
                "Chlorothalonil 75% WP (2 g/L water) every 7–10 days",
                "Azoxystrobin + Difenoconazole (1 ml/L) for advanced infection",
            ],
            "organic_solutions": [
                "Spray Trichoderma viride or Bacillus subtilis bio-fungicide (5 g/L).",
                "Copper oxychloride / Bordeaux mixture (1%) as organic-approved protectant.",
                "Neem oil (3 ml/L) combined with thorough removal of lower blighted leaves.",
            ],
            "preventive_steps": [
                "Stake plants and mulch soil surface to stop soil-borne spore splash.",
                "Switch to drip irrigation instead of overhead sprinklers.",
                "Practice 2–3 year rotation away from tomato, potato, and brinjal.",
            ],
        },
    },
    "late_blight": {
        "name": "Late Blight",
        "scientific_name": "Phytophthora infestans",
        "pathogen": "Oomycete (Fungal-like)",
        "crops": ["Potato", "Tomato"],
        "severity": "Critical",
        "urgency": "Immediate action required today",
        "symptoms": [
            "Large irregular dark brown to purplish-black water-soaked blotches",
            "Lesions expand rapidly across leaf margins and tips",
            "White fuzzy growth may appear underneath leaves in high humidity",
        ],
        "spread_risk": "Extreme during cool (12–22°C), cloudy, rainy, or foggy weather.",
        "recommendations": {
            "pesticides": [
                "Metalaxyl + Mancozeb / Ridomil Gold (2.5 g/L water)",
                "Cymoxanil + Mancozeb (3 g/L water) for curative control",
                "Dimethomorph 50% WP (1 g/L) alternated with Chlorothalonil",
            ],
            "organic_solutions": [
                "Preventive Copper Hydroxide or Bordeaux mixture before rain events.",
                "Immediately bag and destroy heavily infected leaves/plants (do not compost).",
                "Apply potassium silicate foliar strengthening spray early in season.",
            ],
            "preventive_steps": [
                "Plant certified disease-free seed tubers/seedlings and resistant varieties.",
                "Ensure good field drainage and avoid planting in low-lying misty pockets.",
                "Destroy crop residue and volunteer potato/tomato plants after harvest.",
            ],
        },
    },
    "bacterial_blight": {
        "name": "Bacterial Blight",
        "scientific_name": "Xanthomonas oryzae / X. axonopodis",
        "pathogen": "Bacterial",
        "crops": ["Cotton", "Rice", "Beans", "Tomato", "Chilli"],
        "severity": "High",
        "urgency": "Treat within 24–48 hours",
        "symptoms": [
            "Angular water-soaked spots or yellowing starting from leaf tips/margins",
            "Yellow halos around dark necrotic lesions drying to papery straw-brown",
            "Worse after wind-driven rain or overhead irrigation",
        ],
        "spread_risk": "High in warm (25–34°C), humid, rainy, and windy field conditions.",
        "recommendations": {
            "pesticides": [
                "Copper Oxychloride 50% WP (2.5–3 g/L water) as protectant",
                "Streptocycline (0.1 g/L) + Copper Oxychloride where legally permitted",
                "Kasugamycin 3% SL (2 ml/L) for bacterial blight suppression",
            ],
            "organic_solutions": [
                "Pseudomonas fluorescens foliar spray (5 g/L water).",
                "Copper soap fungicide according to label dosage.",
                "Remove severely blighted shoots and avoid working in wet fields.",
            ],
            "preventive_steps": [
                "Use certified pathogen-free seed and treat seeds before sowing.",
                "Avoid excessive urea/nitrogen top-dressing during active outbreaks.",
                "Sanitize pruning tools with 70% alcohol or bleach solution between rows.",
            ],
        },
    },
    "septoria_leaf_spot": {
        "name": "Septoria Leaf Spot",
        "scientific_name": "Septoria lycopersici / Cercospora spp.",
        "pathogen": "Fungal",
        "crops": ["Tomato", "Wheat", "Groundnut", "Beans", "Rice"],
        "severity": "Medium",
        "urgency": "Treat within 2–3 days",
        "symptoms": [
            "Numerous tiny circular brown-to-gray spots scattered across leaves",
            "Dark margins with pale centers that may contain tiny black speckles",
            "Oldest lower leaves yellow and drop early, exposing fruits to sunscald",
        ],
        "spread_risk": "High with prolonged leaf wetness, heavy dew, and rain splash.",
        "recommendations": {
            "pesticides": [
                "Chlorothalonil 75% WP (2 g/L water) every 7–10 days",
                "Mancozeb 75% WP (2.5 g/L water) rotating with Copper fungicide",
                "Azoxystrobin 23% SC (1 ml/L) for persistent foliar infection",
            ],
            "organic_solutions": [
                "Organic copper spray at 7-day intervals during rainy spells.",
                "Bacillus subtilis bio-fungicide to protect emerging upper leaves.",
                "Strip and dispose of infected lower leaves cleanly.",
            ],
            "preventive_steps": [
                "Mulch beneath crops to block spore splash from soil.",
                "Increase spacing between rows to speed morning leaf drying.",
                "Rotate non-host crops for at least 2 consecutive seasons.",
            ],
        },
    },
    "leaf_rust": {
        "name": "Leaf Rust",
        "scientific_name": "Puccinia triticina / Phakopsora spp.",
        "pathogen": "Fungal (Biotrophic)",
        "crops": ["Wheat", "Maize", "Groundnut", "Beans", "Cotton"],
        "severity": "Medium",
        "urgency": "Treat within 2–4 days",
        "symptoms": [
            "Small orange, cinnamon, or reddish-brown raised pustules on leaves",
            "Powdery rust spores may rub off onto fingers when touched",
            "Surrounding leaf tissue yellows and dries under heavy infection",
        ],
        "spread_risk": "High in cool-to-warm humid weather (15–25°C) with light wind dispersal.",
        "recommendations": {
            "pesticides": [
                "Propiconazole 25% EC (1 ml/L water) at early pustule stage",
                "Tebuconazole 25.9% EC (1 ml/L) or Azoxystrobin (1 ml/L)",
                "Mancozeb 75% WP (2.5 g/L) as broad-spectrum protectant",
            ],
            "organic_solutions": [
                "Wettable sulfur dust or spray (2 g/L) during cool mornings.",
                "Neem oil (3 ml/L) to suppress secondary spore germination.",
                "Clear alternate weed hosts around field bunds.",
            ],
            "preventive_steps": [
                "Select rust-resistant hybrids suited to your region.",
                "Avoid excessive nitrogen which delays maturity and softens tissue.",
                "Scout downwind field edges first for early pustules.",
            ],
        },
    },
    "anthracnose": {
        "name": "Anthracnose",
        "scientific_name": "Colletotrichum gloeosporioides",
        "pathogen": "Fungal",
        "crops": ["Chilli", "Beans", "Mango", "Banana", "Grapes", "Tomato"],
        "severity": "Medium",
        "urgency": "Treat within 2–3 days",
        "symptoms": [
            "Sunken dark brown or black irregular spots on leaves, stems, or fruits",
            "Lesions often merge along veins and leaf edges in wet weather",
            "May cause tip dieback or dark fruit rot patches",
        ],
        "spread_risk": "High in warm (25–30°C), wet, rainy weather with splashing water.",
        "recommendations": {
            "pesticides": [
                "Carbendazim 50% WP (1 g/L) or Captan 50% WP (2 g/L)",
                "Azoxystrobin 23% SC (1 ml/L) or Difenoconazole 25% EC (0.5 ml/L)",
                "Copper Oxychloride (2.5 g/L) as protective rotation spray",
            ],
            "organic_solutions": [
                "Trichoderma harzianum bio-fungicide (5 g/L foliar spray).",
                "Hot-water seed treatment (50°C for 25 min) for future planting.",
                "Neem oil (3 ml/L) and prompt pruning of dead twigs/fruits.",
            ],
            "preventive_steps": [
                "Use certified disease-free seeds and clean planting stock.",
                "Improve drainage and avoid dense canopy shading.",
                "Collect and bury or burn infected plant debris after harvest.",
            ],
        },
    },
    "verticillium_wilt": {
        "name": "Verticillium / Fusarium Wilt",
        "scientific_name": "Verticillium dahliae / Fusarium oxysporum",
        "pathogen": "Soil-borne Fungal",
        "crops": ["Cotton", "Tomato", "Potato", "Banana", "Chilli"],
        "severity": "High",
        "urgency": "Isolate & protect soil immediately",
        "symptoms": [
            "V-shaped yellowing and browning starting along leaf margins and tips",
            "One-sided wilting or drooping even when soil appears moist",
            "Lower leaves turn dry brown and remain attached to the stem",
        ],
        "spread_risk": "Persists in soil for years; spreads via infected soil, water, and tools.",
        "recommendations": {
            "pesticides": [
                "Soil drench Carbendazim 50% WP (1.5–2 g/L) around root zone (limited cure)",
                "Foliar chemicals alone cannot cure vascular wilt pathogens",
            ],
            "organic_solutions": [
                "Apply Trichoderma viride enriched compost (2.5 kg/acre) to soil.",
                "Solarize empty beds with clear plastic sheet during peak summer (4–6 weeks).",
                "Remove and destroy severely wilted plants including root ball.",
            ],
            "preventive_steps": [
                "Use wilt-resistant hybrids and grafted seedlings where available.",
                "Rotate with non-host grasses/cereals for 3–4 years.",
                "Avoid over-irrigation and control root-knot nematodes.",
            ],
        },
    },
    "nitrogen_deficiency": {
        "name": "Nitrogen Deficiency (Chlorosis)",
        "scientific_name": "Macronutrient Deficiency (N)",
        "pathogen": "Nutrient Deficiency",
        "crops": ["All Crops"],
        "severity": "Medium",
        "urgency": "Correct within 3–5 days",
        "symptoms": [
            "Uniform pale green to golden yellowing across leaf blades",
            "Starts on older lower leaves while younger tips stay greener",
            "Stunted plant vigor, thin stems, and smaller leaf size",
        ],
        "spread_risk": "Non-contagious — caused by leaching, low organic matter, or poor uptake.",
        "recommendations": {
            "pesticides": [
                "No pesticide required — this is a nutritional issue.",
                "Foliar Urea 1–2% spray (10–20 g/L water) for rapid green-up",
                "Water-soluble NPK 19:19:19 (5 g/L) if overall growth is weak",
            ],
            "organic_solutions": [
                "Top-dress well-rotted farmyard manure, compost, or vermicompost.",
                "Apply neem cake or Panchagavya / fish emulsion soil drench.",
                "Intercrop or rotate with legumes (beans, cowpea, moong) to fix N.",
            ],
            "preventive_steps": [
                "Split nitrogen applications across vegetative stages instead of one dose.",
                "Prevent waterlogging which triggers denitrification and root stress.",
                "Run a soil health card test before each cropping season.",
            ],
        },
    },
    "viral_mosaic": {
        "name": "Viral Mosaic / Yellow Leaf Curl",
        "scientific_name": "TYLCV / TMV / Mosaic Virus Complex",
        "pathogen": "Viral",
        "crops": ["Tomato", "Chilli", "Cotton", "Beans", "Potato", "Banana"],
        "severity": "High",
        "urgency": "Rogue infected plants & control vectors",
        "symptoms": [
            "Mottled patchy light-green and dark-green mosaic or bright yellowing",
            "Leaf curling, crinkling, cupping, or stunted deformed growth",
            "Often accompanied by whiteflies, aphids, or thrips under leaves",
        ],
        "spread_risk": "Spreads rapidly through sap-sucking vectors (whiteflies/aphids/thrips).",
        "recommendations": {
            "pesticides": [
                "No chemical cures a plant virus directly — target insect vectors:",
                "Imidacloprid 17.8% SL (0.5 ml/L) or Thiamethoxam 25% WG (0.3 g/L)",
                "Acetamiprid 20% SP (0.2 g/L) rotating modes of action for resistance",
            ],
            "organic_solutions": [
                "Install yellow sticky traps (10–15 traps/acre) for whiteflies/aphids.",
                "Cold-pressed neem oil (3–5 ml/L) or insecticidal soap to repel vectors.",
                "Uproot and destroy severely curled plants immediately (roguing).",
            ],
            "preventive_steps": [
                "Use virus-free certified seed and insect-proof nursery nets.",
                "Clear weeds along field borders that harbor viruses and vectors.",
                "Use silver reflective mulch in early stages to deter whiteflies.",
            ],
        },
    },
    "not_a_crop": {
        "name": "Not a Crop",
        "scientific_name": "",
        "pathogen": "Unknown",
        "crops": ["Unknown Object"],
        "severity": "None",
        "urgency": "Re-upload a clear leaf photo",
        "symptoms": [
            "Insufficient plant leaf tissue detected in the image frame",
            "Photo may be a non-plant object, screenshot, human face, or too dark/blurry",
        ],
        "spread_risk": "N/A",
        "recommendations": {
            "pesticides": [],
            "organic_solutions": [],
            "preventive_steps": [
                "Hold the camera 15–20 cm from a single affected leaf.",
                "Use natural daylight and avoid harsh shadows or flash glare.",
                "Keep the leaf centered against a plain or neutral background.",
            ],
        },
    },
}

CROP_ALIAS_MAP = {
    "tomato": "Tomato",
    "potato": "Potato",
    "rice": "Rice",
    "paddy": "Rice",
    "wheat": "Wheat",
    "maize": "Maize",
    "corn": "Maize",
    "cotton": "Cotton",
    "chilli": "Chilli",
    "chili": "Chilli",
    "pepper": "Chilli",
    "onion": "Onion",
    "grapes": "Grapes",
    "grape": "Grapes",
    "banana": "Banana",
    "groundnut": "Groundnut",
    "peanut": "Groundnut",
    "beans": "Beans",
    "bean": "Beans",
    "sugarcane": "Sugarcane",
    "mango": "Mango",
    "brinjal": "Brinjal",
}


# ---------------------------------------------------------------------------
# Vectorized Computer Vision Helpers (NumPy + Pillow)
# ---------------------------------------------------------------------------
def rgb_to_hsv_array(img_array):
    rgb = img_array.astype(np.float32) / 255.0
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    maxc = np.maximum(np.maximum(r, g), b)
    minc = np.minimum(np.minimum(r, g), b)
    v = maxc
    delta = maxc - minc

    s = np.zeros_like(maxc)
    non_zero = maxc > 1e-5
    s[non_zero] = delta[non_zero] / maxc[non_zero]

    h = np.zeros_like(maxc)
    mask = delta > 1e-5
    rm = mask & (maxc == r)
    gm = mask & (maxc == g)
    bm = mask & (maxc == b)
    h[rm] = ((g[rm] - b[rm]) / delta[rm]) % 6.0
    h[gm] = ((b[gm] - r[gm]) / delta[gm]) + 2.0
    h[bm] = ((r[bm] - g[bm]) / delta[bm]) + 4.0
    hue_deg = (h * 60.0) % 360.0
    return hue_deg, s, v


def dilate_mask(mask, iterations=4):
    """Fast pure-NumPy 3x3 binary dilation for leaf-interior/border adjacency."""
    out = mask.copy()
    for _ in range(iterations):
        padded = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            padded[1:-1, 1:-1]
            | padded[:-2, 1:-1]
            | padded[2:, 1:-1]
            | padded[1:-1, :-2]
            | padded[1:-1, 2:]
            | padded[:-2, :-2]
            | padded[:-2, 2:]
            | padded[2:, :-2]
            | padded[2:, 2:]
        )
    return out


def enclosed_by_mask(mask, radius=10):
    """True only where a pixel has `mask` pixels in ALL 4 directions (strictly inside leaf)."""
    h, w = mask.shape
    # Horizontal cumulative prefix sum
    left = np.zeros_like(mask, dtype=bool)
    right = np.zeros_like(mask, dtype=bool)
    up = np.zeros_like(mask, dtype=bool)
    down = np.zeros_like(mask, dtype=bool)

    for d in range(1, radius + 1):
        left[:, d:] |= mask[:, :-d]
        right[:, :-d] |= mask[:, d:]
        up[d:, :] |= mask[:-d, :]
        down[:-d, :] |= mask[d:, :]

    return left & right & up & down


def compute_sharpness(gray):
    """Discrete Laplacian variance as a blur/focus quality indicator."""
    if gray.shape[0] < 3 or gray.shape[1] < 3:
        return 0.0
    lap = (
        gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
        - 4.0 * gray[1:-1, 1:-1]
    )
    return float(np.var(lap))


def analyze_image(img_array):
    h_img, w_img, _ = img_array.shape
    total_pixels = float(h_img * w_img)

    r = img_array[:, :, 0].astype(np.float32)
    g = img_array[:, :, 1].astype(np.float32)
    b = img_array[:, :, 2].astype(np.float32)
    gray = 0.299 * r + 0.587 * g + 0.114 * b

    hue, sat, val = rgb_to_hsv_array(img_array)
    # Excess Green index strongly isolates chlorophyll vegetation from background
    exg = 2.0 * g - r - b

    # Background / non-plant rejection cues
    flat = img_array.reshape(-1, 3).astype(np.int32)
    packed = (flat[:, 0] << 16) | (flat[:, 1] << 8) | flat[:, 2]
    unique_ratio = float(len(np.unique(packed))) / total_pixels
    pure_pixel_ratio = float(
        np.sum((r < 2) & (g < 2) & (b < 2)) + np.sum((r > 253) & (g > 253) & (b > 253))
    ) / total_pixels
    is_blue_sky = (hue >= 185) & (hue <= 255) & (sat > 0.22) & (val > 0.35)
    is_skin = (
        (hue >= 5) & (hue <= 32) & (sat >= 0.22) & (sat <= 0.68)
        & (val >= 0.32) & (val <= 0.92) & (r > g + 16) & (g > b + 6)
    )

    # Leaf tissue masks (strictly using HSV + ExG)
    is_healthy_green = (
        ((exg > 18) | ((hue >= 72) & (hue <= 165) & (sat > 0.18)))
        & (val > 0.14) & (val < 0.96) & (~is_blue_sky)
    )
    is_pale_green = (
        (hue >= 62) & (hue <= 95) & (sat >= 0.16) & (sat <= 0.55)
        & (val >= 0.42) & (~is_healthy_green)
    )
    is_yellow = (
        (hue >= 34) & (hue < 68) & (sat >= 0.24) & (val >= 0.28)
        & (~is_blue_sky)
    )
    is_rust = (
        (hue >= 10) & (hue < 34) & (sat >= 0.38) & (val >= 0.22) & (val <= 0.85)
        & (~is_blue_sky)
    )
    is_brown_necrosis = (
        (hue >= 8) & (hue <= 42) & (sat >= 0.18) & (val >= 0.08) & (val < 0.48)
        & (~is_blue_sky)
    )
    is_dark_blotch = (
        (val < 0.22) & (sat < 0.55) & (exg < 10)
    )

    # Initial vegetation anchor (excludes plain dark/white backgrounds)
    base_foliage = is_healthy_green | is_pale_green | is_yellow | is_rust | is_brown_necrosis
    leaf_interior = enclosed_by_mask(base_foliage, radius=12)

    # White powdery coating ONLY counts STRICTLY INSIDE the leaf (never white/gray backgrounds!)
    is_white_on_leaf = (
        (sat < 0.14) & (val > 0.72) & leaf_interior & (~is_blue_sky)
    )
    # Dark blotches only count strictly inside the leaf (never dark soil/shadow outside!)
    is_dark_on_leaf = is_dark_blotch & leaf_interior

    leaf_mask = base_foliage | is_white_on_leaf | is_dark_on_leaf
    leaf_pixel_count = float(np.sum(leaf_mask))
    leaf_coverage = leaf_pixel_count / total_pixels

    denom = max(leaf_pixel_count, 1.0)
    healthy_in_leaf = float(np.sum(is_healthy_green)) / denom
    pale_in_leaf = float(np.sum(is_pale_green)) / denom
    yellow_in_leaf = float(np.sum(is_yellow)) / denom
    rust_in_leaf = float(np.sum(is_rust)) / denom
    brown_in_leaf = float(np.sum(is_brown_necrosis)) / denom
    dark_in_leaf = float(np.sum(is_dark_on_leaf)) / denom
    white_in_leaf = float(np.sum(is_white_on_leaf)) / denom
    # Total necrotic tissue combines dark brown + black water-soaked spots on leaf
    necrosis_in_leaf = min(1.0, brown_in_leaf + dark_in_leaf)

    # Spatial lesion fragmentation / texture metrics inside leaf mask
    gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
    gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
    grad_mag = np.sqrt(gx * gx + gy * gy)
    high_grad = (grad_mag > 22.0) & leaf_mask
    spot_texture = float(np.sum(high_grad)) / denom

    # Measure mottle variance inside green+pale regions (distinguishes mosaic vs uniform)
    green_vals = gray[is_healthy_green | is_pale_green]
    green_std = float(np.std(green_vals)) if green_vals.size > 100 else 0.0

    # Lesion edge density specifically near brown/rust/yellow transitions
    lesion_mask = is_brown_necrosis | is_dark_on_leaf | is_rust
    lesion_border = dilate_mask(lesion_mask, iterations=1) & (~lesion_mask) & leaf_mask
    lesion_count_proxy = float(np.sum(lesion_border)) / max(float(np.sum(lesion_mask)), 1.0)

    # Whole-image stats & quality
    leaf_colors = img_array[leaf_mask] if leaf_pixel_count >= 400 else img_array.reshape(-1, 3)
    mean_rgb = np.mean(leaf_colors, axis=0)
    color_variance = float(np.mean(np.std(leaf_colors, axis=0)))
    mean_brightness = float(np.mean(gray))
    sharpness = compute_sharpness(gray)
    # Border green ratio helps distinguish close-up leaf vs distant scene
    hue_mean, _, _ = rgb_to_hsv_array(mean_rgb.reshape(1, 1, 3))

    # Build a crisp compact quality report
    warnings = []
    quality_score = 100
    if sharpness < 120:
        warnings.append("Image looks slightly blurry — hold steady for sharper diagnosis.")
        quality_score -= 18
    if mean_brightness < 55:
        warnings.append("Lighting is too dark — retake in natural daylight.")
        quality_score -= 16
    elif mean_brightness > 218:
        warnings.append("Image is overexposed — avoid direct glare or flash.")
        quality_score -= 12
    if leaf_coverage < 0.20:
        warnings.append("Leaf fills a small part of the frame — move closer (15–20 cm).")
        quality_score -= 16
    quality_score = max(25, min(100, quality_score))

    # Also build a compact heatmap grid (32x32) for Plantix-style pixel overlay on client
    step = h_img // 32
    overlay_grid = []
    for y in range(0, 32 * step, step):
        row = []
        for x in range(0, 32 * step, step):
            # 0=bg, 1=healthy, 2=chlorosis/yellow, 3=necrosis/brown, 4=rust, 5=powdery/white
            w_cnt = np.sum(is_white_on_leaf[y:y+step, x:x+step])
            n_cnt = np.sum(is_brown_necrosis[y:y+step, x:x+step]) + np.sum(is_dark_on_leaf[y:y+step, x:x+step])
            r_cnt = np.sum(is_rust[y:y+step, x:x+step])
            y_cnt = np.sum(is_yellow[y:y+step, x:x+step])
            h_cnt = np.sum(is_healthy_green[y:y+step, x:x+step]) + np.sum(is_pale_green[y:y+step, x:x+step])
            total_cell = step * step
            if n_cnt > total_cell * 0.22:
                row.append(3)
            elif r_cnt > total_cell * 0.22:
                row.append(4)
            elif w_cnt > total_cell * 0.24:
                row.append(5)
            elif y_cnt > total_cell * 0.28:
                row.append(2)
            elif h_cnt > total_cell * 0.28:
                row.append(1)
            else:
                row.append(0)
        overlay_grid.append(row)

    return {
        "hue_mean": float(hue_mean[0, 0]),
        "unique_ratio": unique_ratio,
        "pure_pixel_ratio": pure_pixel_ratio,
        "color_variance": color_variance,
        "skin_ratio": float(np.sum(is_skin)) / total_pixels,
        "sky_ratio": float(np.sum(is_blue_sky)) / total_pixels,
        "leaf_coverage": leaf_coverage,
        "healthy_in_leaf": healthy_in_leaf,
        "pale_in_leaf": pale_in_leaf,
        "yellow_in_leaf": yellow_in_leaf,
        "rust_in_leaf": rust_in_leaf,
        "brown_in_leaf": brown_in_leaf,
        "dark_in_leaf": dark_in_leaf,
        "necrosis_in_leaf": necrosis_in_leaf,
        "white_in_leaf": white_in_leaf,
        "spot_texture": spot_texture,
        "lesion_fragmentation": lesion_count_proxy,
        "green_std": green_std,
        "brightness": mean_brightness,
        "sharpness": sharpness,
        "quality_score": quality_score,
        "quality_warnings": warnings,
        "overlay_grid": overlay_grid,
        "green_overall": float(np.sum(is_healthy_green)) / total_pixels,
    }


def is_valid_crop_image(m):
    if m["unique_ratio"] < 0.04:
        return False, "Image looks like a flat graphic or UI screenshot."
    if m["pure_pixel_ratio"] > 0.40:
        return False, "Image has too many pure black/white digital regions."
    if m["color_variance"] < 12.0:
        return False, "Image lacks natural plant texture variance."
    if m["skin_ratio"] > 0.22 and m["green_overall"] < 0.15:
        return False, "Human skin dominates the photo. Please focus on the crop leaf."
    if m["sky_ratio"] > 0.45 and m["green_overall"] < 0.15:
        return False, "Too much sky background detected. Move closer to the leaf."
    if m["leaf_coverage"] < 0.09:
        return False, "Too little leaf tissue detected. Upload a clear close-up leaf photo."
    return True, ""


def guess_crop(m, crop_hint=""):
    if crop_hint:
        norm = crop_hint.strip().lower()
        if norm in CROP_ALIAS_MAP:
            return CROP_ALIAS_MAP[norm]
        if norm and norm not in ("auto", "auto-detect", "unknown"):
            return crop_hint.strip().title()
    hue = m["hue_mean"]
    if 118 <= hue <= 165:
        return "Cotton / Broadleaf Crop"
    if 85 <= hue < 118:
        return "Tomato / Potato"
    if 65 <= hue < 85:
        return "Rice / Wheat / Maize"
    return "Detected Plant"


def score_diseases(m, crop_name):
    """Weighted multi-symptom pathology scoring producing calibrated top-3 matches."""
    h = m["healthy_in_leaf"]
    p = m["pale_in_leaf"]
    y = m["yellow_in_leaf"]
    ru = m["rust_in_leaf"]
    br = m["brown_in_leaf"]
    dk = m["dark_in_leaf"]
    ne = m["necrosis_in_leaf"]
    wh = m["white_in_leaf"]
    tex = m["spot_texture"]
    frag = m["lesion_fragmentation"]
    mottle = m["green_std"]

    scores = {}

    # 1. Healthy
    symptom_load = ne * 2.4 + ru * 2.0 + y * 1.1 + wh * 1.8
    scores["healthy"] = max(0.0, (h * 1.4) - symptom_load * 1.6 + (0.25 if tex < 0.28 else 0.0))

    # 2. Powdery Mildew — white dusting on otherwise green leaf
    scores["powdery_mildew"] = (
        wh * 3.8
        + (0.35 if wh > 0.07 and h > 0.20 else 0.0)
        + (0.15 if tex > 0.22 else 0.0)
        - (0.45 if ne > 0.25 else 0.0)
    )

    # 3. Late Blight — large dark/black blotches & high necrosis
    scores["late_blight"] = (
        dk * 3.4
        + ne * 2.0
        + (0.35 if ne > 0.16 and frag < 0.65 else 0.0)
        + (0.20 if br > 0.10 and y < 0.22 else 0.0)
    )

    # 4. Early Blight — brown lesions + yellow halos + medium-high texture
    scores["early_blight"] = (
        br * 2.6
        + min(y, 0.30) * 1.4
        + (0.30 if br > 0.05 and y > 0.05 else 0.0)
        + (0.22 if 0.24 < tex < 0.58 else 0.0)
    )

    # 5. Leaf Rust — warm orange-red pustules + fine texture
    scores["leaf_rust"] = (
        ru * 4.0
        + (0.30 if ru > 0.06 and frag > 0.30 else 0.0)
        + (0.16 if y > 0.06 else 0.0)
    )

    # 6. Septoria Leaf Spot — many small fragmented brown/dark spots
    scores["septoria_leaf_spot"] = (
        br * 2.0
        + (0.40 if frag > 0.62 and ne > 0.04 else 0.0)
        + (0.24 if tex > 0.34 and ne > 0.03 and ne < 0.28 else 0.0)
        + min(y, 0.25) * 0.9
    )

    # 7. Bacterial Blight — yellowing margins + dark necrotic streaks
    scores["bacterial_blight"] = (
        y * 1.7
        + br * 1.6
        + dk * 1.2
        + (0.28 if y > 0.10 and ne > 0.06 else 0.0)
    )

    # 8. Anthracnose — sunken dark brown lesions with crisp edges
    scores["anthracnose"] = (
        br * 2.1
        + dk * 1.5
        + (0.25 if 0.04 < ne < 0.22 and tex > 0.28 else 0.0)
    )

    # 9. Verticillium / Fusarium Wilt — widespread browning + yellowing without heavy pustules
    scores["verticillium_wilt"] = (
        br * 1.9
        + y * 1.5
        + (0.28 if br > 0.12 and ru < 0.08 and wh < 0.06 else 0.0)
    )

    # 10. Nitrogen Deficiency — uniform yellowing / pale green with LOW necrosis
    scores["nitrogen_deficiency"] = (
        (y * 2.4 + p * 1.8)
        + (0.35 if (y + p) > 0.20 and ne < 0.06 and ru < 0.05 else 0.0)
        - (ne * 2.8 + wh * 1.5)
    )

    # 11. Viral Mosaic / Yellow Leaf Curl — mottled light/dark green + yellow, low necrosis
    scores["viral_mosaic"] = (
        (p * 1.5 + y * 1.5)
        + (0.38 if mottle > 36 and h > 0.15 and ne < 0.08 else 0.0)
        - ne * 2.2
    )

    # Apply light crop-affinity boosting if user explicitly chose a crop
    if crop_name and crop_name not in ("Detected Plant", "Cotton / Broadleaf Crop", "Tomato / Potato", "Rice / Wheat / Maize"):
        for key, raw in list(scores.items()):
            info = DISEASE_DATABASE.get(key, {})
            crops = info.get("crops", [])
            if "All Crops" in crops or crop_name in crops:
                scores[key] = raw * 1.15
            else:
                scores[key] = raw * 0.85

    # Floor & sort
    ranked = sorted(
        [(k, max(0.01, float(v))) for k, v in scores.items()],
        key=lambda item: item[1],
        reverse=True,
    )
    top3 = ranked[:3]
    total_top = sum(v for _, v in top3) or 1.0

    # Calibrate confidence honestly (range 0.48 - 0.92 so heuristic CV never pretends 99%)
    top_ratio = top3[0][1] / total_top
    quality_factor = 0.82 + 0.18 * (m["quality_score"] / 100.0)
    calibrated_top = max(0.48, min(0.92, (0.42 + top_ratio * 0.56) * quality_factor))

    remaining = max(0.0, 1.0 - calibrated_top)
    rest_sum = sum(v for _, v in top3[1:]) or 1.0

    results = []
    for idx, (k, v) in enumerate(top3):
        info = DISEASE_DATABASE[k]
        prob = calibrated_top if idx == 0 else remaining * (v / rest_sum)
        results.append({
            "key": k,
            "disease": info["name"],
            "scientific_name": info["scientific_name"],
            "pathogen": info["pathogen"],
            "severity": info["severity"],
            "probability": round(prob, 4),
        })

    return results


@app.get("/")
async def root():
    return {
        "status": "online",
        "engine": "efficientnet-b0-onnx" if _onnx_session is not None else "python-cv-v3",
        "onnx_model_loaded": _onnx_session is not None,
        "classes": len(_onnx_classes),
        "calibrated": bool(_onnx_calibration),
        "message": "Smart Crop Doctor AI Engine Ready",
        "endpoints": ["/predict"],
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...), crop: str = Form("")):
    content_type = file.content_type or ""
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    try:
        contents = await file.read()
        orig_image = Image.open(io.BytesIO(contents))
        orig_image = ImageOps.exif_transpose(orig_image).convert("RGB")
        # 256x256 gives sharper lesion/texture signals than 224 while remaining super fast
        image = orig_image.resize((256, 256), Image.Resampling.BILINEAR)
        img_array = np.array(image)

        metrics = analyze_image(img_array)
        valid, reason = is_valid_crop_image(metrics)

        if not valid:
            info = DISEASE_DATABASE["not_a_crop"]
            return {
                "engine": "python-cv-v3",
                "disease": info["name"],
                "scientific_name": "",
                "pathogen": "Unknown",
                "crop": "Unknown Object",
                "severity": "None",
                "urgency": info["urgency"],
                "confidence": 0.0,
                "reason": reason,
                "symptoms": info["symptoms"],
                "spread_risk": info["spread_risk"],
                "alternatives": [],
                "recommendations": info["recommendations"],
                "quality": {
                    "score": metrics["quality_score"],
                    "warnings": metrics["quality_warnings"],
                    "brightness": round(metrics["brightness"], 1),
                    "sharpness": round(metrics["sharpness"], 1),
                    "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
                },
                "analysis": {
                    "health_index": 0.0,
                    "chlorosis_index": 0.0,
                    "necrosis_index": 0.0,
                    "rust_index": 0.0,
                    "powdery_index": 0.0,
                    "affected_area": 0.0,
                    "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
                },
                "overlay_grid": metrics["overlay_grid"],
            }

        # Prefer calibrated EfficientNet-B0 ONNX model when loaded
        onnx_ranked = _run_onnx_predict(orig_image) if _onnx_session is not None else None
        if onnx_ranked:
            primary = onnx_ranked[0]
            info = DISEASE_DATABASE[primary["key"]]
            crop_name = crop.strip() if crop and crop.strip() not in ("", "Auto-Detect") else primary["crop"]
            affected_area = min(
                100.0,
                round((metrics["yellow_in_leaf"] + metrics["necrosis_in_leaf"] + metrics["rust_in_leaf"] + metrics["white_in_leaf"]) * 100, 1),
            )
            return {
                "engine": "efficientnet-b0-onnx",
                "calibrated": True,
                "disease": info["name"],
                "raw_class": primary["raw_label"],
                "scientific_name": info["scientific_name"],
                "pathogen": info["pathogen"],
                "crop": crop_name,
                "severity": info["severity"],
                "urgency": info["urgency"],
                "confidence": primary["probability"],
                "symptoms": info["symptoms"],
                "spread_risk": info["spread_risk"],
                "alternatives": onnx_ranked[1:],
                "test_metrics": _onnx_calibration.get("independent_test_metrics", {}),
                "recommendations": info["recommendations"],
                "quality": {
                    "score": metrics["quality_score"],
                    "warnings": metrics["quality_warnings"],
                    "brightness": round(metrics["brightness"], 1),
                    "sharpness": round(metrics["sharpness"], 1),
                    "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
                },
                "analysis": {
                    "health_index": round(metrics["healthy_in_leaf"] * 100, 1),
                    "chlorosis_index": round(metrics["yellow_in_leaf"] * 100, 1),
                    "necrosis_index": round(metrics["necrosis_in_leaf"] * 100, 1),
                    "rust_index": round(metrics["rust_in_leaf"] * 100, 1),
                    "powdery_index": round(metrics["white_in_leaf"] * 100, 1),
                    "affected_area": affected_area,
                    "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
                },
                "overlay_grid": metrics["overlay_grid"],
            }

        crop_name = guess_crop(metrics, crop)
        ranked = score_diseases(metrics, crop_name)
        primary = ranked[0]
        info = DISEASE_DATABASE[primary["key"]]

        affected_area = min(
            100.0,
            round((metrics["yellow_in_leaf"] + metrics["necrosis_in_leaf"] + metrics["rust_in_leaf"] + metrics["white_in_leaf"]) * 100, 1),
        )

        return {
            "engine": "python-cv-v3",
            "disease": info["name"],
            "scientific_name": info["scientific_name"],
            "pathogen": info["pathogen"],
            "crop": crop_name,
            "severity": info["severity"],
            "urgency": info["urgency"],
            "confidence": primary["probability"],
            "symptoms": info["symptoms"],
            "spread_risk": info["spread_risk"],
            "alternatives": ranked[1:],
            "recommendations": info["recommendations"],
            "quality": {
                "score": metrics["quality_score"],
                "warnings": metrics["quality_warnings"],
                "brightness": round(metrics["brightness"], 1),
                "sharpness": round(metrics["sharpness"], 1),
                "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
            },
            "analysis": {
                "health_index": round(metrics["healthy_in_leaf"] * 100, 1),
                "chlorosis_index": round(metrics["yellow_in_leaf"] * 100, 1),
                "necrosis_index": round(metrics["necrosis_in_leaf"] * 100, 1),
                "rust_index": round(metrics["rust_in_leaf"] * 100, 1),
                "powdery_index": round(metrics["white_in_leaf"] * 100, 1),
                "affected_area": affected_area,
                "leaf_coverage": round(metrics["leaf_coverage"] * 100, 1),
            },
            "overlay_grid": metrics["overlay_grid"],
        }
    except Exception as e:
        print(f"AI ERROR: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Analysis Engine Error: {str(e)}")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
