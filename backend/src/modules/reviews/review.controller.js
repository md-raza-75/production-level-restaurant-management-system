const Review = require('./review.model');
const Order = require('../orders/order.model');
const Restaurant = require('../restaurants/restaurant.model');

// @desc    Create review
// @route   POST /api/reviews
// @access  Private
const createReview = async (req, res) => {
  try {
    const { restaurantId, orderId, rating, title, comment, isRecommended } = req.body;

    // Check if restaurant exists
    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    // Check if user already reviewed this restaurant
    const existingReview = await Review.findOne({
      user: req.user.id,
      restaurant: restaurantId
    });

    if (existingReview) {
      return res.status(400).json({ message: 'You have already reviewed this restaurant' });
    }

    // If orderId provided, verify user actually ordered from this restaurant
    if (orderId) {
      const order = await Order.findOne({
        _id: orderId,
        user: req.user.id,
        restaurant: restaurantId,
        orderStatus: 'delivered'
      });

      if (order) {
        req.body.isVerified = true;
      }
    }

    const review = await Review.create({
      user: req.user.id,
      restaurant: restaurantId,
      order: orderId,
      rating,
      title,
      comment,
      isRecommended: isRecommended !== undefined ? isRecommended : true,
      isVerified: req.body.isVerified || false
    });

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      review
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get reviews for a restaurant
// @route   GET /api/reviews/restaurant/:restaurantId
// @access  Public
const getRestaurantReviews = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { page = 1, limit = 10, rating, sort = 'latest' } = req.query;

    let query = { restaurant: restaurantId, status: 'approved' };
    if (rating) query.rating = parseInt(rating);

    let sortOption = {};
    if (sort === 'latest') sortOption = { createdAt: -1 };
    if (sort === 'oldest') sortOption = { createdAt: 1 };
    if (sort === 'highest') sortOption = { rating: -1 };
    if (sort === 'lowest') sortOption = { rating: 1 };
    if (sort === 'helpful') sortOption = { 'helpful.count': -1 };

    const reviews = await Review.find(query)
      .populate('user', 'name profileImage')
      .sort(sortOption)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Review.countDocuments(query);

    // Get rating statistics
    const stats = await Review.aggregate([
      { $match: { restaurant: mongoose.Types.ObjectId(restaurantId), status: 'approved' } },
      { $group: {
        _id: '$rating',
        count: { $sum: 1 }
      }},
      { $sort: { _id: 1 } }
    ]);

    const ratingStats = {
      1: 0, 2: 0, 3: 0, 4: 0, 5: 0
    };
    stats.forEach(stat => {
      ratingStats[stat._id] = stat.count;
    });

    res.json({
      success: true,
      reviews,
      stats: {
        total,
        average: await getAverageRating(restaurantId),
        distribution: ratingStats
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Helper function to get average rating
async function getAverageRating(restaurantId) {
  const result = await Review.aggregate([
    { $match: { restaurant: mongoose.Types.ObjectId(restaurantId), status: 'approved' } },
    { $group: {
      _id: null,
      avg: { $avg: '$rating' }
    }}
  ]);
  return result.length > 0 ? result[0].avg.toFixed(1) : 0;
}

// @desc    Get my reviews
// @route   GET /api/reviews/my
// @access  Private
const getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ user: req.user.id })
      .populate('restaurant', 'name logo address')
      .sort('-createdAt');

    res.json({
      success: true,
      count: reviews.length,
      reviews
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update review
// @route   PUT /api/reviews/:id
// @access  Private
const updateReview = async (req, res) => {
  try {
    const { rating, title, comment, isRecommended } = req.body;
    
    let review = await Review.findById(req.params.id);
    
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }
    
    // Check ownership
    if (review.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    // Can't update if already replied by restaurant
    if (review.restaurantReply && review.restaurantReply.comment) {
      return res.status(400).json({ message: 'Cannot update review after restaurant reply' });
    }
    
    review.rating = rating || review.rating;
    review.title = title || review.title;
    review.comment = comment || review.comment;
    review.isRecommended = isRecommended !== undefined ? isRecommended : review.isRecommended;
    review.updatedAt = Date.now();
    
    await review.save();
    
    res.json({
      success: true,
      message: 'Review updated successfully',
      review
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete review
// @route   DELETE /api/reviews/:id
// @access  Private
const deleteReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }
    
    // Check ownership or admin
    if (review.user.toString() !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    await review.deleteOne();
    
    res.json({
      success: true,
      message: 'Review deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark review as helpful
// @route   POST /api/reviews/:id/helpful
// @access  Private
const markHelpful = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }
    
    // Check if user already marked as helpful
    const alreadyHelpful = review.helpful.users.includes(req.user.id);
    
    if (alreadyHelpful) {
      // Remove helpful
      review.helpful.users = review.helpful.users.filter(
        id => id.toString() !== req.user.id
      );
      review.helpful.count--;
    } else {
      // Add helpful
      review.helpful.users.push(req.user.id);
      review.helpful.count++;
    }
    
    await review.save();
    
    res.json({
      success: true,
      message: alreadyHelpful ? 'Removed from helpful' : 'Marked as helpful',
      helpfulCount: review.helpful.count
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Reply to review (Restaurant Admin)
// @route   POST /api/reviews/:id/reply
// @access  Private (Restaurant Admin)
const replyToReview = async (req, res) => {
  try {
    const { comment } = req.body;
    
    if (!comment) {
      return res.status(400).json({ message: 'Reply comment is required' });
    }
    
    const review = await Review.findById(req.params.id)
      .populate('restaurant', 'owner');
    
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }
    
    // Check if user owns this restaurant
    if (review.restaurant.owner.toString() !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    review.restaurantReply = {
      comment,
      repliedAt: Date.now()
    };
    
    await review.save();
    
    res.json({
      success: true,
      message: 'Reply added successfully',
      reply: review.restaurantReply
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Moderate review (Super Admin)
// @route   PUT /api/reviews/:id/moderate
// @access  Private (Super Admin)
const moderateReview = async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    
    const review = await Review.findById(req.params.id);
    
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }
    
    review.status = status;
    await review.save();
    
    res.json({
      success: true,
      message: `Review ${status}`,
      review
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createReview,
  getRestaurantReviews,
  getMyReviews,
  updateReview,
  deleteReview,
  markHelpful,
  replyToReview,
  moderateReview
};