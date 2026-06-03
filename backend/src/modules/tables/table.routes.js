const express = require('express');
const {
  getTables,
  createTable,
  updateTable,
  deleteTable,
  toggleAvailability
} = require('./table.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/restaurant/:restaurantId', protect, authorize('restaurant_admin', 'super_admin'), getTables);
router.post('/', protect, authorize('restaurant_admin', 'super_admin'), createTable);
router.put('/:id', protect, authorize('restaurant_admin', 'super_admin'), updateTable);
router.delete('/:id', protect, authorize('restaurant_admin', 'super_admin'), deleteTable);
router.patch('/:id/toggle', protect, authorize('restaurant_admin', 'super_admin'), toggleAvailability);

module.exports = router;