const express = require('express');
const {
  createOrder,
  getMyOrders,
  getOrderById,
  getRestaurantOrders,
  updateOrderStatus,
  cancelOrder
} = require('./order.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.post('/', protect, createOrder);
router.get('/my', protect, getMyOrders);
router.get('/:id', protect, getOrderById);
router.get('/restaurant/:restaurantId', protect, authorize('restaurant_admin', 'super_admin'), getRestaurantOrders);
router.put('/:id/status', protect, authorize('restaurant_admin', 'super_admin'), updateOrderStatus);
router.put('/:id/cancel', protect, cancelOrder);

module.exports = router;