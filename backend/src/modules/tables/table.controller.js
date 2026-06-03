const Table = require('./table.model');

// @desc    Get all tables for a restaurant
// @route   GET /api/tables/restaurant/:restaurantId
// @access  Private (Restaurant Admin)
const getTables = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const tables = await Table.find({ restaurant: restaurantId }).sort('tableNumber');

    res.json({
      success: true,
      count: tables.length,
      tables
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create table
// @route   POST /api/tables
// @access  Private (Restaurant Admin)
const createTable = async (req, res) => {
  try {
    const table = await Table.create(req.body);
    res.status(201).json({
      success: true,
      table
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update table
// @route   PUT /api/tables/:id
// @access  Private (Restaurant Admin)
const updateTable = async (req, res) => {
  try {
    const table = await Table.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!table) {
      return res.status(404).json({ message: 'Table not found' });
    }

    res.json({
      success: true,
      table
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete table
// @route   DELETE /api/tables/:id
// @access  Private (Restaurant Admin)
const deleteTable = async (req, res) => {
  try {
    const table = await Table.findByIdAndDelete(req.params.id);
    
    if (!table) {
      return res.status(404).json({ message: 'Table not found' });
    }

    res.json({
      success: true,
      message: 'Table deleted successfully'
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Toggle table availability
// @route   PATCH /api/tables/:id/toggle
// @access  Private (Restaurant Admin)
const toggleAvailability = async (req, res) => {
  try {
    const table = await Table.findById(req.params.id);
    
    if (!table) {
      return res.status(404).json({ message: 'Table not found' });
    }

    table.isAvailable = !table.isAvailable;
    await table.save();

    res.json({
      success: true,
      message: `Table is now ${table.isAvailable ? 'available' : 'unavailable'}`,
      isAvailable: table.isAvailable
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getTables,
  createTable,
  updateTable,
  deleteTable,
  toggleAvailability
};