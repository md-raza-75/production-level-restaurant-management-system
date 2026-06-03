const express = require('express');
const {
  createReservation,
  getMyReservations,
  getRestaurantReservations,
  updateReservationStatus,
  cancelReservation,
  getAvailableTimeSlots
} = require('./reservation.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/timeslots/:restaurantId', getAvailableTimeSlots);
router.post('/', protect, createReservation);
router.get('/my', protect, getMyReservations);
router.get('/restaurant/:restaurantId', protect, authorize('restaurant_admin', 'super_admin'), getRestaurantReservations);
router.put('/:id/status', protect, authorize('restaurant_admin', 'super_admin'), updateReservationStatus);
router.put('/:id/cancel', protect, cancelReservation);

module.exports = router;