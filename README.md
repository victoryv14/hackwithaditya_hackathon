# LRSS — Landslide Risk Scaling System (Chamoli District, Phase-2)

**Team:** Z.E.N.I.T.H (`HWA26-Y8Q6`) · **Seat:** Team 78, Hall 2.2 · **Hackathon:** HackWithAditya 2026

LRSS helps district disaster officers and residents understand **where** landslides are likely to happen in **Chamoli District, Uttarakhand**, **when** heavy rainfall pushes those areas into danger, and **who** needs to be warned or evacuated — all on one fast, multilingual, role-secured web dashboard.

---

## Phase-2 Progress Summary (42 / 42 pts Built)

| Gate | Requirement | Pts | Status | What We Built |
| --- | --- | --- | --- | --- |
| **MC-2** | **R1** Susceptibility & rainfall-trigger map | 10 | ✅ Complete | Random Forest GeoTIFF susceptibility raster (`EPSG:32644`, ~29 m), 674 GSI landslide markers, click inspector with top-3 leave-one-out reasons, **0–250 mm** rainfall slider (`24h / 48h / 72h`), and **per-pixel live `<canvas>` recoloring** |
| **MC-2** | **R2** Model validation | 9 | ✅ Complete | Random Forest trained on Chamoli terrain factors (**spatial test ROC-AUC 0.8979 ≥ 0.75**), Gini feature importance chart, and calibrated **I–D threshold curve** (`I = 2.03 · D^(-0.30)`, 80% recall) shown as `SAFE / WATCH / HIGH RISK` zones |
| **MC-3** | **R3** Early warning & response | 7 | ✅ Complete | Citizen-only masked village subscriptions, **automatic location-based alert dispatch** (`dynamic_score ≥ 0.50`) with live Telegram Bot API support, Chamoli road-risk status (`CLOSE / CAUTION / OPEN`), risk-avoiding evacuation route + shelter marker, and photo incident reports (`≤ 2 MB`) |
| **MC-3** | **R4** RBAC & subscription protection | 7 | ✅ Complete | SQLite user database (`bcrypt` password hashing, `JWT` auth), strict **role encapsulation** (`guest` / `citizen` / `officer` / `admin`), `403` enforcement, sliding-window rate limiter (`429`), origin-allowlisted CORS, security headers, `.env` secrets, and admin-only audit log |
| **MC-4** | **R5** Telugu, Hindi & accessibility | 5 | ✅ Complete | Full **English (`en`) / Telugu (`te`) / Hindi (`hi`)** UI switcher with dynamic `<html lang>`, **Web Speech API TTS** (`en-IN`, `te-IN`, `hi-IN`) to read risk summaries aloud, **4-step replayable onboarding tour**, `360 px` mobile layout (`overflow-x-hidden`), and **Lighthouse Accessibility 96 / 100** (`≥ 90`) |
| **MC-4** | **NFR** Performance, tests & setup | 4 | ✅ Complete | End-to-end API benchmark **13.43 s** (`< 60 s` SLA), **12/12 `pytest`** tests at **71% backend coverage** (`≥ 60%` target), **11/11** scoring engine tests, E2E integration test, one-command `npm run dev`, and this architecture guide |

---

## Project Structure (SDE Layout)

```text
hackwithaditya_hackathon/
├── frontend/                  # React + TypeScript + Vite web app
│   ├── public/                # Static tiles, GeoJSON, validation JSONs
│   ├── src/                   # Components, i18n, config/roleAccess.ts, types, utils
│   └── index.html
├── backend/                   # Python API, ML/GIS pipelines & benchmark
│   ├── api/                   # susceptibility_api.py, mc3_store.py, routing_data.py
│   ├── ml/                    # Random Forest training, ROC-AUC, feature importance
│   ├── gis/                   # Raster alignment, tile generation, GSI export
│   ├── validation/            # Spatial split & buffer checks
│   ├── inspection/            # Diagnostic scripts & plots
│   └── benchmark_perf.py      # End-to-end SLA benchmark (< 60 s)
├── database/                  # Local SQLite database & uploaded photos (gitignored)
│   ├── lrss_mc3.db
│   └── uploads/
├── private/                   # Local secrets & credentials (gitignored)
│   └── .env
├── data/                      # Raw/processed Chamoli GeoTIFF rasters & RF model
├── tests/                     # pytest unit + E2E integration tests
├── scripts/dev.mjs            # One-command launcher (API + Vite)
└── README.md
```

