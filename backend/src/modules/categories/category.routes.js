const express = require('express');
const { getCategories, createCategory, updateCategory, deleteCategory } = require('./category.controller');
const { protect } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.get('/restaurant/:restaurantId', getCategories);
router.post('/', protect, createCategory);
router.put('/:id', protect, updateCategory);
router.delete('/:id', protect, deleteCategory);

module.exports = router;