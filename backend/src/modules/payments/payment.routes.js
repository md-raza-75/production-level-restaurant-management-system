const express = require('express');
const {
  createRazorpayOrder,
  verifyRazorpayPayment,
  createStripePaymentIntent,
  confirmStripePayment,
  getPaymentStatus,
  processCashPayment,
  getPaymentHistory,
  refundPayment
} = require('./payment.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

// Razorpay routes
router.post('/razorpay/create-order', protect, createRazorpayOrder);
router.post('/razorpay/verify', protect, verifyRazorpayPayment);

// Stripe routes
router.post('/stripe/create-intent', protect, createStripePaymentIntent);
router.post('/stripe/confirm', protect, confirmStripePayment);

// Common routes
router.get('/status/:orderId', protect, getPaymentStatus);
router.get('/history', protect, getPaymentHistory);
router.post('/cash', protect, processCashPayment);

// Admin only
router.post('/:paymentId/refund', protect, authorize('super_admin'), refundPayment);

module.exports = router;