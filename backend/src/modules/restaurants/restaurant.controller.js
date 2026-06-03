const Restaurant = require('./restaurant.model');
const MenuItem = require('../menu-items/menuItem.model');
const Category = require('../categories/category.model');

// @desc    Get all restaurants
// @route   GET /api/restaurants
// @access  Public
const getRestaurants = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, city, cuisine } = req.query;
    let query = { status: 'approved', isOpen: true };
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { cuisine: { $in: [new RegExp(search, 'i')] } }
      ];
    }
    
    if (city) query['address.city'] = { $regex: city, $options: 'i' };
    if (cuisine) query.cuisine = { $in: [cuisine] };
    
    const restaurants = await Restaurant.find(query)
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort('-rating');
    
    const total = await Restaurant.countDocuments(query);
    
    res.json({
      success: true,
      restaurants,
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

// @desc    Get single restaurant
// @route   GET /api/restaurants/:id
// @access  Public
const getRestaurantById = async (req, res) => {
  try {
    const restaurant = await Restaurant.findById(req.params.id)
      .populate('owner', 'name email');
    
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }
    
    res.json({ success: true, restaurant });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create restaurant
// @route   POST /api/restaurants
// @access  Private (Restaurant Admin)
const createRestaurant = async (req, res) => {
  try {
    req.body.owner = req.user.id;
    const restaurant = await Restaurant.create(req.body);
    res.status(201).json({ success: true, restaurant });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update restaurant
// @route   PUT /api/restaurants/:id
// @access  Private
const updateRestaurant = async (req, res) => {
  try {
    let restaurant = await Restaurant.findById(req.params.id);
    
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }
    
    if (restaurant.owner.toString() !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    restaurant = await Restaurant.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    res.json({ success: true, restaurant });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete restaurant
// @route   DELETE /api/restaurants/:id
// @access  Private/Admin
const deleteRestaurant = async (req, res) => {
  try {
    const restaurant = await Restaurant.findById(req.params.id);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }
    
    await restaurant.deleteOne();
    res.json({ success: true, message: 'Restaurant deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get restaurant menu with categories
// @route   GET /api/restaurants/:id/menu
// @access  Public
const getRestaurantMenu = async (req, res) => {
  try {
    const categories = await Category.find({ 
      restaurant: req.params.id,
      isActive: true 
    });
    
    const menuItems = await MenuItem.find({ 
      restaurant: req.params.id,
      isAvailable: true 
    });
    
    const menuWithCategories = categories.map(category => ({
      category: category.name,
      items: menuItems.filter(item => 
        item.category.toString() === category._id.toString()
      )
    }));
    
    res.json({
      success: true,
      menu: menuWithCategories
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getRestaurants,
  getRestaurantById,
  createRestaurant,
  updateRestaurant,
  deleteRestaurant,
  getRestaurantMenu
};