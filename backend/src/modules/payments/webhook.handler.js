const Payment = require('./payment.model');
const Order = require('../orders/order.model');

// Razorpay webhook handler
const handleRazorpayWebhook = async (req, res) => {
  try {
    const crypto = require('crypto');
    const signature = req.headers['x-razorpay-signature'];
    
    const body = JSON.stringify(req.body);
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(body)
      .digest('hex');
    
    if (signature !== expectedSignature) {
      return res.status(400).json({ message: 'Invalid signature' });
    }
    
    const { event, payload } = req.body;
    
    if (event === 'payment.captured') {
      const paymentId = payload.payment.entity.id;
      const orderId = payload.payment.entity.notes.orderId;
      
      await Payment.findOneAndUpdate(
        { orderId: orderId },
        {
          status: 'success',
          transactionId: paymentId,
          paidAt: Date.now()
        }
      );
      
      await Order.findByIdAndUpdate(orderId, { paymentStatus: 'paid' });
    }
    
    res.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ message: error.message });
  }
};

module.exports = { handleRazorpayWebhook };