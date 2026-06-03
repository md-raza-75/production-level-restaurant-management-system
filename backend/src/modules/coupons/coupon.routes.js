const express = require('express');
const {
  createCoupon,
  getAllCoupons,
  getCouponById,
  updateCoupon,
  deleteCoupon,
  toggleCouponStatus,
  validateCoupon,
  getAvailableCoupons,
  applyCouponToCart
} = require('./coupon.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

// Public/Customer routes
router.post('/validate', protect, validateCoupon);
router.get('/available', protect, getAvailableCoupons);
router.post('/apply', protect, applyCouponToCart);

// Admin only routes
router.post('/', protect, authorize('restaurant_admin', 'super_admin'), createCoupon);
router.get('/', protect, authorize('restaurant_admin', 'super_admin'), getAllCoupons);
router.get('/:id', protect, authorize('restaurant_admin', 'super_admin'), getCouponById);
router.put('/:id', protect, authorize('restaurant_admin', 'super_admin'), updateCoupon);
router.delete('/:id', protect, authorize('restaurant_admin', 'super_admin'), deleteCoupon);
router.patch('/:id/toggle', protect, authorize('restaurant_admin', 'super_admin'), toggleCouponStatus);

module.exports = router;