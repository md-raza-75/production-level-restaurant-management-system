const Coupon = require('./coupon.model');
const Order = require('../orders/order.model');

// ==================== ADMIN APIs ====================

// @desc    Create coupon
// @route   POST /api/coupons
// @access  Private (Restaurant Admin/Super Admin)
const createCoupon = async (req, res) => {
  try {
    const {
      code,
      name,
      description,
      restaurant,
      type,
      value,
      minimumOrder,
      maximumDiscount,
      expiryDate,
      usageLimit,
      perUserLimit,
      applicableOn
    } = req.body;

    // Check if coupon already exists
    const existingCoupon = await Coupon.findOne({ code: code.toUpperCase() });
    if (existingCoupon) {
      return res.status(400).json({ message: 'Coupon code already exists' });
    }

    const coupon = await Coupon.create({
      code: code.toUpperCase(),
      name,
      description,
      restaurant: restaurant || null,
      type,
      value,
      minimumOrder: minimumOrder || 0,
      maximumDiscount,
      expiryDate,
      usageLimit,
      perUserLimit: perUserLimit || 1,
      applicableOn: applicableOn || 'all'
    });

    res.status(201).json({
      success: true,
      message: 'Coupon created successfully',
      coupon
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all coupons
// @route   GET /api/coupons
// @access  Private (Admin)
const getAllCoupons = async (req, res) => {
  try {
    const { restaurant, isActive, page = 1, limit = 20 } = req.query;
    
    let query = {};
    if (restaurant) query.restaurant = restaurant;
    if (isActive !== undefined) query.isActive = isActive === 'true';
    
    const coupons = await Coupon.find(query)
      .populate('restaurant', 'name')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(parseInt(limit));
    
    const total = await Coupon.countDocuments(query);
    
    res.json({
      success: true,
      coupons,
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

// @desc    Get coupon by ID
// @route   GET /api/coupons/:id
// @access  Private (Admin)
const getCouponById = async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id).populate('restaurant', 'name');
    
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    
    res.json({ success: true, coupon });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update coupon
// @route   PUT /api/coupons/:id
// @access  Private (Admin)
const updateCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    
    const updatedCoupon = await Coupon.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );
    
    res.json({
      success: true,
      message: 'Coupon updated successfully',
      coupon: updatedCoupon
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete coupon
// @route   DELETE /api/coupons/:id
// @access  Private (Admin)
const deleteCoupon = async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    
    await coupon.deleteOne();
    
    res.json({
      success: true,
      message: 'Coupon deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Toggle coupon status
// @route   PATCH /api/coupons/:id/toggle
// @access  Private (Admin)
const toggleCouponStatus = async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    
    if (!coupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    
    coupon.isActive = !coupon.isActive;
    await coupon.save();
    
    res.json({
      success: true,
      message: `Coupon ${coupon.isActive ? 'activated' : 'deactivated'}`,
      isActive: coupon.isActive
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ==================== PUBLIC/CUSTOMER APIs ====================

// @desc    Validate coupon
// @route   POST /api/coupons/validate
// @access  Private
const validateCoupon = async (req, res) => {
  try {
    const { code, restaurantId, subtotal } = req.body;
    
    if (!code) {
      return res.status(400).json({ message: 'Coupon code is required' });
    }
    
    // Find coupon
    const coupon = await Coupon.findOne({ code: code.toUpperCase() });
    
    if (!coupon) {
      return res.status(404).json({ message: 'Invalid coupon code' });
    }
    
    // Check if coupon is valid
    const isValid = await coupon.isValid(req.user.id);
    if (!isValid.valid) {
      return res.status(400).json({ message: isValid.message });
    }
    
    // Check restaurant specific coupon
    if (coupon.restaurant && coupon.restaurant.toString() !== restaurantId) {
      return res.status(400).json({ message: 'Coupon is not valid for this restaurant' });
    }
    
    // Check minimum order
    if (subtotal < coupon.minimumOrder) {
      return res.status(400).json({ 
        message: `Minimum order amount of ₹${coupon.minimumOrder} required for this coupon` 
      });
    }
    
    // Check per user limit
    const userOrders = await Order.countDocuments({
      user: req.user.id,
      couponCode: coupon.code
    });
    
    if (userOrders >= coupon.perUserLimit) {
      return res.status(400).json({ message: 'You have already used this coupon maximum times' });
    }
    
    // Calculate discount
    let discount = 0;
    if (coupon.type === 'percentage') {
      discount = (subtotal * coupon.value) / 100;
      if (coupon.maximumDiscount && discount > coupon.maximumDiscount) {
        discount = coupon.maximumDiscount;
      }
    } else {
      discount = coupon.value;
    }
    
    res.json({
      success: true,
      valid: true,
      coupon: {
        code: coupon.code,
        name: coupon.name,
        type: coupon.type,
        value: coupon.value,
        discount: Math.round(discount),
        message: `Coupon applied! You saved ₹${Math.round(discount)}`
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get available coupons
// @route   GET /api/coupons/available
// @access  Private
const getAvailableCoupons = async (req, res) => {
  try {
    const { restaurantId, subtotal } = req.query;
    
    const query = {
      isActive: true,
      startDate: { $lte: new Date() },
      expiryDate: { $gte: new Date() }
    };
    
    if (restaurantId) {
      query.$or = [
        { restaurant: restaurantId },
        { restaurant: null }
      ];
    }
    
    const coupons = await Coupon.find(query)
      .populate('restaurant', 'name')
      .sort('-value');
    
    // Filter coupons based on conditions
    const availableCoupons = [];
    for (const coupon of coupons) {
      const isValid = await coupon.isValid(req.user.id);
      
      // Check minimum order
      if (subtotal && subtotal < coupon.minimumOrder) {
        continue;
      }
      
      // Check per user limit
      const userOrders = await Order.countDocuments({
        user: req.user.id,
        couponCode: coupon.code
      });
      
      if (userOrders >= coupon.perUserLimit) {
        continue;
      }
      
      if (isValid.valid) {
        availableCoupons.push({
          _id: coupon._id,
          code: coupon.code,
          name: coupon.name,
          description: coupon.description,
          type: coupon.type,
          value: coupon.value,
          minimumOrder: coupon.minimumOrder,
          discount: coupon.type === 'percentage' 
            ? `${coupon.value}% OFF` 
            : `₹${coupon.value} OFF`
        });
      }
    }
    
    res.json({
      success: true,
      count: availableCoupons.length,
      coupons: availableCoupons
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Apply coupon to cart (integrated with cart module)
// @route   POST /api/coupons/apply
// @access  Private
const applyCouponToCart = async (req, res) => {
  try {
    const { code, cartId } = req.body;
    const Cart = require('../cart/cart.model');
    
    // Validate coupon
    const cart = await Cart.findById(cartId);
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }
    
    const coupon = await Coupon.findOne({ code: code.toUpperCase() });
    if (!coupon) {
      return res.status(404).json({ message: 'Invalid coupon code' });
    }
    
    // Check validity
    const isValid = await coupon.isValid(req.user.id);
    if (!isValid.valid) {
      return res.status(400).json({ message: isValid.message });
    }
    
    // Check restaurant
    if (coupon.restaurant && coupon.restaurant.toString() !== cart.restaurant.toString()) {
      return res.status(400).json({ message: 'Coupon not applicable for this restaurant' });
    }
    
    // Check minimum order
    if (cart.subtotal < coupon.minimumOrder) {
      return res.status(400).json({ 
        message: `Minimum order of ₹${coupon.minimumOrder} required` 
      });
    }
    
    // Calculate discount
    let discount = 0;
    if (coupon.type === 'percentage') {
      discount = (cart.subtotal * coupon.value) / 100;
      if (coupon.maximumDiscount && discount > coupon.maximumDiscount) {
        discount = coupon.maximumDiscount;
      }
    } else {
      discount = coupon.value;
    }
    
    // Update cart
    cart.couponCode = coupon.code;
    cart.couponDiscount = Math.round(discount);
    await cart.save();
    
    res.json({
      success: true,
      message: `Coupon applied! You saved ₹${Math.round(discount)}`,
      discount: Math.round(discount),
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  // Admin
  createCoupon,
  getAllCoupons,
  getCouponById,
  updateCoupon,
  deleteCoupon,
  toggleCouponStatus,
  // Customer
  validateCoupon,
  getAvailableCoupons,
  applyCouponToCart
};