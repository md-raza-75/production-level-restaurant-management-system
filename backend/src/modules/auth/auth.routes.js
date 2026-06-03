const express = require('express');
const { register, login, getMe } = require('./auth.controller');
const { protect } = require('../../middlewares/auth.middleware');

const router = express.Router();

// Check if controllers are imported correctly
console.log('Auth Controllers:', { register, login, getMe });

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);

module.exports = router;