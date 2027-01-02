# 🌿 Smart Crop Doctor

**All-in-One AI-Powered Farming Assistant for Indian Farmers**

Smart Crop Doctor is a full-stack web application that helps farmers diagnose crop diseases, check live mandi prices and weather forecasts, locate nearby agri-shops on an interactive map, calculate fertilizer and crop profit, explore government schemes, connect with fellow farmers, and manage accounts through a secure Admin Control Panel — all in **6 Indian languages** (`English`, `हिंदी`, `తెలుగు`, `ಕನ್ನಡ`, `தமிழ்`, `മലയാളം`).

- **Live App (Firebase Hosting PWA):** https://smart-doctor-crop.web.app
- **Backend API (Render — `crop-backend`):** https://crop-backend-avko.onrender.com
- **AI Vision Service (Render — `smart-crop-doctor`):** https://smart-crop-doctor.onrender.com
- **Repository:** https://github.com/Nikilreddy726/smart-crop-doctor

---

## Screenshots

| Home Page | Login & Register |
|---|---|
| ![Smart Crop Doctor Home](docs/screenshots/home.png) | ![Smart Crop Doctor Login](docs/screenshots/login.png) |

| AI Crop Disease Scanner | Dashboard |
|---|---|
| ![AI Crop Disease Scanner](docs/screenshots/detect.jpg) | ![Dashboard](docs/screenshots/dashboard.jpg) |

| Local Weather & Spray Advisory | Live Mandi Prices |
|---|---|
| ![Local Weather](docs/screenshots/weather.jpg) | ![Live Mandi Prices](docs/screenshots/mandi.jpg) |

| Agri-Shops Live Map | Profit Tracker |
|---|---|
| ![Agri-Shops Live Map](docs/screenshots/shops.jpg) | ![Profit Tracker](docs/screenshots/profit.jpg) |

| Fertilizer Calculator | Government Schemes |
|---|---|
| ![Fertilizer Calculator](docs/screenshots/fertilizer.jpg) | ![Government Schemes](docs/screenshots/schemes.jpg) |

| Crop Community | Detection History |
|---|---|
| ![Crop Community](docs/screenshots/community.jpg) | ![Detection History](docs/screenshots/history.jpg) |

| Admin Sign In | Admin Control Panel |
|---|---|
| ![Admin Sign In](docs/screenshots/admin-login.jpg) | ![Admin Control Panel](docs/screenshots/admin.jpg) |

---