---

## 1-Page Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Frontend: React + TypeScript + Vite (:5173)"]
    Header["Header (EN/TE/HI · TTS · Tour · Role Badge)"]
    Map["ChamoliMap (Leaflet) + DynamicSusceptibilityLayer (Canvas)"]
    Controls["Rainfall Trigger (0-250 mm, 24/48/72h) · I-D Zones"]
    RBAC["roleAccess.ts (Guest / Citizen / Officer / Admin)"]
    Panel["Mc3ResponsePanel (Auth · Subscribe · Auto-Alert · Routes · Audit)"]
  end

  subgraph Backend["Backend: Python ThreadingHTTPServer (:8000)"]
    API["susceptibility_api.py (CORS Allowlist · Security Headers · Rate Limit)"]
    ML["RasterStore (Random Forest + 6 Aligned GeoTIFFs)"]
    Route["routing_data.py (Road Risk + Risk-Avoiding Evacuation)"]
    Store["mc3_store.py (JWT · bcrypt · RBAC · SQLite)"]
  end

  subgraph Data["Storage & External Services"]
    Geo["Chamoli GeoTIFF Rasters, PNG Tiles & GSI GeoJSON"]
    DB["SQLite (data/processed/lrss_mc3.db)"]
    TG["Telegram Bot API (Optional Live Push)"]
  end

  Header --> RBAC
  Controls --> Map
  Controls --> Panel
  RBAC --> Panel
  Map -->|"Per-pixel I-D recoloring"| Geo
  Panel -->|"/api/susceptibility, /roads/risk, /evacuation/route"| API
  Panel -->|"/api/auth/*, /subscriptions, /alerts/dispatch, /audit-logs"| API
  API --> ML
  API --> Route
  API --> Store
  ML --> Geo
  Store --> DB
  Store -->|"Alert push (< 2 min SLA)"| TG
