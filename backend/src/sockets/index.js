const Order = require('../modules/orders/order.model');
const Notification = require('../modules/notifications/notification.model');

class SocketManager {
  constructor(io) {
    this.io = io;
    this.userSockets = new Map(); // userId -> socketId
    this.restaurantSockets = new Map(); // restaurantId -> socketId
    this.orderRooms = new Map(); // orderId -> room name
  }

  // Initialize socket connections
  initialize() {
    this.io.on('connection', (socket) => {
      console.log('🔌 New client connected:', socket.id);

      // Handle user authentication
      socket.on('authenticate', (data) => {
        const { userId, role, restaurantId } = data;
        socket.userId = userId;
        socket.role = role;
        
        // Store socket mapping
        this.userSockets.set(userId, socket.id);
        
        if (role === 'restaurant_admin' && restaurantId) {
          this.restaurantSockets.set(restaurantId, socket.id);
          socket.join(`restaurant_${restaurantId}`);
          console.log(`📌 Restaurant admin ${userId} joined room restaurant_${restaurantId}`);
        }
        
        socket.join(`user_${userId}`);
        console.log(`✅ User ${userId} authenticated (${role})`);
      });

      // Join order room for tracking
      socket.on('join-order', (orderId) => {
        socket.join(`order_${orderId}`);
        this.orderRooms.set(orderId, `order_${orderId}`);
        console.log(`📦 Client joined order room: order_${orderId}`);
      });

      // Leave order room
      socket.on('leave-order', (orderId) => {
        socket.leave(`order_${orderId}`);
        this.orderRooms.delete(orderId);
        console.log(`🚪 Client left order room: order_${orderId}`);
      });

      // Handle disconnect
      socket.on('disconnect', () => {
        console.log('🔌 Client disconnected:', socket.id);
        
        // Remove from maps
        if (socket.userId) {
          this.userSockets.delete(socket.userId);
        }
        
        // Clean up restaurant mapping
        for (const [restId, sockId] of this.restaurantSockets.entries()) {
          if (sockId === socket.id) {
            this.restaurantSockets.delete(restId);
            break;
          }
        }
      });
    });
  }

  // Send notification to specific user
  sendToUser(userId, event, data) {
    const socketId = this.userSockets.get(userId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
      return true;
    }
    return false;
  }

  // Send notification to restaurant admin
  sendToRestaurant(restaurantId, event, data) {
    const socketId = this.restaurantSockets.get(restaurantId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
      return true;
    }
    // Broadcast to restaurant room
    this.io.to(`restaurant_${restaurantId}`).emit(event, data);
    return true;
  }

  // Send order update
  sendOrderUpdate(orderId, orderData) {
    this.io.to(`order_${orderId}`).emit('order-update', orderData);
    
    // Also send to user and restaurant
    if (orderData.user) {
      this.sendToUser(orderData.user, 'order-update', orderData);
    }
    if (orderData.restaurant) {
      this.sendToRestaurant(orderData.restaurant, 'order-update', orderData);
    }
  }

  // Send reservation update
  sendReservationUpdate(reservationId, reservationData) {
    this.io.to(`reservation_${reservationId}`).emit('reservation-update', reservationData);
    
    if (reservationData.user) {
      this.sendToUser(reservationData.user, 'reservation-update', reservationData);
    }
    if (reservationData.restaurant) {
      this.sendToRestaurant(reservationData.restaurant, 'reservation-update', reservationData);
    }
  }

  // Broadcast to all admins
  broadcastToAdmins(event, data) {
    this.io.emit(event, data);
  }

  // Send real-time analytics update
  sendAnalyticsUpdate(restaurantId, analytics) {
    this.sendToRestaurant(restaurantId, 'analytics-update', analytics);
  }
}

module.exports = SocketManager;