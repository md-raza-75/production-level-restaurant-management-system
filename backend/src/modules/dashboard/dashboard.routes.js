const express = require('express');
const {
  getSuperAdminStats,
  getRestaurantAdminStats,
  getSalesReport,
  getTopSellingItems,
  getCustomerReport
} = require('./dashboard.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

// Super Admin only
router.get('/super-admin/stats', protect, authorize('super_admin'), getSuperAdminStats);
router.get('/customer-report', protect, authorize('super_admin'), getCustomerReport);

// Restaurant Admin + Super Admin
router.get('/restaurant-admin/stats/:restaurantId', protect, authorize('restaurant_admin', 'super_admin'), getRestaurantAdminStats);
router.get('/sales-report', protect, authorize('restaurant_admin', 'super_admin'), getSalesReport);
router.get('/top-items', protect, authorize('restaurant_admin', 'super_admin'), getTopSellingItems);

module.exports = router;