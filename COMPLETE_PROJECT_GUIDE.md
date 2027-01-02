# 🌾 Smart Crop Doctor - Complete Project Guide

## 1. Executive Summary
**Smart Crop Doctor** is a full-stack, installable PWA agricultural platform designed to empower Indian farmers with evidence-based AI insights. It brings together crop disease detection, a multilingual AI farming chatbot, live weather & spray advisories, mandi prices, profit tracking, fertilizer planning, nearby agri-shops mapping, government schemes, community collaboration, and a secure Admin Control Panel.

**Mission:** *Protecting Crops, Empowering Farmers.*

---

## 2. Key Features

### 🤖 Hybrid AI Disease Detection (`/detect`)
- **Primary Engine:** **Gemini Vision AI** (`gemini-3.5-flash-lite`) with dual-photo support (full leaf + optional close-up), plant part selection, and symptom chips.
- **Real Trained Offline/Fallback Vision Model:** **Calibrated EfficientNet-B0 (ONNX Runtime)** trained on combined **PlantVillage + PlantDoc** (real outdoor field photos) across 15 classes (Pepper, Potato, Tomato):
  - **Independent Test Accuracy:** **97.29%** (`0.9729`)
  - **Macro Precision:** **97.11%** | **Macro Recall:** **96.55%** | **Macro F1:** **96.80%**
  - **Calibration ECE:** **0.0140** (temperature scaled `T` loaded from `calibration.json`)
  - **Lightweight Production Footprint:** `16.08 MB` ONNX model running under `50 MB RAM` via `onnxruntime` (ideal for Render free tier).
  - *Note:* Visual AI assessment is a fast first check — confirm severe/critical cases with a local KVK or agronomist. Cross-split near-duplicate candidates from the original PlantDoc dataset are honestly logged in `calibration.json`.
- **Verified Scientific RAG Knowledge Base (`server/data/knowledge_base.json` + `server/knowledgeBaseSearch.js`):** Real clickable references from ICAR, TNAU, CABI, EPPO, RHS, and FAO, with strict same-crop alternative filtering and chemical withholding when uncertain.
- **Feedback Loop:** Farmers can mark diagnoses Right/Wrong (`POST /api/detect/feedback`) for continuous improvement.

### 💬 Crop Doctor AI Assistant (Floating Chatbot on all logged-in pages)
- **Live Website Data Grounding (`POST /api/chat`):** Answers directly using real data from **all 8 sections** instead of telling users to go look at another page:
  1. Mandi Prices (`cachedMandiPrices` / All-India dataset)
  2. Government Schemes (`ALL_SCHEMES`)
  3. User's Own Scan History & Dashboard Stats (strictly scoped by `userId`)
  4. Live Weather (client snapshot → WeatherAPI.com → Open-Meteo fallback)
  5. Agri-Shops (`shops` Firestore collection + `localShops`)
  6. Community Forum (`community` Firestore collection + `localCommunity`)
  7. Active Outbreak Alerts
  8. Verified Disease Knowledge Base (`lookupDiseaseKB`)
- **Personalized Greetings:** Greets farmers warmly by their account name.
- **Voice Input & Voice Read-Aloud:** Speech-to-text mic + **`Listen` / `Stop`** speaker button in all 6 languages (`en-IN`, `hi-IN`, `te-IN`, `kn-IN`, `ta-IN`, `ml-IN`).
- **UX Polish:** Full 6-language UI translation, compact shimmer launcher button, per-user chat history (`scd_chat_${uid}`), and click-outside / `Esc` auto-close.

### 📅 Crop Advisory Calendar (`/dashboard`)
- Custom emerald-themed **crop dropdown** and **date picker** popover (no ugly native browser popups) with quick picks (`15d ago`, `Yesterday`, `Today`).
- **Separate clickable crop tabs** (Paddy, Wheat, Tomato, Cotton, Chilli, Maize) with completion badges (`done/total`).
- **Animated task completion:** Big emerald checkmark pop + spin, completed tasks glide smoothly down under a `Completed (N)` divider, and an animated **celebration greeting card** appears when every stage is done.

### 👤 Farmer Profile & Printable Farm Summary PDF (`/profile`)
- Update display name, village/district, primary crops, farm size (acres), and preferred language.
- One-click **Export Farm Summary PDF** combining scans, healthy count, profit cycles, and cumulative net profit.

### 📱 Installable PWA & Reliability
- Web app manifest (`client/public/manifest.json`) + lightweight offline-shell Service Worker (`client/public/sw.js`) for installing directly to Android/desktop home screens.
- Global **Google Translate DOM safety guard** (`main.jsx`), hidden rotating Google Translate spinner (`index.html`), and branded `ErrorBoundary.jsx`.
- **Strict per-user data isolation** across `Dashboard`, `History`, `DiseaseDetection`, and backend `/api/predictions` (no cross-user or unowned scan leaks).
- Smooth **Navbar animations**, **scroll-to-top** on section switch, and **~1s smooth logo scroll** from bottom of page.

