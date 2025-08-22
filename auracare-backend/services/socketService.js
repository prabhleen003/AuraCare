const { EVENTS, ROOMS, getStandardEventName, getTargetRooms } = require('../constants/socketEvents');
const logger = require('../utils/logger');
const VitalsService = require('./vitalsService');
const { SOCKET_EVENTS } = require('../constants/socketEvents');
const Report = require('../models/Report');

// Track connected clients and their state
const connectedClients = new Map(); // socketId -> { userId, userRole, patientId, lastHeartbeat, rooms }
const HEARTBEAT_INTERVAL = 30000; // 30 seconds
const MAX_MISSED_HEARTBEATS = 3;

class SocketService {
  constructor(io) {
    this.io = io;
    this.heartbeatInterval = null;
    this.cleanupInterval = null;
    this.initialize();
  }

  initialize() {
    if (!this.io) {
      logger.warn('SocketService: io instance not provided');
      return;
    }

    // Start connection monitoring
    this.startHeartbeat();
    this.startConnectionCleanup();
    
    // Start vitals updates
    VitalsService.startVitalsUpdates(this.io);

    // Set up connection handling
    this.io.on(EVENTS.CONNECTION, (socket) => {
      logger.info(`Socket connected: ${socket.id} (${socket.userRole} ${socket.userId})`);
      
      // Join appropriate rooms
      this.handleConnection(socket);
      
      // Set up disconnection handler
      socket.on(EVENTS.DISCONNECT, () => {
        logger.info(`Socket disconnected: ${socket.id}`);
        this.handleDisconnection(socket);
      });
      
      // Set up error handler
      socket.on(EVENTS.ERROR, (error) => {
        logger.error(`Socket error (${socket.id}):`, error);
      });
    });
  }

  handleConnection(socket) {
    console.log(`New connection: socket=${socket.id}, userRole=${socket.userRole}, userId=${socket.userId}, patientId=${socket.patientId}`);
    
    // Store client info
    connectedClients.set(socket.id, {
      userId: socket.userId,
      userRole: socket.userRole,
      patientId: socket.patientId,
      lastHeartbeat: Date.now(),
      rooms: new Set(),
      meta: {
        connectedAt: new Date(),
        userAgent: socket.handshake.headers['user-agent']
      }
    });
    
    // Join staff room for staff/doctors
    if (['staff', 'doctor', 'nurse'].includes(socket.userRole)) {
      socket.join(ROOMS.staff);
      this._addRoomToClient(socket.id, ROOMS.staff);
      
      // If nurse is assigned to a specific patient, join that patient's room
      if (socket.patientId) {
        const patientRoom = `patient_${socket.patientId}`;
        socket.join(patientRoom);
        this._addRoomToClient(socket.id, patientRoom);
      }
    }
    
    // Join patient room for patients and family members
    if (socket.userRole === 'patient' || socket.userRole === 'family' || socket.patientId) {
      const patientId = socket.patientId || socket.userId;
      const patientRoom = `patient_${patientId}`;
      socket.join(patientRoom);
      this._addRoomToClient(socket.id, patientRoom);
      
      // Send current vitals when a client connects
      const vitals = VitalsService.getVitals(patientId);
      socket.emit(EVENTS.VITALS_UPDATE, {
        patientId,
        vitals,
        timestamp: new Date().toISOString()
      });
    }
    
    // Set up heartbeat handler
    socket.on('heartbeat', () => {
      const client = connectedClients.get(socket.id);
      if (client) {
        client.lastHeartbeat = Date.now();
      }
    });
    
    // Log the updated connection state
    this._logConnectionState();
  }

  handleDisconnection(socket) {
    console.log(`Client disconnected: ${socket.id}`);
    const client = connectedClients.get(socket.id);
    if (client) {
      // Clean up any custom resources here
      connectedClients.delete(socket.id);
      this._logConnectionState();
    }
  }
  
  // Helper to add room to client's room set
  _addRoomToClient(socketId, room) {
    const client = connectedClients.get(socketId);
    if (client) {
      client.rooms.add(room);
    }
  }
  
