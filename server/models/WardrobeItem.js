const mongoose = require('mongoose');

const wardrobeItemSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    imageUrl: { type: String, required: true },
    // slot is the broad group used for matching: top, bottom, dress, footwear, outerwear, accessory
    slot: {
      type: String,
      enum: ['top', 'bottom', 'dress', 'footwear', 'outerwear', 'accessory'],
      required: true,
    },
    category: { type: String, default: '' }, // e.g. "oversized t-shirt"
    color: { type: String, default: '' }, // dominant color name, e.g. "white"
    pattern: { type: String, default: 'solid' },
    style: { type: String, default: 'casual' },
    name: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WardrobeItem', wardrobeItemSchema);