### 🌤️ Agricultural Utilities
- **Live Weather (`/weather`):** **WeatherAPI.com** primary live provider with **Open-Meteo** automatic fallback, accurate `Rain now` vs `Today peak` display, `NOW` tile matched to live hero reading, automatic night **Moon / CloudMoon** icons based on real sunrise/sunset, 7-day forecast, and spraying advisor.
- **Mandi Prices (`/mandi`):** Live `data.gov.in` (Agmarknet) rates with watchlist, target price alerts, and market comparisons.
- **Agri-Shops (`/shops`):** Interactive Leaflet map (properly isolated with `isolate z-0` so controls never overlap the mobile navbar!), Street/Satellite toggle, `500m / 1km / 5km` radius selector, and OSRM directions.
- **Profit Tracker (`/profit`):** Itemized crop cycles, MSP comparisons, KCC loan interest toggle, and Firestore cross-device sync.
- **Fertilizer Calculator (`/fertilizer`):** 18 crops, Soil N-P-K adjustments, `Urea + DAP` / `Urea + SSP` / `Organic` modes, and 3-stage split schedules.
- **Government Schemes (`/schemes`):** 24 central & state agricultural schemes.
- **Farmer Community (`/community`) & History (`/history`) & Admin Panel (`/admin`).**

### 🌍 Multi-Language Support
Native support for **6 Indian Languages**: English, Hindi (हिंदी), Telugu (తెలుగు), Kannada (ಕನ್ನಡ), Tamil (தமிழ்), Malayalam (മലയാളം).

---

## 3. Technology Stack & Architecture

### 🖥️ Frontend (Client)
- **Framework:** React 19 + Vite 7 (Installable PWA)
- **Styling & Motion:** Tailwind CSS v4, Framer Motion, Lucide Icons, Chart.js, Leaflet
- **Hosting:** Firebase Hosting (`https://smart-doctor-crop.web.app`)

### ⚙️ Backend (Orchestrator)
- **Runtime:** Node.js (Express)
- **Database & Auth:** Firebase Firestore + Firebase Authentication
- **External APIs:** Gemini (`gemini-3.5-flash-lite`), WeatherAPI.com (+ Open-Meteo fallback), data.gov.in (Agmarknet), Brevo HTTPS Email API, Google Places / Overpass / Photon
- **Hosting:** Render (`https://crop-backend-avko.onrender.com`, service name: `crop-backend`)

### 🧠 AI Service (Vision Engine)
- **Runtime:** Python (FastAPI + Uvicorn)
- **Primary Local Model:** Calibrated **EfficientNet-B0 (ONNX Runtime)** (`ai-service/models/efficientnet_crop_disease.onnx`, `16.08 MB`, trained on PlantVillage + PlantDoc)
- **Fallback:** `python-cv-v3` color/texture heuristic analyzer
- **Hosting:** Render (`https://smart-crop-doctor.onrender.com`, service name: `smart-crop-doctor`)

---

## 4. Local Development Setup

```bash
# 1. AI Service (port 8000)
pip install -r ai-service/requirements.txt
uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000

# 2. Backend (port 5000) — ensure server/.env has your keys
npm --prefix server install
npm --prefix server start

# 3. Frontend (port 5173)
npm --prefix client install
npm --prefix client run dev
```

---

## 5. Deployment Status

| Component | URL / Endpoint | Hosting Provider | Status |
| :--- | :--- | :--- | :--- |
| **Frontend (PWA)** | **[https://smart-doctor-crop.web.app](https://smart-doctor-crop.web.app)** | Firebase Hosting | 🟢 Live |
| **Backend API (`crop-backend`)** | `https://crop-backend-avko.onrender.com` | Render (Node.js) | 🟢 Live |
| **AI Service (`smart-crop-doctor`)** | `https://smart-crop-doctor.onrender.com` | Render (Python) | 🟢 Live |

### Required Backend Env Vars on Render (`crop-backend`)
- `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`
- `WEATHER_API_KEY` *(WeatherAPI.com primary; auto-falls back to Open-Meteo)*
- `DATA_GOV_API_KEY`, `GOOGLE_PLACES_API_KEY`
- `BREVO_API_KEY`, `SMTP_EMAIL`, `SMTP_PASSWORD`
- `ADMIN_EMAILS`, `AI_SERVICE_URL`, `FIREBASE_SERVICE_ACCOUNT`

---

## 📞 Contact
**Project Lead:** Nikil Reddy
**Email:** nikilreddy726@gmail.com
**GitHub:** [Nikilreddy726](https://github.com/Nikilreddy726)

*Built with ❤️ for Indian Farmers*