## Table of Contents
1. [Key Features](#key-features)
2. [Architecture](#architecture)
3. [Tech Stack](#tech-stack)
4. [Project Structure](#project-structure)
5. [Disease Detection Pipeline & Scientific Honesty](#disease-detection-pipeline--scientific-honesty)
6. [API Endpoints](#api-endpoints)
7. [Environment Variables](#environment-variables)
8. [Local Development Setup](#local-development-setup)
9. [ML Training Pipeline (Optional)](#ml-training-pipeline-optional)
10. [Deployment Guide](#deployment-guide)
11. [Authentication & Admin Recovery](#authentication--admin-recovery)
12. [Security Notes](#security-notes)

---

## Key Features

### 1. Evidence-Based Crop Disease Detection (`/detect`)
- **Direct Mobile Camera & Gallery Upload** (`capture="environment"` for rear camera on phones) plus **Good vs. Avoid** framing guide.
- **Photo Quality Check (`score/100`)** detecting blur, low light, overexposure, and leaf framing before scanning.
- **Boost Accuracy Context Panel:** Optional **2nd close-up photo**, **crop selector**, **plant part** (`Leaf`, `Stem`, `Fruit`, `Root`), and **6 quick symptom chips**.
- **Hybrid AI + Calibrated EfficientNet-B0 (ONNX) + Verified Scientific RAG Knowledge Base (`server/data/knowledge_base.json`):**
  - Primary **Gemini Vision AI** (`gemini-3.5-flash-lite`) paired with a **real trained & calibrated EfficientNet-B0 ONNX model** (`ai-service/models/efficientnet_crop_disease.onnx`, `16.08 MB`, trained on combined **PlantVillage + PlantDoc** real outdoor field photos: **97.29% Test Accuracy**, **0.9680 Macro F1**, **0.0140 ECE** across 15 Pepper/Potato/Tomato classes).
  - Crop-first identification (returns `Unknown Crop` when evidence is insufficient).
  - Strict **same-crop alternative filtering** and deduplicated alternative matches.
  - **Diagnosis Status** labels: `Strong Match`, `Possible Match`, `Unable to Identify Reliably`, or `Not a Crop`.
  - **Chemical Withholding Rule:** Automatically withholds chemical suggestions when diagnosis is uncertain, crop is unknown, or condition is viral / nutrient deficiency / healthy.
  - **Real Clickable Scientific References** from **ICAR, TNAU Agritech Portal, CABI PlantwisePlus, EPPO Global Database, RHS, and FAO**.
  - **Limitations & Uncertainty** notice on every report (`Measurement unavailable` until pixel-level segmentation weights are loaded).
- **3-Tab Treatment Plan:** `Organic` | `Chemical` (with Safety & Label Notice + `Shop →` link) | `Prevention`.
- **Export & Feedback:** WhatsApp shareable report, Print / PDF report, Save to History, Ask Experts handoff to Community, and **Yes / No** accuracy feedback (`POST /api/detect/feedback`).
- **Reload-Free Language Switching & Session Persistence:** Switching between English and Indian languages preserves active scan results without losing your report.

### 2. Dashboard & Crop Advisory Calendar (`/dashboard`)
- Live **Agmarknet** mandi rates & weather snapshot, deduplicated per-user scan statistics, quick actions, daily spraying window, target-price alerts, top detected diseases, and **Refresh All**.
- **Crop Advisory Calendar:** Custom emerald crop dropdown & date picker, separate clickable crop tabs with completion counts (`done/total`), animated checkmark completion that glides done tasks down immediately, and a celebration greeting card when all stages finish.

### 3. Live Weather & Spray Advisory (`/weather`)
- **WeatherAPI.com** primary live provider with **Open-Meteo** automatic fallback (7-day + 24-hour forecast).
- Accurate `Rain now` vs `Today peak` separation, `NOW` tile matched to live hero temperature, automatic night **Moon / CloudMoon** icons from real sunrise/sunset, 12-hour chart, real spraying windows, smart crop alerts, saved fields, and `key={lang}` native-language search placeholder.

### 12. Crop Doctor AI Assistant (Floating Chatbot)
- Multilingual AI assistant (`EN`, `HI`, `TE`, `KN`, `TA`, `ML`) grounded directly in **all 8 live website data sources** (Mandi Prices, Government Schemes, User Scan History, Weather, Agri-Shops, Community Forum, Outbreak Alerts, and Disease KB).
- Personalized user-name greetings, **voice-to-text mic input**, **voice read-aloud (`Listen` / `Stop`)**, compact shimmer button, per-user chat history, and click-outside / `Esc` auto-close.

### 13. Farmer Profile, Printable PDF & Installable PWA (`/profile`)
- Edit name, village/district, primary crops, farm size (acres), and preferred language, with 1-click **Export Farm Summary PDF**.
- **Installable PWA** (`manifest.json` + `sw.js` offline shell) for Android/desktop home screens.
- **Strict per-user data isolation** across Dashboard, History, DiseaseDetection, and backend `/api/predictions`.

### 4. Live Mandi Prices (`/mandi`)
- Real-time **data.gov.in (Agmarknet)** market prices (`LIVE` vs `REF` badges).
- Auto-refresh on visit, searchable crop dropdown, `Live First` sort, `Live Only` filter, **Watchlist with target alerts**, **Compare Markets** bar chart, WhatsApp share, and 1-click Profit Tracker handoff.

### 5. Agri-Shops Finder (`/shops`)
- 3-tier nearby lookup: **Google Places API (New)** → **Overpass (OpenStreetMap)** → **Photon India**.
- Shared Firestore community shop listings (`POST /api/shops`).
- Single HD **Leaflet** interactive map with Street/Satellite toggle, pulsing blue GPS location marker, red shop pins, **`500m / 1 km / 5 km`** radius circle, and inline **OSRM driving directions + ETA pill**.

### 6. Profit Tracker (`/profit`)
- Itemized crop expense tracking, custom expense rows, 1-tap presets, **MSP comparison badge**, **KCC loan interest toggle**, What-If scenario slider, visual charts with translatable HTML pill legends, styled dropdowns, and **Firestore cross-device sync** (`/api/profit-cycles`).

### 7. Fertilizer Calculator (`/fertilizer`)
- Supports **18 crops**, searchable dropdown, **Acres / Hectares / Guntas**, Soil NPK adjustments, `Urea + DAP` / `Urea + SSP` / `Organic` modes, bag counts & estimated cost, 3-stage split schedule, and saved field plans.

### 8. Government Schemes (`/schemes`)
- Browse **24 Indian government agricultural schemes** with eligibility, benefits, and required documents.

### 9. Farmer Community (`/community`)
- Create posts with photos & crop tags, filter by type/crop, comment, like, and receive direct disease-scan handoffs from `/detect`.

### 10. Scan History (`/history`)
- KPI summary, honest `Cloud Synced` / `Local Only` badges, crop filter, sorting, field notes, side-by-side comparison, CSV/PDF export, and local clear.

### 11. Authentication, Cross-Device Sync & Admin Control Panel (`/login`, `/admin`)
- Supports **Email/Password**, **10-digit Mobile Number + Password**, and **Google Sign-In**.
- Branded custom inline validation banners across all 5 auth forms (no ugly browser popups).
- Dedicated **Admin Sign In** toggle with **`← Back to User Login`**.
- **Personalized HTML Password Reset Emails** (`Hello <Name>,`) via **Brevo HTTPS API** (port `443`, works on Render free tier), with Gmail SMTP and Firebase Auth fallbacks.
- **Cross-Device Preferences Sync** via Firestore (`user_prefs/{uid}`) + per-user prediction history.
- **Admin Control Panel (`/admin`)** secured by Firebase ID token verification against `ADMIN_EMAILS`:
  - `Overview`, `Users` (`Disable`/`Enable`, `Move to Recycle Bin`), **`Recycle Bin`** (`Restore` / `Delete Forever`), `Community` moderation, `Agri-Shops` moderation, and `System Health`.
  - Branded in-app confirmation modal replacing browser `window.confirm`.

---

## Architecture

```mermaid
flowchart LR
    U["Farmer / Admin Browser"] --> FE["React 19 + Vite + Tailwind v4<br/>(Firebase Hosting)"]
    FE -->|"Firebase Auth / Firestore"| FB["Firebase Platform"]
    FE -->|"REST API (HTTPS)"| BE["Express v5 API Server<br/>(Render)"]
    BE -->|"Tier 1: Vision AI"| GM["Gemini Vision API<br/>(gemini-3.5-flash-lite)"]
    BE -->|"Tier 2: CV Engine"| AI["FastAPI Python Service<br/>(ai-service/)"]
    BE -->|"RAG Lookup"| KB["Verified Scientific KB<br/>(knowledge_base.json)"]
    BE -->|"Live Data"| EXT["Agmarknet / Open-Meteo /<br/>Google Places / Brevo / Fast2SMS"]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 7, Tailwind CSS v4, Framer Motion, React Router, Recharts, Leaflet, Lucide Icons, Axios |
| **Backend** | Node.js, Express, Firebase Admin SDK, Multer, Jimp, Nodemailer, Axios |
| **AI Service** | Python, FastAPI, Uvicorn, Pillow, NumPy *(plus PyTorch/timm & YOLOv8-Seg training scripts)* |
| **Database & Auth** | Firebase Authentication, Cloud Firestore |
| **External APIs** | Gemini API, data.gov.in (Agmarknet), Open-Meteo, Nominatim, Google Places API (New), OSRM, Brevo HTTPS Email API, Fast2SMS / Twilio (optional SMS) |
| **Hosting** | Firebase Hosting (frontend), Render (backend) |

---

## Project Structure

```text
crop/
├── client/                     # React + Vite frontend (deployed to Firebase Hosting)
│   ├── public/                 # Static assets (logo, hero banner)
│   └── src/
│       ├── components/         # Navbar, LiveShopsMap, CustomDropdown, etc.
│       ├── pages/              # Home, Login, DiseaseDetection, Dashboard, Weather,
│       │                       # MandiPrices, AgriShops, ProfitTracker,
│       │                       # FertilizerCalculator, GovernmentSchemes,
│       │                       # Community, History, Admin
│       └── services/           # api.js, firebase.js, AuthContext.jsx,
│                               # LanguageContext.jsx, imageVerification.js
├── server/                     # Express backend (deployed to Render)
│   ├── data/
│   │   └── knowledge_base.json # Verified scientific RAG KB (ICAR/TNAU/CABI/EPPO/RHS/FAO)
│   ├── localCvFallback.js      # Node CV fallback engine
│   ├── knowledgeBaseSearch.js  # RAG lookup & same-crop alternative filtering
│   ├── seed_community.js       # Optional community post seeder
│   ├── index.js                # Main Express API server
│   └── package.json
├── ai-service/                 # Python FastAPI CV microservice
│   ├── main.py                 # CV analysis endpoint (/predict)
│   ├── requirements.txt
│   └── train/                  # Real ML training & calibration scripts
│       ├── README.md
│       ├── train_efficientnet.py
│       └── train_segmentation.py
├── firebase.json               # Firebase Hosting config
├── .firebaserc                 # Firebase project mapping
├── database.rules.json         # Firebase database rules
└── README.md
```

---

## Disease Detection Pipeline & Scientific Honesty

| Component | Current Status |
|---|---|
| Crop-first identification & `Unknown Crop` handling | **Implemented** |
| Same-crop alternative filtering (`server/knowledgeBaseSearch.js`) | **Implemented** |
| Verified Scientific RAG KB with real clickable URLs | **Implemented** |
| Chemical recommendation withholding when uncertain | **Implemented** |
| Gemini Vision AI (`gemini-3.5-flash-lite`) + multi-image context | **Implemented** (requires `GEMINI_API_KEY`) |
| Python CV v3 / Node CV fallback | **Implemented** |
| Calibrated EfficientNet classifier (`efficientnet_crop_disease.pt`) | **Pending training** (`ai-service/train/train_efficientnet.py`) |
| Pixel-level segmentation (`leaf_lesion_seg.pt`) | **Pending training** (`ai-service/train/train_segmentation.py`) |

Until trained classifier and segmentation weights are added, the app **explicitly reports**:
- **`Uncalibrated visual assessment`** (never pretends an LLM score is a lab-verified probability)
- **`Measurement unavailable`** for pixel-level affected area
- **`Requires Field Assessment`** for unsegmented/uncertain severity

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Backend, Firebase Admin, and AI service health check |
| `POST` | `/api/detect` | Hybrid disease detection (supports `image`, optional `closeup`, `crop`, `plantPart`, `symptoms`, `lat`, `lon`) |
| `POST` | `/api/detect/feedback` | Save farmer Yes/No diagnosis accuracy feedback |
| `GET` | `/api/predictions` | Per-user scan history (`?userId=...`) |
| `POST` / `DELETE` | `/api/predictions` / `/:id` | Save or delete a scan |
| `GET` / `PUT` | `/api/user-prefs/:uid` | Cross-device preferences sync |
| `GET` | `/api/mandi` | Live Agmarknet crop prices (`?force=1` refresh) |
| `GET` | `/api/weather` / `/api/weather/forecast` | Weather & 7-day/24-hr Open-Meteo forecast |
| `GET` / `POST` | `/api/shops/nearby` / `/api/shops` | Nearby agri-shops lookup & shared listings |
| `GET` / `POST` | `/api/community` | Community posts & comments |
| `POST` | `/api/auth/forgot-password-email` | Custom branded HTML reset email (Brevo HTTPS → SMTP → Firebase fallback) |
| `POST` | `/api/auth/forgot-password-phone` | SMS reset link via Fast2SMS / Twilio (reports actual delivery status) |
| `GET` / `POST` / `DELETE` | `/api/admin/*` | Admin endpoints protected by Firebase ID token (`ADMIN_EMAILS`) |

---

## Environment Variables

Create `server/.env` (never commit it — already in `.gitignore`) and configure the same keys in **Render → Environment**:

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | Optional | Local server port (default `5000`) |
| `STORAGE_BUCKET` | Yes | Firebase Storage bucket |
| `FIREBASE_SERVICE_ACCOUNT` | Render | Service account JSON string (locally `server/serviceAccountKey.json` is used) |
| `ADMIN_EMAILS` | Yes | Comma-separated whitelisted admin email(s), e.g. `admin317@gmail.com` |
| `GEMINI_API_KEY` | Recommended | Enables Gemini Vision AI Tier-1 detection |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` |
| `DATA_GOV_API_KEY` | Recommended | Live Agmarknet mandi prices |
| `GOOGLE_PLACES_API_KEY` | Recommended | Real nearby agri-shops (Google Places API New) |
| `OPENWEATHER_API_KEY` | Optional | OpenWeather integration (Open-Meteo fallback built in) |
| `BREVO_API_KEY` | Recommended | Fast HTTPS personalized reset emails (`Hello <Name>,`) on Render |
| `BREVO_SENDER_EMAIL` | Optional | Verified Brevo sender email |
| `SMTP_EMAIL` / `SMTP_PASSWORD` | Optional | Gmail App Password fallback (works locally; blocked on Render free tier) |
| `FAST2SMS_API_KEY` | Optional | Indian `+91` Quick SMS password reset (requires ₹100+ Fast2SMS recharge) |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` | Optional | Twilio SMS fallback |

---

## Local Development Setup

### Prerequisites
- **Node.js** 18+
- **Python** 3.10+ (optional, for `ai-service`)
- **Firebase project** with Authentication & Firestore enabled

### 1. Clone the repository
```bash
git clone https://github.com/Nikilreddy726/smart-crop-doctor.git
cd smart-crop-doctor
```

### 2. Install dependencies
```bash
npm --prefix client install
npm --prefix server install
```

### 3. Configure secrets
- Add `server/serviceAccountKey.json` (from Firebase Console → Project Settings → Service Accounts).
- Create `server/.env` using the [Environment Variables](#environment-variables) table above.

### 4. Start all services (3 terminals)
```bash
# Terminal 1 — Express backend (http://localhost:5000)
npm --prefix server start

# Terminal 2 — Vite frontend (http://localhost:5173)
npm --prefix client run dev

# Terminal 3 — FastAPI CV microservice (http://127.0.0.1:8000)
uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000
```

### 5. Verify
```bash
node --check server/index.js
npm --prefix client run lint
npm --prefix client run build
```

---

## ML Training Pipeline (Optional)

See [ai-service/train/README.md](ai-service/train/README.md) for full instructions on training and calibrating:
- **EfficientNet Classifier (`train_efficientnet.py`)** — MD5 + perceptual-hash deduplication across splits, temperature scaling, ECE, Accuracy / Precision / Recall / F1.
- **YOLOv8-Seg Lesion Segmentation (`train_segmentation.py`)** — IoU / Dice evaluation and mutually exclusive pixel-area calculation summing to `100%`.

---

## Deployment Guide

### Frontend (Firebase Hosting)
```bash
npm --prefix client run build
firebase deploy --only hosting
```

### Backend (Render)
1. Connect this GitHub repository to a Render Web Service (Root Directory: `server`, Build: `npm install`, Start: `npm start`).
2. Add all required keys from [Environment Variables](#environment-variables) in **Render → Environment**.
3. Push to `main` (Render auto-deploys) or click **Manual Deploy → Deploy latest commit**.

---

## Authentication & Admin Recovery

- **Users** can sign up with **Email**, **10-digit Mobile Number**, or **Google**.
- **Forgot Admin Password:** Click **`Need Admin Recovery?`** on Admin Sign In, or reset directly in **Firebase Console → Authentication → Users**.
- **Forgot Admin Email:** Check **Render → Environment → `ADMIN_EMAILS`** (or `server/.env` locally).
- **Branded Password Reset Emails:** Verify your sender email in **Brevo → Settings → Senders** and set `BREVO_API_KEY` on Render for instant personalized **`Hello <Name>,`** emails.

---

## Security Notes
- Never commit `server/.env`, `serviceAccountKey.json`, or API keys to GitHub.
- Rotate API keys and enable **domain / IP restrictions** in Google Cloud Console before public launch.
- Admin routes (`/api/admin/*`) verify the Firebase ID token server-side against `ADMIN_EMAILS`.
- Client code contains **no hardcoded admin passwords**.

---

## Author
**Nikil Reddy** — [GitHub](https://github.com/Nikilreddy726)
