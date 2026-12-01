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
│   │   ├── weather.js        # OpenWeather lookup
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
| `OPENWEATHER_API_KEY` | optional | Enables weather-aware suggestions |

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

- Uploaded images are stored on the server's disk in development; `uploads/` is git-ignored.
- Never commit `.env`.
