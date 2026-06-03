const express = require('express');
const {
  getRestaurants,
  getRestaurantById,
  createRestaurant,
  updateRestaurant,
  deleteRestaurant,
  getRestaurantMenu
} = require('./restaurant.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/', getRestaurants);
router.get('/:id', getRestaurantById);
router.get('/:id/menu', getRestaurantMenu);
router.post('/', protect, authorize('restaurant_admin', 'super_admin'), createRestaurant);
router.put('/:id', protect, updateRestaurant);
router.delete('/:id', protect, authorize('super_admin'), deleteRestaurant);

module.exports = router;