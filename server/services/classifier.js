
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const PROJECT_ROOT = path.resolve(__dirname, '../..');

const VENV_PYTHON = process.platform === 'win32'
  ? path.join(PROJECT_ROOT, '.venv-ml', 'Scripts', 'python.exe')
  : path.join(PROJECT_ROOT, '.venv-ml', 'bin', 'python');
const SERVER_VENV_PYTHON = process.platform === 'win32'
  ? path.join(__dirname, '..', '.venv-ml', 'Scripts', 'python.exe')
  : path.join(__dirname, '..', '.venv-ml', 'bin', 'python');

const PYTHON_PATH =
  process.env.PYTHON_PATH ||
  (fs.existsSync(VENV_PYTHON)
    ? VENV_PYTHON
    : fs.existsSync(SERVER_VENV_PYTHON)
      ? SERVER_VENV_PYTHON
      : (process.platform === 'win32' ? 'python' : 'python3'));

const PREDICT_SCRIPT = path.join(
  PROJECT_ROOT,
  'ml',
  'predict.py'
);

function classifyClothing(imagePath) {
  return new Promise((resolve) => {
    if (!imagePath || !fs.existsSync(PREDICT_SCRIPT)) {
      return resolve({
        success: false,
        message: 'Image path or prediction script is missing.',
      });
    }

    execFile(
      PYTHON_PATH,
      [PREDICT_SCRIPT, imagePath],
      {
        cwd: PROJECT_ROOT,
        timeout: 60000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        const output = String(stdout || '').trim();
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

        if (result && typeof result.success === 'boolean') {
          return resolve(result);
        }

        let message = 'Unable to classify clothing image.';

        if (error) {
          message = error.killed
            ? 'Clothing classification timed out.'
            : error.message || message;
        }

        if (!output && stderr) {
          message = stderr.trim().split(/\r?\n/).pop() || message;
        }

        console.error('[Clothing Classifier]', message);
        resolve({ success: false, message });
      }
    );
  });
}

module.exports = { classifyClothing };
