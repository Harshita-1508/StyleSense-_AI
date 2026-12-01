
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const auth = require('../middleware/auth');
const User = require('../models/User');
const WardrobeItem = require('../models/WardrobeItem');
const Outfit = require('../models/Outfit');

const { analyzeClothing } = require('../services/vision');
const { classifyClothing } = require('../services/classifier');
const { classifyGender } = require('../services/genderClassifier');
const { buildGenderAdvisory } = require('../services/genderAdvisory');
const { getWeather } = require('../services/weather');
const { recommend, OCCASIONS } = require('../services/recommender');
const uploadsDir = require('../services/uploads');

const router = express.Router();

// --------------------------------------------------
// 1. IMAGE UPLOAD CONFIGURATION
// --------------------------------------------------

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = uploadsDir;

      fs.mkdir(uploadDir, { recursive: true }, (err) => {
        cb(err, uploadDir);
      });
    },

    filename: (req, file, cb) => {
      const extension = path.extname(file.originalname).toLowerCase();

      const filename = `rec-${Date.now()}-${Math.round(
        Math.random() * 1e6
      )}${extension}`;

      cb(null, filename);
    },
  }),

  limits: {
    fileSize: 8 * 1024 * 1024,
  },

  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ];

    if (allowedTypes.includes(file.mimetype)) {
      return cb(null, true);
    }

    cb(new Error('Only JPG, PNG, WEBP and GIF images are allowed.'));
  },
});

// --------------------------------------------------
// 2. CONFIGURATION
// --------------------------------------------------

const VALID_GENDERS = ['women', 'men', 'unisex'];

const CLOTHING_TYPES = {
  top: 'top',
  shirt: 'top',
  bottom: 'bottom',
  dress: 'dress',
  skirt: 'bottom',
  footwear: 'footwear',
  outerwear: 'outerwear',
  accessory: 'accessory',
};

// --------------------------------------------------
// 3. NORMALIZE CNN PREDICTION
// --------------------------------------------------

function normalizePredictedSlot(rawSlot) {
  if (!rawSlot || typeof rawSlot !== 'string') {
    return null;
  }

  const value = rawSlot
    .toLowerCase()
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');

  const predictionMap = {
    top: 'top',
    shirt: 'top',
    shirts: 'top',
    't shirt': 'top',
    't shirt top': 'top',
    tshirt: 'top',
    pullover: 'top',
    blouse: 'top',
    sweater: 'top',
    hoodie: 'top',

    bottom: 'bottom',
    trouser: 'bottom',
    trousers: 'bottom',
    pants: 'bottom',
    jeans: 'bottom',
    shorts: 'bottom',
    skirt: 'bottom',
    bottomwear: 'bottom',

    dress: 'dress',
    dresses: 'dress',

    footwear: 'footwear',
    shoe: 'footwear',
    shoes: 'footwear',
    sandal: 'footwear',
    sandals: 'footwear',
    sneaker: 'footwear',
    sneakers: 'footwear',
    'ankle boot': 'footwear',
    boots: 'footwear',

    outerwear: 'outerwear',
    coat: 'outerwear',
    jacket: 'outerwear',

    accessory: 'accessory',
    accessories: 'accessory',
    bag: 'accessory',
    handbag: 'accessory',
  };

  return predictionMap[value] || null;
}

// --------------------------------------------------
// 4. GET OCCASIONS
// --------------------------------------------------

router.get('/occasions', (req, res) => {
  res.json({
    occasions: OCCASIONS,
  });
});

router.use(auth);

// --------------------------------------------------
// 5. GENERATE RECOMMENDATIONS
// --------------------------------------------------

