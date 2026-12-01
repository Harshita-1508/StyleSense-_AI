const mongoose = require('mongoose');

const outfitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    occasion: { type: String, required: true },
    baseItem: { type: Object, required: true }, // analyzed attributes of the uploaded item
    baseImageUrl: { type: String, default: '' },
    weather: { type: Object, default: null },
    recommendations: { type: Object, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Outfit', outfitSchema);
