
const fs = require('fs');
const sharp = require('sharp');

const SLOTS = [
  'top',
  'bottom',
  'dress',
  'footwear',
  'outerwear',
  'accessory',
];

function normalize(raw) {
  return {
    slot: SLOTS.includes(raw.slot) ? raw.slot : 'top',
    category: String(raw.category || 'clothing item').toLowerCase(),
    color: String(raw.color || 'unknown').toLowerCase(),
    style: String(raw.style || 'unknown').toLowerCase(),
  };
}

// --------------------------------------------------
// 1. RGB TO HSV
// --------------------------------------------------

function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const difference = max - min;

  let hue = 0;

  if (difference !== 0) {
    if (max === r) {
      hue = 60 * (((g - b) / difference) % 6);
    } else if (max === g) {
      hue = 60 * ((b - r) / difference + 2);
    } else {
      hue = 60 * ((r - g) / difference + 4);
    }
  }

  if (hue < 0) hue += 360;

  return {
    hue,
    saturation: max === 0 ? 0 : difference / max,
    brightness: max,
  };
}

// --------------------------------------------------
// 2. IMPROVED COLOUR DETECTION
// --------------------------------------------------

function getColor(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const difference = max - min;

  const {
    hue,
    saturation,
    brightness,
  } = rgbToHsv(r, g, b);

  // Black
  if (brightness < 0.18) {
    return 'black';
  }

  // White
  if (brightness > 0.88 && saturation < 0.12) {
    return 'white';
  }

  // Grey shades
  if (saturation < 0.12) {
    if (brightness < 0.35) return 'dark gray';
    if (brightness < 0.70) return 'gray';
    return 'light gray';
  }

  // Beige and cream
  // Low-to-medium saturation with a light background tone.
  if (
    hue >= 15 &&
    hue <= 48 &&
    saturation >= 0.08 &&
    saturation <= 0.38 &&
    brightness >= 0.58
  ) {
    return brightness >= 0.78 ? 'cream' : 'beige';
  }

  // Tan
  if (
    hue >= 15 &&
    hue <= 42 &&
    saturation >= 0.18 &&
    saturation <= 0.50 &&
    brightness >= 0.38 &&
    brightness < 0.68
  ) {
    return 'tan';
  }

  // Brown - check before orange
  if (
    hue >= 10 &&
    hue <= 45 &&
    saturation >= 0.20 &&
    brightness < 0.55
  ) {
    return 'brown';
  }

  // Pink
  if (
    (hue >= 320 || hue <= 12) &&
    saturation >= 0.10 &&
    r > g &&
    b > g * 1.02
  ) {
    return 'pink';
  }

  // Purple
  if (hue >= 260 && hue < 320) {
    return 'purple';
  }

  // Red, maroon and burgundy
  if (hue <= 12 || hue >= 345) {
    if (brightness < 0.55 && saturation > 0.35) {
      return 'maroon';
    }

    if (brightness < 0.75 && saturation > 0.35) {
      return 'burgundy';
    }

    return 'red';
  }

  // Orange - require stronger saturation
  if (
    hue >= 12 &&
    hue < 40 &&
    saturation >= 0.40 &&
    brightness >= 0.40
  ) {
    return 'orange';
  }

  // Yellow
  if (hue >= 40 && hue < 70) {
    return 'yellow';
  }

  // Green
  if (hue >= 70 && hue < 165) {
    return 'green';
  }

  // Blue
  if (hue >= 165 && hue < 260) {
    return 'blue';
  }

  return 'mixed';
}

// --------------------------------------------------
// 3. MAIN CLOTHING ANALYSIS
// --------------------------------------------------

async function analyzeClothing(filePath, mimetype) {
  if (!fs.existsSync(filePath)) {
    const err = new Error('Uploaded image file was not found.');
    err.status = 400;
    throw err;
  }

  try {
    const { data, info } = await sharp(filePath)
      .flatten({ background: '#ffffff' })
      .resize(160, 160, { fit: 'inside' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const colorVotes = {};

    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const difference = Math.max(r, g, b) - Math.min(r, g, b);

      const hsv = rgbToHsv(r, g, b);

      // Ignore near-white background
      if (
        r > 238 &&
        g > 238 &&
        b > 238 &&
        difference < 18
      ) {
        continue;
      }

      // Ignore very bright, nearly neutral pixels
      if (
        hsv.saturation < 0.045 &&
        hsv.brightness > 0.72
      ) {
        continue;
      }

      const detectedColor = getColor(r, g, b);

      if (
        detectedColor === 'mixed' ||
        detectedColor === 'unknown'
      ) {
        continue;
      }

      // Give each pixel a vote.
      // Saturated pixels receive slightly more weight.
      const weight = 1 + hsv.saturation * 0.5;

      colorVotes[detectedColor] =
        (colorVotes[detectedColor] || 0) + weight;
    }

    let color = 'unknown';

    const sortedColors = Object.entries(colorVotes)
      .sort((a, b) => b[1] - a[1]);

    if (sortedColors.length > 0) {
      color = sortedColors[0][0];
    }

    console.log('[Vision] Colour votes:', colorVotes);
    console.log('[Vision] Detected colour:', color);

    return normalize({
      slot: 'top',
      category: 'clothing item',
      color,
      style: 'unknown',
    });

  } catch (error) {
    if (error.status) {
      throw error;
    }

    console.error('[Vision] Image analysis error:', error.message);

    const err = new Error(
      'Unable to process this image. Please upload a valid JPG, PNG or WebP image.'
    );

    err.status = 422;
    throw err;
  }
}

module.exports = {
  analyzeClothing,
  getColor,
  rgbToHsv,
  SLOTS,
};
