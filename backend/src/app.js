const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

// Import all routes
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const restaurantRoutes = require('./modules/restaurants/restaurant.routes');
const categoryRoutes = require('./modules/categories/category.routes');
const menuItemRoutes = require('./modules/menu-items/menuItem.routes');
const cartRoutes = require('./modules/cart/cart.routes');  // ✅ Add this line
const orderRoutes = require('./modules/orders/order.routes');
const reservationRoutes = require('./modules/reservations/reservation.routes');
const tableRoutes = require('./modules/tables/table.routes');
const reviewRoutes = require('./modules/reviews/review.routes');
const couponRoutes = require('./modules/coupons/coupon.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const notificationRoutes = require('./modules/notifications/notification.routes');
const paymentRoutes = require('./modules/payments/payment.routes');
const app = express();


// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/payments', paymentRoutes);

app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/tables', tableRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/menu-items', menuItemRoutes);
app.use('/api/cart', cartRoutes);  // ✅ Add this line

// Home route
app.get('/', (req, res) => {
  res.json({ 
    message: 'Restaurant Hub API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      users: '/api/users',
      restaurants: '/api/restaurants',
      categories: '/api/categories',
      'menu-items': '/api/menu-items',
      cart: '/api/cart'  // ✅ Add this
    }
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    success: false,
    message: `Route ${req.originalUrl} not found` 
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(500).json({ 
    success: false,
    message: 'Internal server error',
    error: err.message 
  });
});

module.exports = app;