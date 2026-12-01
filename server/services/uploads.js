const fs = require('fs');
const path = require('path');

// Set UPLOADS_DIR to a mounted Render disk path (for example /var/data/uploads)
// when uploaded images must survive service restarts and deployments.
const uploadsDir = path.resolve(
  process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads')
);

fs.mkdirSync(uploadsDir, { recursive: true });

module.exports = uploadsDir;
