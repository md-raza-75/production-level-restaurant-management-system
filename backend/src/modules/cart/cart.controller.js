const Cart = require('./cart.model');
const MenuItem = require('../menu-items/menuItem.model');

// @desc    Get user cart
// @route   GET /api/cart
// @access  Private
const getCart = async (req, res) => {
  try {
    let cart = await Cart.findOne({ user: req.user.id })
      .populate('items.menuItem')
      .populate('restaurant', 'name deliveryCharge minimumOrder');
    
    if (!cart) {
      // Return empty cart if doesn't exist
      return res.json({
        success: true,
        cart: {
          items: [],
          subtotal: 0,
          tax: 0,
          deliveryCharge: 0,
          discount: 0,
          total: 0
        }
      });
    }
    
    res.json({ success: true, cart });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add item to cart
// @route   POST /api/cart/add
// @access  Private
const addToCart = async (req, res) => {
  try {
    const { menuItemId, quantity = 1, addOns = [] } = req.body;
    
    // Get menu item details
    const menuItem = await MenuItem.findById(menuItemId);
    if (!menuItem) {
      return res.status(404).json({ message: 'Menu item not found' });
    }
    
    if (!menuItem.isAvailable) {
      return res.status(400).json({ message: 'This item is currently unavailable' });
    }
    
    // Find or create cart
    let cart = await Cart.findOne({ user: req.user.id });
    
    if (!cart) {
      cart = new Cart({
        user: req.user.id,
        restaurant: menuItem.restaurant,
        items: []
      });
    }
    
    // Check if adding from different restaurant
    if (cart.restaurant && cart.restaurant.toString() !== menuItem.restaurant.toString()) {
      return res.status(400).json({ 
        message: 'Cart already has items from another restaurant. Please clear cart first.' 
      });
    }
    
    // Set restaurant
    cart.restaurant = menuItem.restaurant;
    
    // Calculate item total price
    const addOnsTotal = addOns.reduce((sum, addon) => sum + addon.price, 0);
    const itemTotalPrice = (menuItem.price + addOnsTotal) * quantity;
    
    // Check if item already exists in cart
    const existingItemIndex = cart.items.findIndex(
      item => item.menuItem.toString() === menuItemId
    );
    
    if (existingItemIndex > -1) {
      // Update existing item
      cart.items[existingItemIndex].quantity += quantity;
      cart.items[existingItemIndex].totalPrice = 
        (cart.items[existingItemIndex].price + addOnsTotal) * cart.items[existingItemIndex].quantity;
    } else {
      // Add new item
      cart.items.push({
        menuItem: menuItemId,
        name: menuItem.name,
        price: menuItem.price,
        quantity: quantity,
        addOns: addOns,
        totalPrice: itemTotalPrice
      });
    }
    
    await cart.save();
    await cart.populate('items.menuItem');
    
    res.json({
      success: true,
      message: 'Item added to cart',
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update cart item quantity
// @route   PUT /api/cart/update/:itemId
// @access  Private
const updateCartItem = async (req, res) => {
  try {
    const { quantity } = req.body;
    const { itemId } = req.params;
    
    if (quantity < 1) {
      return res.status(400).json({ message: 'Quantity must be at least 1' });
    }
    
    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }
    
    const itemIndex = cart.items.findIndex(item => item._id.toString() === itemId);
    if (itemIndex === -1) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }
    
    cart.items[itemIndex].quantity = quantity;
    cart.items[itemIndex].totalPrice = cart.items[itemIndex].price * quantity;
    
    await cart.save();
    await cart.populate('items.menuItem');
    
    res.json({
      success: true,
      message: 'Cart updated',
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Remove item from cart
// @route   DELETE /api/cart/remove/:itemId
// @access  Private
const removeFromCart = async (req, res) => {
  try {
    const { itemId } = req.params;
    
    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }
    
    cart.items = cart.items.filter(item => item._id.toString() !== itemId);
    
    // If cart is empty, remove restaurant reference
    if (cart.items.length === 0) {
      cart.restaurant = null;
      cart.couponCode = null;
      cart.couponDiscount = 0;
    }
    
    await cart.save();
    
    res.json({
      success: true,
      message: 'Item removed from cart',
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Clear entire cart
// @route   DELETE /api/cart/clear
// @access  Private
const clearCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user.id });
    if (cart) {
      cart.items = [];
      cart.restaurant = null;
      cart.couponCode = null;
      cart.couponDiscount = 0;
      await cart.save();
    }
    
    res.json({
      success: true,
      message: 'Cart cleared successfully'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Apply coupon to cart
// @route   POST /api/cart/apply-coupon
// @access  Private
const applyCoupon = async (req, res) => {
  try {
    const { couponCode } = req.body;
    
    // Find coupon (you'll implement coupon model)
    // For now, let's create a simple coupon validation
    
    const validCoupons = {
      'SAVE10': { type: 'percentage', value: 10, minOrder: 500 },
      'SAVE50': { type: 'fixed', value: 50, minOrder: 300 },
      'WELCOME': { type: 'percentage', value: 20, minOrder: 200 }
    };
    
    const coupon = validCoupons[couponCode.toUpperCase()];
    
    if (!coupon) {
      return res.status(400).json({ message: 'Invalid coupon code' });
    }
    
    const cart = await Cart.findOne({ user: req.user.id });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart is empty' });
    }
    
    if (cart.subtotal < coupon.minOrder) {
      return res.status(400).json({ 
        message: `Minimum order amount of ₹${coupon.minOrder} required for this coupon` 
      });
    }
    
    let discount = 0;
    if (coupon.type === 'percentage') {
      discount = (cart.subtotal * coupon.value) / 100;
    } else {
      discount = coupon.value;
    }
    
    cart.couponCode = couponCode.toUpperCase();
    cart.couponDiscount = discount;
    
    await cart.save();
    
    res.json({
      success: true,
      message: `Coupon applied! You saved ₹${discount}`,
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Remove coupon from cart
// @route   DELETE /api/cart/remove-coupon
// @access  Private
const removeCoupon = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user.id });
    if (cart) {
      cart.couponCode = null;
      cart.couponDiscount = 0;
      await cart.save();
    }
    
    res.json({
      success: true,
      message: 'Coupon removed',
      cart
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
  applyCoupon,
  removeCoupon
};