router.post('/', upload.single('image'), async (req, res, next) => {
  let uploadedImagePath;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a clothing image.',
      });
    }

    // Build the absolute path from the exact Multer destination and filename.
    // This is the path on disk that the Python classifier must read.
    uploadedImagePath = req.file.destination && req.file.filename
      ? path.resolve(req.file.destination, req.file.filename)
      : path.resolve(req.file.path);

    if (!fs.existsSync(uploadedImagePath) && req.file.path) {
      const multerPath = path.resolve(req.file.path);
      if (fs.existsSync(multerPath)) uploadedImagePath = multerPath;
    }

    const occasion = String(
      req.body.occasion || 'casual'
    ).trim().toLowerCase();

    const gender = String(
      req.body.gender || ''
    ).trim().toLowerCase();

    const clothingType = String(
      req.body.clothingType || ''
    ).trim().toLowerCase();

    // ----------------------------------------------
    // VALIDATE GENDER
    // ----------------------------------------------

    if (!VALID_GENDERS.includes(gender)) {
      fs.unlink(uploadedImagePath, () => {});

      return res.status(400).json({
        success: false,
        message: 'Please select a valid gender.',
      });
    }

    // The user's validated selection is always the recommendation preference.
    // The model result below can request confirmation, but never replaces it.
    const recommendationGender = gender;

    // ----------------------------------------------
    // VALIDATE CLOTHING TYPE
    // ----------------------------------------------

    const normalizedType = CLOTHING_TYPES[clothingType];

    if (!normalizedType) {
      fs.unlink(uploadedImagePath, () => {});

      return res.status(400).json({
        success: false,
        message: `Invalid clothing type received: "${clothingType}".`,
      });
    }

    // ----------------------------------------------
    // RUN CLOTHING CLASSIFIER
    // ----------------------------------------------

    const classification = await classifyClothing(uploadedImagePath);

    console.log('\n========== IMAGE VALIDATION ==========');
    console.log('Selected type:', normalizedType);
    console.log('CNN result:', classification);

    if (!classification || classification.success !== true) {
      fs.unlink(uploadedImagePath, () => {});

      return res.status(422).json({
        success: false,
        mismatch: true,
        message:
          'Unable to identify the clothing type in this image. Please upload a clearer clothing image.',
        classification,
      });
    }

    // ----------------------------------------------
    // GET PREDICTED CLOTHING TYPE
    // ----------------------------------------------

    const predictedRaw =
      classification.predictedSlot ||
      classification.slot ||
      classification.predictedLabel ||
      classification.label ||
      classification.className;

    const predictedType = normalizePredictedSlot(predictedRaw);

    console.log('CNN predicted type:', predictedRaw);
    console.log('Normalized predicted type:', predictedType);

    if (!predictedType) {
      fs.unlink(uploadedImagePath, () => {});

      return res.status(422).json({
        success: false,
        mismatch: true,
        message:
          'Could not determine the clothing category. Please try another image.',
        classification,
      });
    }

    // ----------------------------------------------
    // COMPARE CLOTHING TYPE
    // ----------------------------------------------

    if (predictedType !== normalizedType) {
      console.log('RESULT: CLOTHING TYPE MISMATCH');

      fs.unlink(uploadedImagePath, () => {});

      return res.status(422).json({
        success: false,
        mismatch: true,
        message:
          'Uploaded image does not match the selected clothing type. Please upload the correct image or change your selection.',

        selectedType: normalizedType,
        detectedType: predictedType,

        classification,
      });
    }

    console.log('RESULT: CLOTHING TYPE MATCHED');

    // ----------------------------------------------
    // RUN GENDER CLASSIFIER
    // ----------------------------------------------

    console.log('\n========== GENDER VALIDATION ==========');

    const genderPrediction = await classifyGender(uploadedImagePath);

    const genderAdvisory = buildGenderAdvisory(gender, genderPrediction);
    const detectedGender = genderAdvisory.detectedGender;
    const confidence = genderAdvisory.confidence;

    console.log('Selected gender:', gender);
    console.log('Detected gender:', detectedGender);
    console.log('Gender confidence:', confidence);

    // The prediction is advisory. The validated user selection remains the
    // recommendation preference, including when confidence is low or it differs.
    const genderMismatch = genderAdvisory.mismatch;

    console.log(genderMismatch
      ? 'Gender prediction differs; continuing with the user-selected gender.'
      : 'Gender prediction is compatible with the user selection.');
    if (genderAdvisory.lowConfidence) {
      console.log('Gender prediction confidence is low; continuing with the user-selected gender.');
    }
    console.log('====================================\n');

    // ----------------------------------------------
    // ANALYZE IMAGE AND GET USER DATA
    // ----------------------------------------------

    const user = await User.findById(req.userId);

    const city =
      String(req.body.city || '').trim() ||
      user?.preferences?.city ||
      '';

    const [
      detected,
      weather,
      wardrobe,
    ] = await Promise.all([
      analyzeClothing(uploadedImagePath, req.file.mimetype),
      getWeather(city),
      WardrobeItem.find({
        user: req.userId,
      }),
    ]);

    // ----------------------------------------------
    // PREPARE BASE ITEM
    // ----------------------------------------------

    const base = {
      ...detected,
      slot: normalizedType,
      category: normalizedType,
      gender: recommendationGender,
    };

    console.log('[DEBUG] Final base item:', base);

    // ----------------------------------------------
    // GENERATE RECOMMENDATIONS
    // ----------------------------------------------

    const recommendations = recommend({
      base,
      occasion,
      wardrobe,
      weather,
      gender: recommendationGender,
    });

    const baseImageUrl = `/uploads/${req.file.filename}`;

    // ----------------------------------------------
    // SUCCESS RESPONSE
    // ----------------------------------------------

    return res.status(200).json({
      success: true,
      mismatch: false,
      genderMismatch,

      message: 'Clothing image matched successfully.',

      selectedClothingType: normalizedType,
      detectedClothingType: predictedType,

      selectedGender: gender,
      detectedGender,
      genderConfidence: confidence,
      genderAdvisory,

      base,
      baseImageUrl,
      weather,

      classification,
      genderPrediction,

      recommendations,

      demo: !!base.demo,
    });

  } catch (err) {
    if (req.file?.path) {
      fs.unlink(uploadedImagePath || req.file.path, () => {});
    }

    next(err);
  }
});

// --------------------------------------------------
// 6. SAVE OUTFIT
// --------------------------------------------------

router.post('/save', async (req, res, next) => {
  try {
    const {
      occasion,
      baseItem,
      baseImageUrl,
      weather,
      recommendations,
    } = req.body;

    if (!occasion || !baseItem || !recommendations) {
      return res.status(400).json({
        message: 'occasion, baseItem and recommendations are required.',
      });
    }

    const outfit = await Outfit.create({
      user: req.userId,
      occasion,
      baseItem,
      baseImageUrl,
      weather,
      recommendations,
    });

    return res.status(201).json({
      success: true,
      message: 'Outfit saved successfully.',
      outfit,
    });

  } catch (err) {
    next(err);
  }
});

// --------------------------------------------------
// 7. GET SAVED OUTFITS
// --------------------------------------------------

router.get('/saved', async (req, res, next) => {
  try {
    const outfits = await Outfit.find({
      user: req.userId,
    }).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      outfits,
    });

  } catch (err) {
    next(err);
  }
});

module.exports = router;
