const express = require('express');
const {
  getUsers,
  getUserById,
  updateUser,
  deleteUser,
  addAddress
} = require('./user.controller');
const { protect, authorize } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/', protect, authorize('super_admin'), getUsers);
router.get('/:id', protect, getUserById);
router.put('/:id', protect, updateUser);
router.delete('/:id', protect, authorize('super_admin'), deleteUser);
router.post('/address', protect, addAddress);

module.exports = router;