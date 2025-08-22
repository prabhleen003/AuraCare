import { io, Socket } from 'socket.io-client';

// Define types for our socket events
type VitalsData = {
  patientId: string;
  vitals: {
    heartRate: number;
    bloodPressure: string;
    temperature: number;
    oxygenSaturation: number;
    timestamp: string;
  };
};

type RoomJoinData = {
  room: string;
  userId: string;
};

type AlertData = {
  _id: string;
  type: 'vital' | 'patient_request' | 'emotional' | 'medical';
  message: string;
  severity: 'low' | 'medium' | 'high';
  timestamp: string;
  resolved: boolean;
  patientId: string;
  patientName?: string;
  roomNumber?: string;
};

type SocketEvents = {
  vitals: (data: VitalsData) => void;
  join_room: (data: RoomJoinData) => void;
  heartbeat: () => void;
  error: (error: Error) => void;
  alert: (data: AlertData) => void;
};

type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';
type ConnectionStateHandler = (state: ConnectionState) => void;

enum SocketConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  ERROR = 'error',
  RECONNECTING = 'reconnecting',
}

class SocketService {
  private static instance: SocketService;
  private socket: Socket<SocketEvents> | null = null;
  private lastToken: string | null = null;
  private connectionPromise: Promise<void> | null = null;
  private reconnectAttempts = 0;
  private connectionState: ConnectionState = 'disconnected';
  private connectionStateHandlers: Set<ConnectionStateHandler> = new Set();
  private lastHeartbeat = 0;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private readonly HEARTBEAT_TIMEOUT = 30000; // 30 seconds
  private readonly RECONNECT_DELAY_BASE = 1000;
  private readonly RECONNECT_DELAY_MAX = 30000;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private isExplicitDisconnect = false;

  private constructor() {}

  public static getInstance(): SocketService {
    if (!SocketService.instance) {
      SocketService.instance = new SocketService();
    }
    return SocketService.instance;
  }

  private setConnectionState(state: ConnectionState) {
    if (this.connectionState !== state) {
      this.connectionState = state;
      this.connectionStateHandlers.forEach(h => h(this.connectionState));

      if (state === 'connected') {
        this.reconnectAttempts = 0;
        this.startHeartbeat();
      }
    }
  }

  public onConnectionStateChange(handler: ConnectionStateHandler): () => void {
    this.connectionStateHandlers.add(handler);
    handler(this.connectionState); // immediately notify
    return () => this.connectionStateHandlers.delete(handler);
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      if (now - this.lastHeartbeat > this.HEARTBEAT_TIMEOUT * 2) {
        console.warn('No heartbeat received, forcing reconnect');
        this.handleDisconnect();
      }
    }, this.HEARTBEAT_TIMEOUT);

    this.socket?.on('heartbeat', () => {
      this.lastHeartbeat = Date.now();
    });
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private calculateReconnectDelay(): number {
    const delay = Math.min(
      this.RECONNECT_DELAY_BASE * Math.pow(2, this.reconnectAttempts),
      this.RECONNECT_DELAY_MAX
    );
    const jitter = delay * 0.3 * Math.random();
    return delay + jitter;
  }

  private async initializeSocket(): Promise<void> {
    this.setConnectionState('connecting');
    const token = this.lastToken || localStorage.getItem('token');
    if (!token) {
      this.setConnectionState('error');
      throw new Error('No authentication token found');
    }

    const SOCKET_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

    // close old socket if exists
    if (this.socket) {
      this.socket.off();
      this.socket.disconnect();
      this.socket = null;
    }

    return new Promise<void>((resolve, reject) => {
      this.socket = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket'],
        timeout: 20000,
        reconnection: false, // manual reconnection
      });

      this.socket.on('connect', () => {
        console.log('Socket connected');
        this.lastHeartbeat = Date.now();
        this.setConnectionState('connected');
        resolve();
      });

      this.socket.on('disconnect', reason => {
        console.log('Socket disconnected:', reason);
        this.setConnectionState('disconnected');
        this.handleDisconnect();
      });

      this.socket.on('connect_error', err => {
        console.error('Socket error:', err);
        this.setConnectionState('error');
        this.handleDisconnect();
        reject(err);
      });
    });
  }

  public async connect(token: string): Promise<void> {
    if (!token) throw new Error('Invalid token');
    if (this.socket?.connected) {
      console.log('Socket already connected');
      return;
    }
    this.lastToken = token;
    this.isExplicitDisconnect = false;

    if (!this.connectionPromise) {
      this.connectionPromise = this.initializeSocket();
    }

    try {
      await this.connectionPromise;
    } finally {
      this.connectionPromise = null;
    }
  }

  private handleDisconnect() {
    if (this.isExplicitDisconnect) return;

    this.reconnectAttempts++;
    if (this.reconnectAttempts > 5) {
      console.error('Max reconnection attempts reached');
      this.setConnectionState('error');
      return;
    }

    const delay = this.calculateReconnectDelay();
    console.log(`Reconnecting in ${Math.round(delay)}ms...`);

    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      if (this.lastToken) {
        this.connect(this.lastToken).catch(err => {
          console.error('Reconnect failed:', err);
        });
      }
    }, delay);
  }

  public disconnect(): void {
    this.isExplicitDisconnect = true;
    this.stopHeartbeat();
    this.setConnectionState('disconnected');

    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.socket) {
      this.socket.off();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private ensureConnected(): void {
    if (!this.socket?.connected) {
      throw new Error('Socket not connected. Call connect() first.');
    }
  }

  public subscribeToVitals(
    patientId: string,
    callback: (vitals: VitalsData['vitals']) => void
  ): () => void {
    this.ensureConnected();

    if (!this.socket) {
      return () => {};
    }

    // Join the patient's room
    this.socket.emit('join_room', { room: `patient_${patientId}`, userId: patientId });

    // Set up the vitals listener
    const vitalsHandler = (data: VitalsData) => {
      if (data.patientId === patientId) {
        callback(data.vitals);
      }
    };
    
    this.socket.on('vitals', vitalsHandler);

    // Return cleanup function
    return () => {
      this.socket?.off('vitals', vitalsHandler);
    };
  }

  public subscribeToAlerts(patientId: string, callback: (alert: AlertData) => void): () => void {
    this.ensureConnected();

    if (!this.socket) {
      return () => {};
    }

    // Join the alerts room
    this.socket.emit('join_room', { room: `alerts_${patientId}`, userId: `nurse_${patientId}` });

    // Set up the alert listener
    const alertHandler = (alert: AlertData) => {
      if (alert.patientId === patientId) {
        callback(alert);
        // Also dispatch a custom event for components that might be listening
        window.dispatchEvent(new CustomEvent('newAlert', { detail: alert }));
      }
    };
    
    this.socket.on('alert', alertHandler);

    // Return cleanup function
    return () => {
      this.socket?.off('alert', alertHandler);
    };
  }
}

export const socketService = SocketService.getInstance();
export default socketService;