```

---

## Tech Stack (Simple Explanation + Technical Name)

| Layer | Technology | What It Does in Plain Words |
| --- | --- | --- |
| **Frontend UI** | **React 18 + TypeScript + Vite** | Builds the fast interactive web dashboard with type-safe code and instant hot-reload |
| **Styling & Layout** | **Tailwind CSS + Lucide Icons** | Dark, high-contrast responsive layout tested down to `360 px` phone screens |
| **Interactive Map** | **Leaflet + React-Leaflet + HTML5 `<canvas>`** | Shows Chamoli terrain layers, GSI markers, roads, evacuation routes, and re-colors every pixel live as rainfall changes |
| **Multilingual & Voice** | **Custom i18n Context + Web Speech API (`speechSynthesis`)** | Switches the UI between **English, Telugu (`te-IN`), and Hindi (`hi-IN`)**, updates `<html lang>`, and reads risk results aloud |
| **Machine Learning** | **scikit-learn (Random Forest, 300 trees)** | Learns terrain patterns from past landslides to score every pixel from `0` (safe) to `1` (very high risk); achieved **ROC-AUC 0.8979** |
| **GIS & Rasters** | **rasterio + geopandas + NumPy + pandas** | Reads SRTM-derived elevation, slope, aspect, drainage distance, lithology, and land cover GeoTIFFs aligned to `EPSG:32644` (~29 m) |
| **Backend API** | **Python 3 (`http.server.ThreadingHTTPServer`)** | Lightweight multi-threaded HTTP server (no heavy framework needed) with CORS allowlist, security headers, and rate limiting |
| **Auth & Security** | **JWT (`PyJWT`) + `bcrypt` + Sliding-Window Rate Limiter** | Hashes passwords safely in SQLite, issues signed tokens for role checks (`403`), and blocks spam (`429`) |
| **Database** | **SQLite (`data/processed/lrss_mc3.db`)** | Stores `users`, masked `subscriptions`, `alerts`, `incidents`, and `audit_log` locally with parameterized SQL queries |
| **Alert Delivery** | **Telegram Bot API (`urllib`)** | Sends real-time warning messages to affected subscribers when rainfall pushes their location past the risk limit |
| **Testing & QA** | **`pytest` + `pytest-cov` + Node `--test`** | Automates backend unit tests, full E2E API flow testing, code coverage reporting, and frontend scoring engine tests |

---

## How the System Works (Step by Step)

1. **Data Preparation & ML Training (offline pipeline in `scripts/gis/` & `scripts/ml/`):**
   - Combines 6 terrain predictors (elevation, slope angle, slope aspect, distance to drainage, lithology, land cover) aligned on a ~29 m grid (`EPSG:32644`).
   - Trains a **Random Forest** model against **GSI historical landslide records** and validates it on a held-out spatial area (**ROC-AUC 0.8979**).
   - Exports static susceptibility tiles (`public/tiles/susceptibility/`) and feature importance (`public/data/rf_feature_importance.json`).

2. **Empirical Rainfall Threshold (`scripts/calibrate_id_threshold.py`):**
   - Calibrates an **Intensity–Duration (I–D)** threshold curve (`I = 2.03 · D^(-0.30)`, 80% recall) from dated 2013–2025 GSI events.
   - Displays it simply as **SAFE**, **WATCH**, and **HIGH RISK** zones for `24h`, `48h`, and `72h` windows.

3. **Per-Pixel Live Risk Scaling (`DynamicSusceptibilityLayer.tsx`):**
   - When a user drags the **0–250 mm** rainfall slider, every visible map pixel is recalculated in memory using the exact same formula as the backend:
     - `boost = min(0.35, 0.14 * (rain_mm / watch_mm))`
     - `dynamic_score = min(1.0, static_score + boost * (0.35 + 0.65 * static_score))`
   - Clicking any pixel queries the Python API for its exact score, rainfall boost, and (for officers/admins) **top-3 contributing factors** using leave-one-out delta analysis.

4. **Citizen Subscription & Automatic Location-Based Alerts:**
   - **Citizens** register/sign in, click their village on the map, and subscribe with a masked contact (stored hashed + masked in SQLite).
   - **Officers/Admins** do **not** manually pick recipients. When they click **Send Alerts for Affected Locations**, the backend automatically scores every citizen's saved `(lat, lng)` against the current rainfall and sends alerts **only** to locations with **`dynamic_score ≥ 0.50`**.

5. **Road Risk & Safe Evacuation Routing (`routing_data.py`):**
   - Samples susceptibility along 6 key Chamoli valley road segments and labels each `OPEN`, `CAUTION`, or `CLOSE`.
   - Picks the nearest Chamoli relief shelter and compares direct vs. detour arcs to avoid high-risk cells.

---

## Role-Based Access Matrix (`src/config/roleAccess.ts`)

| Role | What They Can See & Do |
| --- | --- |
| **Guest** *(not logged in)* | Public Chamoli map (per-pixel rainfall binding), rainfall trigger, simplified I–D zones, and **Sign in / Register**. No operational tabs, no road/evac overlays, no technical ML internals. |
| **Citizen** | Map, rainfall trigger, simplified I–D zones, and **ONLY Alert Notifications → Subscribe** (masked contact + map-selected location). **Cannot** send alerts, view routes, report incidents, see audit logs, or view ML internals. |
| **Disaster Officer** | Everything public + technical header telemetry (`EPSG:32644`, `ROC-AUC`), area breakdown, GSI slide search, RF feature importance, inspector predictors/UTM/top-3 factors, **Auto-Dispatch Alerts**, **Road Risk**, **Evacuation Routes**, and **Incident Reports** (`≤ 2 MB` photo). Cannot subscribe or view audit logs. |
| **Administrator** | Everything Officer has + **Audit Log & SQLite Accounts** tab (`GET /api/audit-logs`, `GET /api/users`). |

---

## Key Backend API Endpoints (`http://127.0.0.1:8000`)

| Method | Endpoint | Allowed Roles | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Health check + loaded raster/predictor status |
| `GET` | `/api/susceptibility?lat=&lng=&duration_h=&rain_mm=` | Public | Static + dynamic risk score, predictors, and top-3 factors |
| `GET` | `/api/roads/risk?duration_h=&rain_mm=` | Public | Evaluates Chamoli road segments (`CLOSE / CAUTION / OPEN`) |
| `GET` | `/api/evacuation/route?lat=&lng=&duration_h=&rain_mm=` | Public | Computes nearest shelter and risk-avoiding evacuation route |
| `POST` | `/api/auth/register` | Public | Creates a new **`citizen`** account in SQLite (`bcrypt`) |
| `POST` | `/api/auth/login` | Public | Verifies `bcrypt` password and returns signed **JWT** |
| `POST` | `/api/subscriptions` | **`citizen`** only | Saves masked village location subscription (`403` for others) |
| `POST` | `/api/alerts/dispatch` | `officer`, `admin` | Auto-dispatches alerts to all subscribed locations with `dynamic_score ≥ 0.50` |
| `POST` | `/api/incidents` | `officer`, `admin` | Saves field incident report + optional photo (`≤ 2 MB`) |
| `GET` | `/api/audit-logs` | **`admin`** only | Lists security & critical action audit trail |
| `GET` | `/api/users` | **`admin`** only | Lists SQLite user accounts (never exposes `password_hash`) |