  // Log current connection state
  _logConnectionState() {
    const stats = {
      totalConnections: connectedClients.size,
      byRole: {},
      byPatient: {}
    };
    
    connectedClients.forEach(client => {
      // Count by role
      stats.byRole[client.userRole] = (stats.byRole[client.userRole] || 0) + 1;
      
      // Count by patient
      if (client.patientId) {
        stats.byPatient[client.patientId] = (stats.byPatient[client.patientId] || 0) + 1;
      }
    });
    
    console.log('Connection State:', JSON.stringify(stats, null, 2));
  }
  
  // Start connection cleanup interval
  startConnectionCleanup() {
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      let disconnected = 0;
      
      connectedClients.forEach((client, socketId) => {
        const timeSinceHeartbeat = now - client.lastHeartbeat;
        if (timeSinceHeartbeat > HEARTBEAT_INTERVAL * (MAX_MISSED_HEARTBEATS + 1)) {
          console.log(`Disconnecting stale client ${socketId}, last heartbeat: ${timeSinceHeartbeat}ms ago`);
          const socket = this.io.sockets.sockets.get(socketId);
          if (socket) {
            socket.disconnect(true);
            connectedClients.delete(socketId);
            disconnected++;
          }
        }
      });
      
      if (disconnected > 0) {
        console.log(`Cleaned up ${disconnected} stale connections`);
        this._logConnectionState();
      }
    }, HEARTBEAT_INTERVAL);
  }

  startHeartbeat() {
    // Clear any existing interval
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    // Set up new interval
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      const activeClients = Array.from(connectedClients.keys());
      
      // Send heartbeat to all clients and check for stale connections
      activeClients.forEach(socketId => {
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket && socket.connected) {
          socket.emit('heartbeat');
        }
      });
      
      // Log connection stats periodically
      if (now % (HEARTBEAT_INTERVAL * 2) < 1000) { // Every 2nd heartbeat
        this._logConnectionState();
      }
    }, HEARTBEAT_INTERVAL);
  }

  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Emit an event to specific rooms with standardized event handling
   * @param {string} event - The event name (will be standardized)
   * @param {Object} data - The data to send
   * @param {Object} options - Additional options
   * @param {string} [options.patientId] - The patient ID for patient-specific events
   * @param {boolean} [options.includeStaff=true] - Whether to include the staff room
   * @param {string[]} [options.additionalRooms=[]] - Additional rooms to emit to
   * @param {boolean} [options.legacy=true] - Whether to emit legacy events for backward compatibility
   */
  emit(event, data, options = {}) {
    const {
      patientId,
      includeStaff = true,
      additionalRooms = [],
      legacy = true
    } = options;

    const standardEvent = getStandardEventName(event);
    const rooms = [
      ...(includeStaff ? [ROOMS.staff] : []),
      ...(patientId ? [ROOMS.patient(patientId)] : []),
      ...additionalRooms
    ];

    // Emit to all specified rooms
    rooms.forEach(room => {
      if (this.io.sockets.adapter.rooms.has(room)) {
        this.io.to(room).emit(standardEvent, data);
        
        // Emit legacy event if needed
        if (legacy && event !== standardEvent) {
          this.io.to(room).emit(event, data);
        }
      }
    });

    // Log the emission
    logger.debug(`Emitted event: ${standardEvent} to rooms: ${rooms.join(', ')}`);
  }

  /**
   * Get all connected clients in a room
   * @param {string} room - The room name
   * @returns {string[]} Array of socket IDs
   */
  getClientsInRoom(room) {
    const roomSockets = this.io.sockets.adapter.rooms.get(room);
    return roomSockets ? Array.from(roomSockets) : [];
  }
}

// Singleton instance
let instance = null;

module.exports = {
  init(io) {
    if (!instance && io) {
      instance = new SocketService(io);
    }
    return instance;
  },
  
  getInstance() {
    if (!instance) {
      throw new Error('SocketService not initialized');
    }
    return instance;
  },
  
  // Re-export constants for convenience
  EVENTS: EVENTS,
  ROOMS: ROOMS
};
