const Order = require('../orders/order.model');
const Restaurant = require('../restaurants/restaurant.model');
const User = require('../users/user.model');
const Reservation = require('../reservations/reservation.model');
const Review = require('../reviews/review.model');
const MenuItem = require('../menu-items/menuItem.model');

// ==================== SUPER ADMIN DASHBOARD ====================

// @desc    Get super admin dashboard stats
// @route   GET /api/dashboard/super-admin/stats
// @access  Private (Super Admin)
const getSuperAdminStats = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    let dateFilter = {};
    
    if (startDate && endDate) {
      dateFilter = {
        createdAt: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      };
    }

    // Get counts
    const [
      totalRestaurants,
      activeRestaurants,
      pendingRestaurants,
      totalUsers,
      totalCustomers,
      totalAdmins,
      totalOrders,
      totalReservations,
      totalReviews
    ] = await Promise.all([
      Restaurant.countDocuments(),
      Restaurant.countDocuments({ status: 'approved', isOpen: true }),
      Restaurant.countDocuments({ status: 'pending' }),
      User.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: { $in: ['restaurant_admin', 'super_admin'] } }),
      Order.countDocuments(dateFilter),
      Reservation.countDocuments(dateFilter),
      Review.countDocuments(dateFilter)
    ]);

    // Get revenue stats
    const revenueStats = await Order.aggregate([
      { $match: { ...dateFilter, paymentStatus: 'paid' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$total' },
          avgOrderValue: { $avg: '$total' },
          totalOrders: { $sum: 1 }
        }
      }
    ]);

    // Get order status distribution
    const orderStatusDistribution = await Order.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: '$orderStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get recent orders
    const recentOrders = await Order.find(dateFilter)
      .populate('user', 'name')
      .populate('restaurant', 'name')
      .sort('-createdAt')
      .limit(10);

    // Get top restaurants by revenue
    const topRestaurants = await Order.aggregate([
      { $match: { ...dateFilter, paymentStatus: 'paid' } },
      {
        $group: {
          _id: '$restaurant',
          revenue: { $sum: '$total' },
          orderCount: { $sum: 1 }
        }
      },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'restaurants',
          localField: '_id',
          foreignField: '_id',
          as: 'restaurant'
        }
      },
      { $unwind: '$restaurant' }
    ]);

    // Get daily sales for chart
    const dailySales = await Order.aggregate([
      { $match: { ...dateFilter, paymentStatus: 'paid' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          sales: { $sum: '$total' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } },
      { $limit: 30 }
    ]);

    res.json({
      success: true,
      stats: {
        restaurants: {
          total: totalRestaurants,
          active: activeRestaurants,
          pending: pendingRestaurants
        },
        users: {
          total: totalUsers,
          customers: totalCustomers,
          admins: totalAdmins
        },
        orders: {
          total: totalOrders,
          totalRevenue: revenueStats[0]?.totalRevenue || 0,
          averageOrderValue: revenueStats[0]?.avgOrderValue || 0
        },
        reservations: totalReservations,
        reviews: totalReviews,
        orderStatus: orderStatusDistribution,
        topRestaurants,
        dailySales,
        recentOrders
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ==================== RESTAURANT ADMIN DASHBOARD ====================

// @desc    Get restaurant admin dashboard stats
// @route   GET /api/dashboard/restaurant-admin/stats/:restaurantId
// @access  Private (Restaurant Admin)
const getRestaurantAdminStats = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { startDate, endDate } = req.query;
    
    let dateFilter = { restaurant: restaurantId };
    
    if (startDate && endDate) {
      dateFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Get restaurant details
    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    // Get order stats
    const orderStats = await Order.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$total' },
          avgOrderValue: { $avg: '$total' },
          pendingOrders: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'pending'] }, 1, 0] }
          },
          preparingOrders: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'preparing'] }, 1, 0] }
          },
          deliveredOrders: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, 1, 0] }
          }
        }
      }
    ]);

    // Get order status distribution
    const orderStatusDistribution = await Order.aggregate([
      { $match: { restaurant: restaurantId } },
      {
        $group: {
          _id: '$orderStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get today's orders
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todayOrders = await Order.countDocuments({
      restaurant: restaurantId,
      createdAt: { $gte: today, $lt: tomorrow }
    });

    const todayRevenue = await Order.aggregate([
      {
        $match: {
          restaurant: restaurantId,
          createdAt: { $gte: today, $lt: tomorrow },
          paymentStatus: 'paid'
        }
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$total' }
        }
      }
    ]);

    // Get top selling items
    const topSellingItems = await Order.aggregate([
      { $match: { restaurant: restaurantId } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.menuItem',
          name: { $first: '$items.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.totalPrice' }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: 10 }
    ]);

    // Get reservation stats
    const reservationStats = await Reservation.aggregate([
      { $match: { restaurant: restaurantId } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const totalReservations = await Reservation.countDocuments({ restaurant: restaurantId });
    const todayReservations = await Reservation.countDocuments({
      restaurant: restaurantId,
      date: { $gte: today, $lt: tomorrow }
    });

    // Get review stats
    const reviewStats = await Review.aggregate([
      { $match: { restaurant: restaurantId, status: 'approved' } },
      {
        $group: {
          _id: null,
          averageRating: { $avg: '$rating' },
          totalReviews: { $sum: 1 },
          fiveStar: {
            $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] }
          },
          fourStar: {
            $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] }
          },
          threeStar: {
            $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] }
          },
          twoStar: {
            $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] }
          },
          oneStar: {
            $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] }
          }
        }
      }
    ]);

    // Get recent orders
    const recentOrders = await Order.find({ restaurant: restaurantId })
      .populate('user', 'name phone')
      .sort('-createdAt')
      .limit(10);

    // Get daily sales for chart (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const dailySales = await Order.aggregate([
      {
        $match: {
          restaurant: restaurantId,
          createdAt: { $gte: sevenDaysAgo },
          paymentStatus: 'paid'
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          sales: { $sum: '$total' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Get menu item stats
    const totalMenuItems = await MenuItem.countDocuments({ restaurant: restaurantId });
    const availableItems = await MenuItem.countDocuments({ 
      restaurant: restaurantId, 
      isAvailable: true 
    });

    res.json({
      success: true,
      stats: {
        restaurant: {
          id: restaurant._id,
          name: restaurant.name,
          rating: restaurant.rating,
          totalReviews: restaurant.totalReviews
        },
        orders: {
          total: orderStats[0]?.totalOrders || 0,
          totalRevenue: orderStats[0]?.totalRevenue || 0,
          averageOrderValue: orderStats[0]?.avgOrderValue || 0,
          pending: orderStats[0]?.pendingOrders || 0,
          preparing: orderStats[0]?.preparingOrders || 0,
          delivered: orderStats[0]?.deliveredOrders || 0,
          today: todayOrders,
          todayRevenue: todayRevenue[0]?.revenue || 0,
          statusDistribution: orderStatusDistribution
        },
        reservations: {
          total: totalReservations,
          today: todayReservations,
          statusDistribution: reservationStats
        },
        reviews: {
          total: reviewStats[0]?.totalReviews || 0,
          averageRating: reviewStats[0]?.averageRating?.toFixed(1) || 0,
          distribution: {
            5: reviewStats[0]?.fiveStar || 0,
            4: reviewStats[0]?.fourStar || 0,
            3: reviewStats[0]?.threeStar || 0,
            2: reviewStats[0]?.twoStar || 0,
            1: reviewStats[0]?.oneStar || 0
          }
        },
        menu: {
          total: totalMenuItems,
          available: availableItems,
          unavailable: totalMenuItems - availableItems
        },
        topSellingItems,
        dailySales,
        recentOrders
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ==================== SALES REPORTS ====================

// @desc    Get sales report
// @route   GET /api/dashboard/sales-report
// @access  Private (Admin)
const getSalesReport = async (req, res) => {
  try {
    const { restaurantId, period = 'month', startDate, endDate } = req.query;
    
    let dateFilter = {};
    let groupFormat = '%Y-%m';
    
    if (restaurantId) dateFilter.restaurant = restaurantId;
    
    if (startDate && endDate) {
      dateFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
      groupFormat = '%Y-%m-%d';
    } else {
      // Default to last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      dateFilter.createdAt = { $gte: thirtyDaysAgo };
      groupFormat = '%Y-%m-%d';
    }

    const salesReport = await Order.aggregate([
      { $match: { ...dateFilter, paymentStatus: 'paid' } },
      {
        $group: {
          _id: { $dateToString: { format: groupFormat, date: '$createdAt' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
          averageOrderValue: { $avg: '$total' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Get total summary
    const summary = await Order.aggregate([
      { $match: { ...dateFilter, paymentStatus: 'paid' } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$total' },
          totalOrders: { $sum: 1 },
          averageOrderValue: { $avg: '$total' }
        }
      }
    ]);

    res.json({
      success: true,
      report: salesReport,
      summary: summary[0] || {
        totalRevenue: 0,
        totalOrders: 0,
        averageOrderValue: 0
      },
      period: period,
      dateRange: {
        from: dateFilter.createdAt?.$gte || null,
        to: dateFilter.createdAt?.$lte || null
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get top selling items report
// @route   GET /api/dashboard/top-items
// @access  Private (Admin)
const getTopSellingItems = async (req, res) => {
  try {
    const { restaurantId, limit = 10, startDate, endDate } = req.query;
    
    let dateFilter = {};
    if (restaurantId) dateFilter.restaurant = restaurantId;
    
    if (startDate && endDate) {
      dateFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const topItems = await Order.aggregate([
      { $match: dateFilter },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.menuItem',
          name: { $first: '$items.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.totalPrice' },
          averagePrice: { $avg: '$items.price' }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: parseInt(limit) }
    ]);

    res.json({
      success: true,
      items: topItems,
      count: topItems.length
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get customer report
// @route   GET /api/dashboard/customer-report
// @access  Private (Super Admin)
const getCustomerReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    let dateFilter = {};
    if (startDate && endDate) {
      dateFilter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // New customers by date
    const newCustomers = await User.aggregate([
      { $match: { role: 'customer', ...dateFilter } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Customer acquisition stats
    const totalCustomers = await User.countDocuments({ role: 'customer' });
    const newCustomersCount = await User.countDocuments({ role: 'customer', ...dateFilter });

    // Active customers (who placed at least one order)
    const activeCustomers = await Order.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$user' } },
      { $count: 'activeCustomers' }
    ]);

    // Repeat customers
    const repeatCustomers = await Order.aggregate([
      { $match: dateFilter },
      { $group: { _id: '$user', orderCount: { $sum: 1 } } },
      { $match: { orderCount: { $gt: 1 } } },
      { $count: 'repeatCustomers' }
    ]);

    res.json({
      success: true,
      stats: {
        totalCustomers,
        newCustomers: newCustomersCount,
        activeCustomers: activeCustomers[0]?.activeCustomers || 0,
        repeatCustomers: repeatCustomers[0]?.repeatCustomers || 0,
        newCustomersTrend: newCustomers
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getSuperAdminStats,
  getRestaurantAdminStats,
  getSalesReport,
  getTopSellingItems,
  getCustomerReport
};