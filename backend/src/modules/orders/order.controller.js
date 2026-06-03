const Order = require('./order.model');
const Cart = require('../cart/cart.model');
const MenuItem = require('../menu-items/menuItem.model');
const Restaurant = require('../restaurants/restaurant.model');
const Notification = require('../notifications/notification.model');

// @desc    Create order from cart
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res) => {
  try {
    const { orderType, paymentMethod, deliveryAddress, specialInstructions } = req.body;
    
    // Get user's cart
    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }
    
    // Check if all items are still available
    for (const item of cart.items) {
      const menuItem = await MenuItem.findById(item.menuItem);
      if (!menuItem || !menuItem.isAvailable) {
        return res.status(400).json({ 
          message: `${item.name} is no longer available` 
        });
      }
    }
    
    // Get restaurant details
    const restaurant = await Restaurant.findById(cart.restaurant);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }
    
    // Create order
    const order = await Order.create({
      user: req.user.id,
      restaurant: cart.restaurant,
      items: cart.items,
      subtotal: cart.subtotal,
      tax: cart.tax,
      deliveryCharge: cart.deliveryCharge,
      discount: cart.discount,
      couponCode: cart.couponCode,
      couponDiscount: cart.couponDiscount,
      total: cart.total,
      orderType,
      paymentMethod,
      deliveryAddress,
      specialInstructions
    });
    
    // Clear the cart after order is placed
    cart.items = [];
    cart.restaurant = null;
    cart.couponCode = null;
    cart.couponDiscount = 0;
    await cart.save();
    
    // ========== SEND NOTIFICATIONS ==========
    
    // 1. Send real-time notification via Socket.io
    const io = req.app.get('io');
    if (io) {
      // Notify restaurant admin
      io.to(`restaurant_${order.restaurant}`).emit('new-order', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        total: order.total,
        customerName: req.user.name,
        orderType: order.orderType,
        timestamp: new Date()
      });
      
      // Notify customer
      io.to(`user_${req.user.id}`).emit('order-placed', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        status: order.orderStatus,
        total: order.total,
        estimatedTime: '30-40 minutes'
      });
    }
    
    // 2. Create in-app notification for restaurant admin
    try {
      await Notification.create({
        user: restaurant.owner,
        restaurant: order.restaurant,
        type: 'order',
        title: '🆕 New Order Received!',
        message: `Order #${order.orderNumber} from ${req.user.name} for ₹${order.total}`,
        priority: 'high',
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          total: order.total,
          customerId: req.user.id,
          customerName: req.user.name
        }
      });
    } catch (err) {
      console.log('Admin notification error:', err.message);
    }
    
    // 3. Create in-app notification for customer
    try {
      await Notification.create({
        user: req.user.id,
        restaurant: order.restaurant,
        type: 'order',
        title: '✅ Order Placed Successfully!',
        message: `Your order #${order.orderNumber} has been placed. Total: ₹${order.total}`,
        priority: 'medium',
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          total: order.total,
          status: order.orderStatus
        }
      });
    } catch (err) {
      console.log('Customer notification error:', err.message);
    }
    
    // ========== END NOTIFICATIONS ==========
    
    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get my orders
// @route   GET /api/orders/my
// @access  Private
const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id })
      .populate('restaurant', 'name logo')
      .sort('-createdAt');
    
    res.json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get order details
// @route   GET /api/orders/:id
// @access  Private
const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('restaurant', 'name address contactNumber logo')
      .populate('user', 'name phone email');
    
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if user owns this order or is admin
    if (order.user._id.toString() !== req.user.id && req.user.role !== 'restaurant_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    res.json({ success: true, order });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get restaurant orders (for admin)
// @route   GET /api/orders/restaurant/:restaurantId
// @access  Private (Restaurant Admin)
const getRestaurantOrders = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;
    
    let query = { restaurant: restaurantId };
    if (status) query.orderStatus = status;
    
    const orders = await Order.find(query)
      .populate('user', 'name phone email')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    const total = await Order.countDocuments(query);
    
    res.json({
      success: true,
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update order status
// @route   PUT /api/orders/:id/status
// @access  Private (Restaurant Admin)
const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['pending', 'confirmed', 'preparing', 'ready', 'out-for-delivery', 'delivered', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }
    
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    const oldStatus = order.orderStatus;
    order.orderStatus = status;
    if (status === 'delivered') {
      order.deliveredAt = Date.now();
    }
    
    await order.save();
    
    // ========== SEND STATUS UPDATE NOTIFICATIONS ==========
    
    const io = req.app.get('io');
    if (io) {
      // Notify customer about status change
      io.to(`user_${order.user}`).emit('order-status-update', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        oldStatus: oldStatus,
        newStatus: status,
        message: getStatusMessage(status)
      });
    }
    
    // Create notification for customer
    try {
      await Notification.create({
        user: order.user,
        restaurant: order.restaurant,
        type: 'order',
        title: `Order ${getStatusTitle(status)}`,
        message: `Your order #${order.orderNumber} is ${getStatusMessage(status)}`,
        priority: status === 'delivered' ? 'high' : 'medium',
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          status: status
        }
      });
    } catch (err) {
      console.log('Status notification error:', err.message);
    }
    
    // ========== END NOTIFICATIONS ==========
    
    res.json({
      success: true,
      message: `Order status updated to ${status}`,
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Helper function for status messages
function getStatusMessage(status) {
  const messages = {
    'pending': 'pending confirmation',
    'confirmed': 'confirmed',
    'preparing': 'being prepared',
    'ready': 'ready for pickup/delivery',
    'out-for-delivery': 'out for delivery',
    'delivered': 'delivered',
    'cancelled': 'cancelled'
  };
  return messages[status] || status;
}

function getStatusTitle(status) {
  const titles = {
    'pending': 'Order Received',
    'confirmed': 'Order Confirmed',
    'preparing': 'Order Being Prepared',
    'ready': 'Order Ready',
    'out-for-delivery': 'Order Out for Delivery',
    'delivered': 'Order Delivered',
    'cancelled': 'Order Cancelled'
  };
  return titles[status] || 'Order Update';
}

// @desc    Cancel order
// @route   PUT /api/orders/:id/cancel
// @access  Private
const cancelOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if user owns this order
    if (order.user.toString() !== req.user.id && req.user.role !== 'restaurant_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    // Can only cancel if order is pending or confirmed
    if (order.orderStatus !== 'pending' && order.orderStatus !== 'confirmed') {
      return res.status(400).json({ message: 'Order cannot be cancelled at this stage' });
    }
    
    order.orderStatus = 'cancelled';
    await order.save();
    
    // Send cancellation notification
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${order.user}`).emit('order-cancelled', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        message: `Your order #${order.orderNumber} has been cancelled`
      });
    }
    
    // Create notification
    try {
      await Notification.create({
        user: order.user,
        restaurant: order.restaurant,
        type: 'order',
        title: 'Order Cancelled',
        message: `Your order #${order.orderNumber} has been cancelled`,
        priority: 'high',
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          status: 'cancelled'
        }
      });
    } catch (err) {
      console.log('Cancel notification error:', err.message);
    }
    
    res.json({
      success: true,
      message: 'Order cancelled successfully',
      order
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getOrderById,
  getRestaurantOrders,
  updateOrderStatus,
  cancelOrder
};