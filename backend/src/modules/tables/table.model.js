const mongoose = require('mongoose');

const tableSchema = new mongoose.Schema({
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true
  },
  tableNumber: {
    type: String,
    required: true
  },
  capacity: {
    type: Number,
    required: true,
    min: 1
  },
  description: String,
  isAvailable: {
    type: Boolean,
    default: true
  },
  location: {
    type: String,
    enum: ['indoor', 'outdoor', 'balcony', 'private'],
    default: 'indoor'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Ensure unique table number per restaurant
tableSchema.index({ restaurant: 1, tableNumber: 1 }, { unique: true });

module.exports = mongoose.model('Table', tableSchema);