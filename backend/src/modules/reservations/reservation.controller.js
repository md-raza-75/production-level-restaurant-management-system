const Reservation = require('./reservation.model');
const Table = require('../tables/table.model');
const Restaurant = require('../restaurants/restaurant.model');

// @desc    Create reservation
// @route   POST /api/reservations
// @access  Private
const createReservation = async (req, res) => {
  try {
    const {
      restaurantId,
      tableId,
      date,
      time,
      guestCount,
      specialRequests
    } = req.body;

    // Check if restaurant exists
    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: 'Restaurant not found' });
    }

    // Check if table exists and is available
    let table;
    if (tableId) {
      table = await Table.findById(tableId);
      if (!table) {
        return res.status(404).json({ message: 'Table not found' });
      }
      if (!table.isAvailable) {
        return res.status(400).json({ message: 'Table is not available' });
      }
      if (table.capacity < guestCount) {
        return res.status(400).json({ message: 'Table capacity is less than guest count' });
      }
    } else {
      // Find an available table
      table = await Table.findOne({
        restaurant: restaurantId,
        capacity: { $gte: guestCount },
        isAvailable: true
      });
      
      if (!table) {
        return res.status(400).json({ message: 'No available table found for this guest count' });
      }
    }

    // Check if table is already booked for this date and time
    const bookingDate = new Date(date);
    const existingReservation = await Reservation.findOne({
      tableId: table._id,
      date: {
        $gte: new Date(bookingDate.setHours(0, 0, 0)),
        $lt: new Date(bookingDate.setHours(23, 59, 59))
      },
      time: time,
      status: { $in: ['pending', 'confirmed'] }
    });

    if (existingReservation) {
      return res.status(400).json({ message: 'Table is already booked for this time slot' });
    }

    // Create reservation
    const reservation = await Reservation.create({
      user: req.user.id,
      restaurant: restaurantId,
      tableId: table._id,
      tableNumber: table.tableNumber,
      date,
      time,
      guestCount,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      specialRequests
    });

    res.status(201).json({
      success: true,
      message: 'Reservation created successfully',
      reservation
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get my reservations
// @route   GET /api/reservations/my
// @access  Private
const getMyReservations = async (req, res) => {
  try {
    const reservations = await Reservation.find({ user: req.user.id })
      .populate('restaurant', 'name address logo')
      .sort('-createdAt');

    res.json({
      success: true,
      count: reservations.length,
      reservations
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get restaurant reservations (admin)
// @route   GET /api/reservations/restaurant/:restaurantId
// @access  Private (Restaurant Admin)
const getRestaurantReservations = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { status, date, page = 1, limit = 20 } = req.query;

    let query = { restaurant: restaurantId };
    if (status) query.status = status;
    if (date) {
      const startDate = new Date(date);
      const endDate = new Date(date);
      endDate.setDate(endDate.getDate() + 1);
      query.date = { $gte: startDate, $lt: endDate };
    }

    const reservations = await Reservation.find(query)
      .populate('user', 'name email phone')
      .sort('-date')
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Reservation.countDocuments(query);

    res.json({
      success: true,
      reservations,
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

// @desc    Update reservation status (admin)
// @route   PUT /api/reservations/:id/status
// @access  Private (Restaurant Admin)
const updateReservationStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'no-show'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const reservation = await Reservation.findById(req.params.id);
    if (!reservation) {
      return res.status(404).json({ message: 'Reservation not found' });
    }

    reservation.status = status;
    
    if (status === 'confirmed') {
      reservation.confirmedAt = Date.now();
    }
    if (status === 'cancelled') {
      reservation.cancelledAt = Date.now();
    }

    await reservation.save();

    res.json({
      success: true,
      message: `Reservation ${status}`,
      reservation
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Cancel reservation (customer)
// @route   PUT /api/reservations/:id/cancel
// @access  Private
const cancelReservation = async (req, res) => {
  try {
    const reservation = await Reservation.findById(req.params.id);

    if (!reservation) {
      return res.status(404).json({ message: 'Reservation not found' });
    }

    // Check if user owns this reservation
    if (reservation.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // Can only cancel if not completed or already cancelled
    if (reservation.status === 'completed') {
      return res.status(400).json({ message: 'Cannot cancel completed reservation' });
    }

    if (reservation.status === 'cancelled') {
      return res.status(400).json({ message: 'Reservation already cancelled' });
    }

    reservation.status = 'cancelled';
    reservation.cancelledAt = Date.now();
    await reservation.save();

    res.json({
      success: true,
      message: 'Reservation cancelled successfully',
      reservation
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get available time slots
// @route   GET /api/reservations/timeslots/:restaurantId
// @access  Public
const getAvailableTimeSlots = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { date, guestCount } = req.query;

    if (!date) {
      return res.status(400).json({ message: 'Date is required' });
    }

    // Define time slots (1-hour intervals)
    const allTimeSlots = [
      '12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM',
      '06:00 PM', '07:00 PM', '08:00 PM', '09:00 PM', '10:00 PM'
    ];

    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    // Get existing reservations for this date
    const existingReservations = await Reservation.find({
      restaurant: restaurantId,
      date: { $gte: startDate, $lt: endDate },
      status: { $in: ['pending', 'confirmed'] }
    });

    const bookedSlots = existingReservations.map(r => r.time);

    // Find available tables
    let availableTables = await Table.find({
      restaurant: restaurantId,
      isAvailable: true
    });

    if (guestCount) {
      availableTables = availableTables.filter(t => t.capacity >= parseInt(guestCount));
    }

    // Determine available time slots based on table availability
    const availableSlots = allTimeSlots.filter(slot => {
      // If there are available tables and slot is not fully booked
      const slotBookings = existingReservations.filter(r => r.time === slot);
      return availableTables.length > slotBookings.length;
    });

    res.json({
      success: true,
      date,
      guestCount: guestCount || 'any',
      availableSlots,
      allTimeSlots
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createReservation,
  getMyReservations,
  getRestaurantReservations,
  updateReservationStatus,
  cancelReservation,
  getAvailableTimeSlots
};