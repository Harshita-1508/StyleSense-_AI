
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const path = require('path');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/auth');
const wardrobeRoutes = require('./routes/wardrobe');
const recommendRoutes = require('./routes/recommend');

const app = express();

const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:5174',
  'https://stylesense-frontend-3s9r.onrender.com',
  ...String(process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean),
]);

const corsOptions = {
  origin(origin, callback) {
    // Requests without an Origin header (health checks and server-to-server calls)
    // are not browser CORS requests and remain allowed.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
};

// cors() handles OPTIONS preflight requests when mounted as application middleware.
// Credentials remain disabled; only explicitly allowed origins are returned.
app.use(cors(corsOptions));
app.use(express.json());

const uploadsDir = path.resolve(process.env.UPLOADS_DIR || path.join(__dirname, 'uploads'));
require('fs').mkdirSync(uploadsDir, { recursive: true });
const catalogImagesDir = path.resolve(
  process.env.CATALOG_IMAGES_DIR || path.join(__dirname, '..', 'dataset', 'download', 'archive', 'fashion-dataset', 'fashion-dataset', 'images')
);

// Existing uploaded clothing images
app.use('/uploads', express.static(uploadsDir));

// Kaggle Fashion Product Images dataset
app.use(
  '/catalog-images',
  express.static(catalogImagesDir)
);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/wardrobe', wardrobeRoutes);
app.use('/api/recommend', recommendRoutes);

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);

  const mongoConnectionFailure =
    mongoose.connection.readyState !== 1 ||
    ['MongoServerSelectionError', 'MongoNetworkError'].includes(err.name);

  if (mongoConnectionFailure) {
    console.error('[MongoDB] Request failed because the database is not connected.');
    return res.status(503).json({
      message: 'MongoDB is unavailable. Start the MongoDB service or configure MONGO_URI to a reachable database, then try again.',
    });
  }

  if (process.env.NODE_ENV === 'production' && (!err.status || err.status >= 500)) {
    return res.status(err.status || 500).json({ message: 'An unexpected server error occurred.' });
  }

  res.status(err.status || 500).json({
    message: err.message || 'Server error',
  });
});

const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.error('[Configuration] JWT_SECRET must be set in production.');
  process.exit(1);
}
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/stylesense';
const mongoSelectionTimeoutMs = Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS) || 10000;
let mongoHasConnected = false;

function describeMongoTarget(uri) {
  try {
    const parsed = new URL(uri);
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  } catch {
    return 'the configured MONGO_URI';
  }
}

mongoose.connection.on('error', (err) => {
  console.error('[MongoDB] Connection error:', err.message);
});

mongoose.connection.on('connected', () => {
  mongoHasConnected = true;
});

mongoose.connection.on('disconnected', () => {
  if (mongoHasConnected) {
    console.error('[MongoDB] Connection lost. Database-backed authentication and wardrobe features are unavailable until MongoDB reconnects.');
  }
});

console.log(`[MongoDB] Connecting to ${describeMongoTarget(mongoUri)}`);

mongoose
  .connect(mongoUri, { serverSelectionTimeoutMS: mongoSelectionTimeoutMs })
  .then(() => {
    console.log('MongoDB connected');
    app.listen(PORT, () =>
      console.log(`Server running on http://localhost:${PORT}`)
    );
  })
  .catch((err) => {
    console.error('[MongoDB] Startup failed: the configured database is unavailable.');
    console.error('[MongoDB] Confirm that the MongoDB service is running, or set MONGO_URI to a reachable MongoDB server.');
    console.error('[MongoDB] Connection details:', err.message);
    process.exit(1);
  });
