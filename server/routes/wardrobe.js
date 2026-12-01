const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const auth = require('../middleware/auth');
const WardrobeItem = require('../models/WardrobeItem');
const { analyzeClothing } = require('../services/vision');
const uploadsDir = require('../services/uploads');

const router = express.Router();

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype) ? cb(null, true) : cb(new Error('Only image files are allowed')),
});

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const items = await WardrobeItem.find({ user: req.userId }).sort({ createdAt: -1 });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

// Upload a clothing photo: AI fills in attributes, user can edit later
router.post('/', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Image is required' });
    const attrs = await analyzeClothing(req.file.path, req.file.mimetype);
    const item = await WardrobeItem.create({
      user: req.userId,
      imageUrl: `/uploads/${req.file.filename}`,
      slot: attrs.slot,
      category: attrs.category,
      color: attrs.color,
      pattern: attrs.pattern,
      style: attrs.style,
      name: req.body.name || '',
    });
    res.status(201).json({ item, demo: !!attrs.demo });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const allowed = ['slot', 'category', 'color', 'pattern', 'style', 'name'];
    const update = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    });
    const item = await WardrobeItem.findOneAndUpdate({ _id: req.params.id, user: req.userId }, update, {
      new: true,
      runValidators: true,
    });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const item = await WardrobeItem.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    fs.unlink(path.join(uploadsDir, path.basename(item.imageUrl)), () => {});
    res.json({ message: 'Deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