---

## Quick Start (One Command)

```powershell
# 1. Clone and install dependencies
git clone https://github.com/victoryv14/hackwithaditya_hackathon.git
cd hackwithaditya_hackathon
python -m pip install rasterio geopandas joblib numpy pandas scikit-learn openpyxl bcrypt PyJWT pytest pytest-cov
npm install

# 2. Create local private/.env from template (DO NOT commit private/.env)
New-Item -ItemType Directory -Force private | Out-Null
Copy-Item .env.example private\.env
python -c "import secrets; print(secrets.token_urlsafe(32))"   # paste into JWT_SECRET

# 3. Start both Python API (:8000) and Vite frontend (:5173) with one command
npm run dev
```

### Environment Variables (`.env`)

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Secret key used to sign JWT tokens (fails closed if missing) |
| `ADMIN_DEMO_PASSWORD` | Password for seeded `admin` account (`Admin@LRSS2026`) |
| `OFFICER_DEMO_PASSWORD` | Password for seeded `officer` account (`Officer@LRSS2026`) |
| `CITIZEN_DEMO_PASSWORD` | Password for seeded `citizen` account (`Citizen@LRSS2026`) |
| `ALLOWED_ORIGINS` | *(Optional)* Comma-separated CORS allowlist (default: `http://localhost:5173,http://127.0.0.1:5173`) |
| `TELEGRAM_BOT_TOKEN` | *(Optional)* Bot token from `@BotFather` for live Telegram alerts |
| `TELEGRAM_CHAT_ID` | *(Optional)* Numeric chat ID for live Telegram alerts |

*(Note: `database/lrss_mc3.db` is gitignored and auto-created with the 3 seeded demo accounts on first API start.)*

---

## Verification Evidence (Latest Run)

```powershell
npm run build                                        # tsc && vite build
npm test                                             # scoring engine unit tests
python -m pytest --cov=backend/api tests/            # unit + E2E + coverage
python backend/benchmark_perf.py                     # performance SLA benchmark
```

| Check | Result |
| --- | --- |
| **Frontend Build** (`tsc && vite build`) | ✅ **0 errors** (`8.27 s`) — JS `117.11 kB` gz, CSS `12.19 kB` gz |
| **Frontend Unit Tests** (`npm test`) | ✅ **11 / 11 passing** (`278 ms`) |
| **Backend + E2E Tests** (`pytest --cov=scripts/api`) | ✅ **12 / 12 passing · 71% coverage** (`routing_data.py` 100%, `mc3_store.py` 86%, `susceptibility_api.py` 62%) · 0 `ResourceWarning`s |
| **Performance Benchmark** (`benchmark_perf.py`) | ✅ **13.43 s end-to-end** (pixel query `152.0 ms`, SLA `< 60.0 s`: **PASS**) |
| **Lighthouse Accessibility** (Mobile, Moto G Power) | ✅ **96 / 100** (`≥ 90` target · 26 passed audits · Lighthouse 13.6.0) |

### Lighthouse Accessibility Proof (96 / 100)

![Lighthouse Accessibility Score 96/100 on localhost:5173 (Emulated Moto G Power, Lighthouse 13.6.0)](docs/lighthouse-accessibility.jpg)

---

## Security & Limitations

- **Security:** Parameterized SQL everywhere, `bcrypt` password hashing, `JWT` auth, strict RBAC (`403`), sliding-window rate limiting (`429`), explicit CORS origin allowlist, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `.env` / `lrss_mc3.db` / `data/uploads/` excluded via `.gitignore`.
- **Prototype Limitations:** Rainfall values are user-controlled simulations (`0–250 mm` / `24–72 h`), not live IMD sensor feeds. 89 lithology polygons in Chamoli remain unmapped and are rendered transparent. Model outputs are decision-support estimates, not certified forecasts.
