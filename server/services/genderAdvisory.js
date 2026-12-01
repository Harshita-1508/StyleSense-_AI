const LOW_CONFIDENCE_THRESHOLD = 0.70;

function buildGenderAdvisory(selectedGender, prediction = {}) {
  const detectedGender = prediction.gender || 'unknown';
  const confidence = Number(prediction.confidence) || 0;

  return {
    selectedGender,
    detectedGender,
    confidence,
    mismatch: detectedGender !== 'unisex' &&
      selectedGender !== 'unisex' &&
      detectedGender !== selectedGender,
    lowConfidence: confidence < LOW_CONFIDENCE_THRESHOLD,
  };
}

module.exports = { buildGenderAdvisory };
