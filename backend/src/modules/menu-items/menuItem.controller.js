const MenuItem = require('./menuItem.model');

// Get all menu items for a restaurant
const getMenuItems = async (req, res) => {
  try {
    const { restaurantId, categoryId } = req.query;
    let query = {};
    
    if (restaurantId) query.restaurant = restaurantId;
    if (categoryId) query.category = categoryId;
    
    const items = await MenuItem.find(query)
      .populate('category', 'name')
      .sort('-isPopular');
    
    res.json({ success: true, count: items.length, items });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get single menu item
const getMenuItemById = async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.id)
      .populate('category', 'name');
    
    if (!item) {
      return res.status(404).json({ message: 'Menu item not found' });
    }
    
    res.json({ success: true, item });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Create menu item
const createMenuItem = async (req, res) => {
  try {
    const item = await MenuItem.create(req.body);
    res.status(201).json({ success: true, item });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update menu item
const updateMenuItem = async (req, res) => {
  try {
    const item = await MenuItem.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!item) {
      return res.status(404).json({ message: 'Menu item not found' });
    }
    
    res.json({ success: true, item });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Delete menu item
const deleteMenuItem = async (req, res) => {
  try {
    const item = await MenuItem.findByIdAndDelete(req.params.id);
    
    if (!item) {
      return res.status(404).json({ message: 'Menu item not found' });
    }
    
    res.json({ success: true, message: 'Menu item deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Toggle availability
const toggleAvailability = async (req, res) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    
    if (!item) {
      return res.status(404).json({ message: 'Menu item not found' });
    }
    
    item.isAvailable = !item.isAvailable;
    await item.save();
    
    res.json({ 
      success: true, 
      message: `Item is now ${item.isAvailable ? 'available' : 'unavailable'}`,
      isAvailable: item.isAvailable 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getMenuItems,
  getMenuItemById,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability
};