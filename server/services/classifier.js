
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
const MODEL_PATH = path.join(PROJECT_ROOT, 'ml', 'fashion_product_model_v2.keras');

function classifyClothing(imagePath) {
  return new Promise((resolve) => {
    if (!imagePath || !fs.existsSync(PREDICT_SCRIPT)) {
      return resolve({
        success: false,
        message: 'Image path or prediction script is missing.',
      });
    }

    // Resolve relative upload paths against the repository root, which is also
    // the child process working directory. Multer normally supplies an absolute
    // path; path.resolve preserves it while normalizing Windows/Linux syntax.
    const resolvedImagePath = path.isAbsolute(imagePath)
      ? path.normalize(imagePath)
      : path.resolve(PROJECT_ROOT, imagePath);

    if (!fs.existsSync(resolvedImagePath)) {
      const message = `Uploaded image does not exist at ${resolvedImagePath}`;
      console.error('[Clothing Classifier]', message);
      return resolve({ success: false, message });
    }

    const startedAt = Date.now();
    execFile(
      PYTHON_PATH,
      [PREDICT_SCRIPT, resolvedImagePath],
      {
        cwd: PROJECT_ROOT,
        // TensorFlow startup and model loading can take close to a minute on
        // small Render instances before Python writes its JSON prediction.
        timeout: 180000,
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
          if (!result.success) {
            console.error('[Clothing Classifier] Prediction failed.', {
              pythonPath: PYTHON_PATH,
              scriptPath: PREDICT_SCRIPT,
              modelPath: result.modelPath || MODEL_PATH,
              modelSizeBytes: result.modelSizeBytes,
              modelSha256: result.modelSha256,
              tensorflowVersion: result.tensorflowVersion,
              kerasVersion: result.kerasVersion,
              numpyVersion: result.numpyVersion,
              exceptionType: result.exceptionType,
              message: result.message,
              pythonStderr: String(stderr || '').trim(),
            });
          }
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

        console.error('[Clothing Classifier] No valid JSON result.', {
          pythonPath: PYTHON_PATH,
          scriptPath: PREDICT_SCRIPT,
          modelPath: MODEL_PATH,
          message,
          durationMs: Date.now() - startedAt,
          processError: error && {
            message: error.message,
            code: error.code,
            signal: error.signal,
            killed: error.killed,
            errno: error.errno,
            syscall: error.syscall,
          },
          pythonStderr: String(stderr || '').trim(),
          pythonStdout: output,
        });
        resolve({ success: false, message });
      }
    );
  });
}

module.exports = { classifyClothing };
