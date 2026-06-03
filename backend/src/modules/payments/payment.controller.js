const Payment = require('./payment.model');
const Order = require('../orders/order.model');
const Cart = require('../cart/cart.model');
const Notification = require('../notifications/notification.model');
const Razorpay = require('razorpay');
const Stripe = require('stripe');

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// ==================== RAZORPAY INTEGRATION ====================

// @desc    Create Razorpay order
// @route   POST /api/payments/razorpay/create-order
// @access  Private
const createRazorpayOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    
    // Get order details
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if user owns this order
    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    // Check if payment already exists
    const existingPayment = await Payment.findOne({ order: orderId });
    if (existingPayment && existingPayment.status === 'success') {
      return res.status(400).json({ message: 'Payment already completed' });
    }
    
    // Create Razorpay order
    const options = {
      amount: Math.round(order.total * 100), // Amount in paise
      currency: 'INR',
      receipt: `receipt_${order.orderNumber}`,
      payment_capture: 1,
      notes: {
        orderId: order._id.toString(),
        orderNumber: order.orderNumber,
        userId: req.user.id
      }
    };
    
    const razorpayOrder = await razorpay.orders.create(options);
    
    // Save payment record
    const payment = await Payment.create({
      order: orderId,
      user: req.user.id,
      restaurant: order.restaurant,
      gateway: 'razorpay',
      amount: order.total,
      orderId: razorpayOrder.id,
      status: 'pending'
    });
    
    res.json({
      success: true,
      key: process.env.RAZORPAY_KEY_ID,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      orderId: razorpayOrder.id,
      paymentId: payment._id
    });
  } catch (error) {
    console.error('Razorpay order error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Verify Razorpay payment
// @route   POST /api/payments/razorpay/verify
// @access  Private
const verifyRazorpayPayment = async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body;
    
    // Verify signature
    const crypto = require('crypto');
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest('hex');
    
    const isAuthentic = expectedSignature === razorpay_signature;
    
    if (!isAuthentic) {
      return res.status(400).json({ message: 'Invalid payment signature' });
    }
    
    // Find payment record
    const payment = await Payment.findOne({ orderId: razorpay_order_id });
    if (!payment) {
      return res.status(404).json({ message: 'Payment record not found' });
    }
    
    // Update payment status
    payment.status = 'success';
    payment.transactionId = razorpay_payment_id;
    payment.signature = razorpay_signature;
    payment.paidAt = Date.now();
    await payment.save();
    
    // Update order payment status
    const order = await Order.findById(payment.order);
    if (order) {
      order.paymentStatus = 'paid';
      await order.save();
      
      // Clear user's cart
      await Cart.findOneAndUpdate(
        { user: req.user.id },
        { items: [], restaurant: null, couponCode: null, couponDiscount: 0 }
      );
      
      // Send notification
      try {
        await Notification.create({
          user: req.user.id,
          restaurant: order.restaurant,
          type: 'payment',
          title: 'Payment Successful!',
          message: `Your payment of ₹${payment.amount} for order #${order.orderNumber} was successful`,
          data: {
            orderId: order._id,
            paymentId: payment._id,
            transactionId: razorpay_payment_id
          }
        });
      } catch (err) {
        console.log('Notification error:', err.message);
      }
    }
    
    res.json({
      success: true,
      message: 'Payment verified successfully',
      payment
    });
  } catch (error) {
    console.error('Razorpay verification error:', error);
    res.status(500).json({ message: error.message });
  }
};

// ==================== STRIPE INTEGRATION ====================

