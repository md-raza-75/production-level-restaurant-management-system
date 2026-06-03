const express = require('express');
const {
  createReview,
  getRestaurantReviews,
  getMyReviews,
  updateReview,
  deleteReview,
  markHelpful,
  replyToReview,
  moderateReview
} = require('./review.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

// Public routes
router.get('/restaurant/:restaurantId', getRestaurantReviews);

// Protected routes
router.post('/', protect, createReview);
router.get('/my', protect, getMyReviews);
router.put('/:id', protect, updateReview);
router.delete('/:id', protect, deleteReview);
router.post('/:id/helpful', protect, markHelpful);

// Admin only routes
router.post('/:id/reply', protect, authorize('restaurant_admin', 'super_admin'), replyToReview);
router.put('/:id/moderate', protect, authorize('super_admin'), moderateReview);

module.exports = router;