const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    required: true
  },
  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  title: {
    type: String,
    trim: true,
    maxlength: 100
  },
  comment: {
    type: String,
    required: true,
    maxlength: 1000
  },
  images: [String],
  isVerified: {
    type: Boolean,
    default: false
  },
  isRecommended: {
    type: Boolean,
    default: true
  },
  restaurantReply: {
    comment: String,
    repliedAt: Date
  },
  helpful: {
    count: {
      type: Number,
      default: 0
    },
    users: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }]
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update restaurant rating when review is added/modified
reviewSchema.post('save', async function() {
  const Restaurant = mongoose.model('Restaurant');
  const stats = await this.model('Review').aggregate([
    { $match: { restaurant: this.restaurant, status: 'approved' } },
    { $group: {
      _id: '$restaurant',
      avgRating: { $avg: '$rating' },
      totalReviews: { $sum: 1 }
    }}
  ]);
  
  if (stats.length > 0) {
    await Restaurant.findByIdAndUpdate(this.restaurant, {
      rating: stats[0].avgRating.toFixed(1),
      totalReviews: stats[0].totalReviews
    });
  }
});

module.exports = mongoose.model('Review', reviewSchema);