// @desc    Create Stripe payment intent
// @route   POST /api/payments/stripe/create-intent
// @access  Private
const createStripePaymentIntent = async (req, res) => {
  try {
    const { orderId } = req.body;
    
    // Get order details
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if user owns this order
    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    // Create payment intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(order.total * 100),
      currency: 'inr',
      metadata: {
        orderId: order._id.toString(),
        orderNumber: order.orderNumber,
        userId: req.user.id
      }
    });
    
    // Save payment record
    const payment = await Payment.create({
      order: orderId,
      user: req.user.id,
      restaurant: order.restaurant,
      gateway: 'stripe',
      amount: order.total,
      transactionId: paymentIntent.id,
      status: 'pending'
    });
    
    res.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY
    });
  } catch (error) {
    console.error('Stripe intent error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Confirm Stripe payment
// @route   POST /api/payments/stripe/confirm
// @access  Private
const confirmStripePayment = async (req, res) => {
  try {
    const { paymentIntentId, orderId } = req.body;
    
    // Retrieve payment intent
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    
    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({ message: 'Payment not successful' });
    }
    
    // Find payment record
    const payment = await Payment.findOne({ transactionId: paymentIntentId });
    if (!payment) {
      return res.status(404).json({ message: 'Payment record not found' });
    }
    
    // Update payment status
    payment.status = 'success';
    payment.paidAt = Date.now();
    await payment.save();
    
    // Update order payment status
    const order = await Order.findById(payment.order);
    if (order) {
      order.paymentStatus = 'paid';
      await order.save();
      
      // Clear user's cart
      await Cart.findOneAndUpdate(
        { user: req.user.id },
        { items: [], restaurant: null, couponCode: null, couponDiscount: 0 }
      );
      
      // Send notification
      try {
        await Notification.create({
          user: req.user.id,
          restaurant: order.restaurant,
          type: 'payment',
          title: 'Payment Successful!',
          message: `Your payment of ₹${payment.amount} for order #${order.orderNumber} was successful`,
          data: {
            orderId: order._id,
            paymentId: payment._id,
            transactionId: paymentIntentId
          }
        });
      } catch (err) {
        console.log('Notification error:', err.message);
      }
    }
    
    res.json({
      success: true,
      message: 'Payment confirmed successfully',
      payment
    });
  } catch (error) {
    console.error('Stripe confirmation error:', error);
    res.status(500).json({ message: error.message });
  }
};

// ==================== COMMON PAYMENT APIs ====================

// @desc    Get payment status
// @route   GET /api/payments/status/:orderId
// @access  Private
const getPaymentStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    
    const payment = await Payment.findOne({ order: orderId });
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }
    
    // Check authorization
    if (payment.user.toString() !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    res.json({
      success: true,
      payment: {
        status: payment.status,
        amount: payment.amount,
        gateway: payment.gateway,
        transactionId: payment.transactionId,
        paidAt: payment.paidAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Process cash payment (offline)
// @route   POST /api/payments/cash
// @access  Private
const processCashPayment = async (req, res) => {
  try {
    const { orderId } = req.body;
    
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    
    // Check if user owns this order
    if (order.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    // Create cash payment record
    const payment = await Payment.create({
      order: orderId,
      user: req.user.id,
      restaurant: order.restaurant,
      gateway: 'cash',
      amount: order.total,
      status: 'pending',
      metadata: { paymentMethod: 'cash_on_delivery' }
    });
    
    res.json({
      success: true,
      message: 'Cash on delivery selected',
      payment
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get payment history
// @route   GET /api/payments/history
// @access  Private
const getPaymentHistory = async (req, res) => {
  try {
    const payments = await Payment.find({ user: req.user.id })
      .populate('order', 'orderNumber total orderStatus')
      .sort('-createdAt');
    
    res.json({
      success: true,
      count: payments.length,
      payments
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Refund payment (Admin only)
// @route   POST /api/payments/:paymentId/refund
// @access  Private (Admin)
const refundPayment = async (req, res) => {
  try {
    const { paymentId } = req.params;
    const { reason, amount } = req.body;
    
    const payment = await Payment.findById(paymentId);
    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }
    
    if (payment.status !== 'success') {
      return res.status(400).json({ message: 'Only successful payments can be refunded' });
    }
    
    let refund;
    const refundAmount = amount || payment.amount;
    
    if (payment.gateway === 'razorpay') {
      refund = await razorpay.payments.refund(payment.transactionId, {
        amount: Math.round(refundAmount * 100),
        notes: { reason }
      });
    } else if (payment.gateway === 'stripe') {
      refund = await stripe.refunds.create({
        payment_intent: payment.transactionId,
        amount: Math.round(refundAmount * 100),
        reason: 'requested_by_customer',
        metadata: { reason }
      });
    } else {
      return res.status(400).json({ message: 'Cash payments cannot be refunded via API' });
    }
    
    // Update payment record
    payment.status = 'refunded';
    payment.refundAmount = refundAmount;
    payment.refundReason = reason;
    payment.refundedAt = Date.now();
    await payment.save();
    
    // Update order
    const order = await Order.findById(payment.order);
    if (order) {
      order.paymentStatus = 'refunded';
      await order.save();
    }
    
    res.json({
      success: true,
      message: `Refund of ₹${refundAmount} processed successfully`,
      refund
    });
  } catch (error) {
    console.error('Refund error:', error);
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createRazorpayOrder,
  verifyRazorpayPayment,
  createStripePaymentIntent,
  confirmStripePayment,
  getPaymentStatus,
  processCashPayment,
  getPaymentHistory,
  refundPayment
};