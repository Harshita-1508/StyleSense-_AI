
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const PROJECT_ROOT = path.resolve(__dirname, '../..');

// Automatically select Python executable according to OS.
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

const SCRIPT_PATH = path.join(
  PROJECT_ROOT,
  'ml',
  'predict_gender.py'
);

const VALID_GENDERS = ['men', 'women', 'unisex'];

function classifyGender(imagePath) {
  return new Promise((resolve, reject) => {
    if (!imagePath) {
      return reject(new Error('Image path is required.'));
    }

    if (!fs.existsSync(SCRIPT_PATH)) {
      return reject(new Error(`Python script not found: ${SCRIPT_PATH}`));
    }

    execFile(
      PYTHON_PATH,
      [SCRIPT_PATH, imagePath],
      {
        timeout: 120000,
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        if (stderr && stderr.trim()) {
          console.log('[Gender Classifier] Python logs:', stderr);
        }

        if (error) {
          console.error('[Gender Classifier] Python execution failed:', error.message);
          console.error('[Gender Classifier] stdout:', stdout);
          console.error('[Gender Classifier] stderr:', stderr);

          return reject(
            new Error(`Gender classification failed: ${error.message}`)
          );
        }

        try {
          const lines = stdout.trim().split(/\r?\n/).filter(Boolean);

          if (lines.length === 0) {
            throw new Error('Python returned empty output.');
          }

          const result = JSON.parse(lines[lines.length - 1]);

          if (result.error) {
            throw new Error(result.error);
          }

          if (!VALID_GENDERS.includes(result.gender)) {
            throw new Error(`Invalid predicted gender: ${result.gender}`);
          }

          if (
            typeof result.confidence !== 'number' ||
            !Number.isFinite(result.confidence) ||
            result.confidence < 0 ||
            result.confidence > 1
          ) {
            throw new Error('Invalid confidence score.');
          }

          console.log(
            '[Gender Classifier] Prediction:',
            result.gender,
            'Confidence:',
            result.confidence
          );

          resolve(result);
        } catch (parseError) {
          console.error('[Gender Classifier] Parsing failed:', parseError.message);
          console.error('[Gender Classifier] Python output:', stdout);
          reject(parseError);
        }
      }
    );
  });
}

module.exports = {
  classifyGender,
};
