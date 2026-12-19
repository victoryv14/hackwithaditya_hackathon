# LRSS: Landslide Risk Scaling System

A map-based prototype for scoring landslide risk along the NH-7 highway corridor between Rishikesh, Devprayag, and Srinagar in Uttarakhand.

## Problem

During heavy rain, district officials have to piece together rainfall data, slope conditions, and past landslide sites from separate sources to decide which highway stretches to close first. LRSS puts those inputs into a single view so each road segment gets a risk score, a tier, and suggested actions by agency.

## What the prototype includes

- Interactive Leaflet map showing 45 road segments along NH-7 from Km 15.0 to Km 84.0 (including Byasi, Totam, Devprayag, Sirobagarh, and Srinagar), with dark, satellite, and street basemaps.
- 48-hour rainfall slider (0 to 250 mm) plus three presets: Dry Season (20 mm), Monsoon Surge (85 mm), and Km 58.2 Cloudburst (145 mm).
- Five risk tiers from Very Low (0–20) to Very High (81–100), clickable in the legend to filter the map.
- Top 5 hotspots panel ranked by current score.
- Side drawer showing the Hazard (H) and Consequence (C) breakdown, four risk drivers (rainfall, slope gradient, past landslides, traffic and detour distance), and agency actions for Police, PWD/BRO, District Magistrate, and the public.

## Tech stack

| Technology | Purpose |
|---|---|
| React | UI components |
| TypeScript | Types and scoring engine |
| Vite | Dev server and build |
| Tailwind CSS | Styling |
| Leaflet | Interactive map |
| GeoJSON | Segment geometry |

## Running locally

Requires Node.js (LTS) and npm.

```bash
git clone <repository-url>
cd <project-folder>
npm install
npm run dev
```

Open the local URL printed in the terminal.

To run the scoring tests:

```bash
npm test
```

To build for production:

```bash
npm run build
```

## Status

Implemented: NH-7 corridor map, 45 segments, five-tier risk scale and filtering, rainfall slider and presets, Top 5 hotspots, score breakdown drawer, and agency action text.

Not yet built: simulated dispatch and audit log, mobile citizen advisory view, and deployment.

## Limitations

This is a hackathon prototype using sample segment attributes and simulated rainfall. It is not connected to live weather APIs, field sensors, or dispatch systems, and the scores are not certified landslide forecasts.
