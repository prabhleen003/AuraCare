import { useEffect, useState, useRef } from 'react';
import socketService from '../services/socket';

// Simple in-memory cache for debugging
const vitalsCache = new Map<string, any>();

export interface Vitals {
  heartRate: number;
  bloodPressure: {
    systolic: number;
    diastolic: number;
  };
  temperature: number;
  oxygenLevel: number;
  respiratoryRate: number;
  lastUpdated: string;
}

export const useVitals = (patientId: string) => {
  const [vitals, setVitals] = useState<Vitals | null>(() => vitalsCache.get(patientId) || null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const lastUpdateRef = useRef<number>(0);
  const updateCountRef = useRef(0);

  useEffect(() => {
    if (!patientId) return;

    // Handle vitals updates
    const unsubscribe = socketService.subscribeToVitals(patientId, (newVitals) => {
      const now = Date.now();
      const timeSinceLastUpdate = now - lastUpdateRef.current;
      lastUpdateRef.current = now;
      updateCountRef.current++;
      
      // Cache the latest vitals
      vitalsCache.set(patientId, newVitals);
      
      // Log for debugging consistency
      console.log(`[Vitals ${patientId}] Update #${updateCountRef.current} (${timeSinceLastUpdate}ms since last)`);
      console.log(`[Vitals ${patientId}] New values:`, {
        heartRate: newVitals.heartRate,
        timestamp: new Date(newVitals.lastUpdated).toISOString()
      });
      
      setVitals(newVitals);
      setError(null);
    });

    // Handle connection state changes
    const handleConnectionChange = (state: any) => {
      setIsConnected(state === 'connected');
      if (state === 'error') {
        setError(new Error('Failed to connect to vitals service'));
      }
    };

    const cleanupConnectionListener = socketService.onConnectionStateChange(handleConnectionChange);
    setIsConnected(socketService.getConnectionState() === 'connected');

    return () => {
      unsubscribe();
      cleanupConnectionListener();
    };
  }, [patientId]);

  return { vitals, isConnected, error };
};

export default useVitals;
