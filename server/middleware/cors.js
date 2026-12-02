const cors = require('cors');

const LOCAL_FRONTEND_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
];
const PRODUCTION_FRONTEND_ORIGIN = 'https://stylesense-frontend-3s9r.onrender.com';

function createCorsMiddleware(clientOrigins = process.env.CLIENT_ORIGIN) {
  const allowedOrigins = new Set([
    ...LOCAL_FRONTEND_ORIGINS,
    PRODUCTION_FRONTEND_ORIGIN,
    ...String(clientOrigins || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  ]);

  return cors({
    origin(origin, callback) {
      // Requests without an Origin header are health checks or server-to-server calls.
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS'));
    },
    credentials: false,
  });
}

module.exports = {
  createCorsMiddleware,
  LOCAL_FRONTEND_ORIGINS,
  PRODUCTION_FRONTEND_ORIGIN,
};
