
const path = require('path');
const { execFile } = require('child_process');

const PROJECT_ROOT = path.resolve(__dirname, '../..');

const PYTHON_PATH =
  process.env.PYTHON_PATH ||
  path.join(
    PROJECT_ROOT,
    '.venv-ml',
    'Scripts',
    'python.exe'
  );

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

        // TensorFlow informational logs and warnings
        // can appear on stderr even when prediction succeeds.
        if (stderr && stderr.trim()) {
          console.log('[Gender Classifier] TensorFlow logs:', stderr);
        }

        if (error) {
          console.error(
            '[Gender Classifier] Python execution failed:',
            error.message
          );

          console.error(
            '[Gender Classifier] stdout:',
            stdout
          );

          console.error(
            '[Gender Classifier] stderr:',
            stderr
          );

          return reject(
            new Error(
              `Gender classification failed: ${error.message}`
            )
          );
        }

        try {
          const lines = stdout
            .trim()
            .split(/\r?\n/)
            .filter(Boolean);

          if (lines.length === 0) {
            throw new Error('Python returned empty output.');
          }

          const result = JSON.parse(
            lines[lines.length - 1]
          );

          if (result.error) {
            throw new Error(result.error);
          }

          if (!VALID_GENDERS.includes(result.gender)) {
            throw new Error(
              `Invalid predicted gender: ${result.gender}`
            );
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

          return resolve(result);

        } catch (parseError) {
          console.error(
            '[Gender Classifier] Prediction parsing failed:',
            parseError.message
          );

          console.error(
            '[Gender Classifier] Python output:',
            stdout
          );

          return reject(parseError);
        }
      }
    );
  });
}

module.exports = {
  classifyGender,
};
