
const path = require('path');
const { execFile } = require('child_process');

const PROJECT_ROOT = path.resolve(__dirname, '../..');

const PYTHON_PATH =
  process.env.PYTHON_PATH ||
  path.join(PROJECT_ROOT, '.venv-ml', 'Scripts', 'python.exe');

const PREDICT_SCRIPT = path.join(
  PROJECT_ROOT,
  'ml',
  'predict.py'
);

function classifyClothing(imagePath) {
  return new Promise((resolve) => {

    execFile(
      PYTHON_PATH,
      [PREDICT_SCRIPT, imagePath],
      {
        cwd: PROJECT_ROOT,
        timeout: 60000,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {

        const output = String(stdout || '').trim();

        // Find the last valid JSON line.
        const lines = output.split(/\r?\n/).filter(Boolean);

        let result = null;

        for (let i = lines.length - 1; i >= 0; i--) {
          try {
            result = JSON.parse(lines[i]);
            break;
          } catch {
            continue;
          }
        }

        // Preserve Python prediction details, even on failure.
        if (result && typeof result.success === 'boolean') {
          return resolve(result);
        }

        // Handle Python execution errors.
        let message = 'Unable to classify clothing image.';

        if (error) {
          if (error.killed) {
            message = 'Clothing classification timed out.';
          } else {
            message = error.message || message;
          }
        }

        if (!output && stderr) {
          message = stderr.trim().split(/\r?\n/).pop() || message;
        }

        resolve({
          success: false,
          message,
        });
      }
    );
  });
}

module.exports = { classifyClothing };
