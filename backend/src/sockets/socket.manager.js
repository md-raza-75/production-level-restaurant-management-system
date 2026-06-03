class SocketManager {
  constructor(io) {
    this.io = io;
    this.userSockets = new Map();
    this.restaurantSockets = new Map();
  }

  initialize() {
    this.io.on('connection', (socket) => {
      console.log('🔌 New client connected:', socket.id);

      socket.on('authenticate', (data) => {
        const { userId, role, restaurantId } = data;
        socket.userId = userId;
        socket.role = role;
        
        this.userSockets.set(userId, socket.id);
        
        if (role === 'restaurant_admin' && restaurantId) {
          this.restaurantSockets.set(restaurantId, socket.id);
          socket.join(`restaurant_${restaurantId}`);
        }
        
        socket.join(`user_${userId}`);
        console.log(`✅ User ${userId} authenticated (${role})`);
      });

      socket.on('join-order', (orderId) => {
        socket.join(`order_${orderId}`);
        console.log(`📦 Client joined order room: order_${orderId}`);
      });

      socket.on('disconnect', () => {
        console.log('🔌 Client disconnected:', socket.id);
        if (socket.userId) {
          this.userSockets.delete(socket.userId);
        }
      });
    });
  }

  sendToUser(userId, event, data) {
    const socketId = this.userSockets.get(userId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
      return true;
    }
    return false;
  }

  sendToRestaurant(restaurantId, event, data) {
    this.io.to(`restaurant_${restaurantId}`).emit(event, data);
    return true;
  }

  sendOrderUpdate(orderId, orderData) {
    this.io.to(`order_${orderId}`).emit('order-update', orderData);
    if (orderData.userId) {
      this.sendToUser(orderData.userId, 'order-update', orderData);
    }
    if (orderData.restaurantId) {
      this.sendToRestaurant(orderData.restaurantId, 'order-update', orderData);
    }
  }
}

module.exports = SocketManager;