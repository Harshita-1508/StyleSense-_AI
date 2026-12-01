# StyleSense AI

An AI-powered personalized fashion assistant. Upload one clothing item, pick an occasion, and get matching bottoms, footwear, and accessories, drawn from your own digital wardrobe where possible.

**Stack:** React (Vite), Node.js, Express, MongoDB (Mongoose), JWT auth, Claude vision API for image analysis, OpenWeather API.

## Project structure

```
stylesense-ai/
├── server/
│   ├── index.js              # Express app + MongoDB connection
│   ├── models/               # User, WardrobeItem, Outfit
│   ├── routes/               # auth, wardrobe, recommend
│   ├── services/
│   │   ├── vision.js         # AI image analysis (category, color, pattern, style)
│   │   ├── weather.js        # Open-Meteo and optional OpenWeather lookup
│   │   └── recommender.js    # color/style/occasion/weather outfit logic
│   ├── middleware/auth.js    # JWT check
│   └── uploads/              # local image storage (dev)
└── client/
    └── src/
        ├── pages/            # Login, Recommend, Wardrobe, Saved
        ├── components/       # Navbar, OutfitResult
        ├── api.js, auth.jsx
        └── styles.css
```

## Run it

You need Node 18+ and MongoDB (local install, or a free MongoDB Atlas cluster).

**1. Backend**
```bash
cd server
cp .env.example .env      # then edit .env
npm install
npm run dev               # http://localhost:5000
```

**2. Frontend** (new terminal)
```bash
cd client
npm install
npm run dev               # http://localhost:5173
```

Open http://localhost:5173, create an account, and try it.

## Configuration (`server/.env`)

| Variable | Needed? | Notes |
|---|---|---|
| `MONGO_URI` | yes | Local: `mongodb://127.0.0.1:27017/stylesense` |
| `JWT_SECRET` | yes | Any long random string |
| `ANTHROPIC_API_KEY` | optional | Without it the app runs in **demo mode** (every photo is analysed as a white t-shirt) so you can build the UI without paying for API calls. Get a key at console.anthropic.com |
| `OPENWEATHER_API_KEY` | optional | Open-Meteo works without a key; if set, OpenWeather is tried first and Open-Meteo remains the fallback |

## Render deployment

The client and API are separate Render services. Configure the backend service
with **Root Directory** left blank (the repository root), so the service can
access both `server/` and the sibling `ml/` and generated `dataset/` directories.
Use **Build Command**:

```sh
cd server && npm ci && python3 -m venv .venv-ml && .venv-ml/bin/pip install -r requirements.txt
```

and **Start Command** `cd server && npm start`. The Python environment is created beside
the backend, and the classifiers select that virtual environment automatically
(or use `PYTHON_PATH` if you set it).
Use Python 3.11 for TensorFlow 2.15.1 (the `server/.python-version` file pins
3.11.10). If Render's Node environment does not provide Python 3.11, set
`PYTHON_PATH` to the Python 3.11 executable and install `requirements.txt` into
that interpreter's environment during the build.

For the frontend static site, use **Root Directory** `client`, **Build Command**
`npm ci && npm run build`, and **Publish Directory** `dist`. Set the build-time
variable `VITE_API_URL=https://stylesense-ai-bugs.onrender.com` (no trailing
slash). Add `CLIENT_ORIGIN=https://stylesense-frontend-3s9r.onrender.com` to the
backend. Multiple origins can be comma-separated. Set backend `MONGO_URI` to
the Atlas connection string and `JWT_SECRET` to a long random value. Never put
backend secrets in the frontend service.

Render's service filesystem is temporary. To keep wardrobe images available
after restarts and deploys, attach a persistent disk mounted at `/var/data` and
set backend `UPLOADS_DIR=/var/data/uploads`. Without that disk, image URLs and
database records can become out of sync after a restart. The fashion product
catalog is generated from the local raw `dataset/` source by running
`node scripts/prepare-catalog.js` from the repository root. This writes
`dataset/catalog.json` and 256-pixel display images to
`dataset/catalog-images/`; only those generated files are included in Git, while
the raw CSVs and source images stay ignored. Regenerate the catalog whenever the
source dataset changes, then deploy the generated files with the backend. The
default backend paths use these files; set `CATALOG_PATH` and
`CATALOG_IMAGES_DIR` only if you store them elsewhere. The deployed app can still
recommend from users' own wardrobes without the product catalog.

The recommendation and wardrobe upload routes run the trained TensorFlow models
in `ml/`. This is separate from the optional garment description analyzer.

## How recommendation works

1. **Analyze:** the vision model returns `slot, category, color, pattern, style` for the uploaded image.
2. **Decide needed slots:** e.g. a top needs bottom + footwear + accessory (+ a layer if it's cold).
3. **Score wardrobe items** per slot: color harmony (50%), pattern clash (20%), style/occasion fit (30%).
4. **Fallback ideas:** occasion-specific generic suggestions when the wardrobe has no good match.
5. **Weather notes:** hot / cold / rain advice added from the weather API.

## API summary

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/login` | Account |
| GET/PUT | `/api/auth/me`, `/preferences` | Profile |
| GET/POST | `/api/wardrobe` | List / add item (image upload, AI-tagged) |
| PUT/DELETE | `/api/wardrobe/:id` | Edit tags / remove |
| POST | `/api/recommend` | Image + occasion (+ city) → outfit |
| POST/GET | `/api/recommend/save`, `/saved` | Saved outfits |

## Suggested next steps

1. Get it running locally in demo mode, then add an API key.
2. Move image storage to Cloudinary or S3 (the paper's "cloud storage"): swap multer's disk storage in `routes/wardrobe.js` and `routes/recommend.js`.
3. Add a feedback (like/dislike) button on suggestions and store it, as the groundwork for the paper's "learn from feedback" future work.
4. Add an evaluation: collect ~50 test photos, compare AI tags to hand labels, and report accuracy in your project report.
5. Future work from the paper: virtual try-on, trend analysis, voice input.

## Notes

- Uploaded images use `server/uploads/` locally; set `UPLOADS_DIR` to a persistent
  mount for production. `uploads/` is git-ignored.
- Never commit `.env`.
