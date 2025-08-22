import axios from 'axios';
import { getAuthHeader } from '../auth';

const API_URL = process.env.REACT_APP_API_URL || '/api';

export interface PatientVital {
  _id: string;
  patientId: string;
  heartRate: number;
  oxygenSaturation: number;
  temperature: number;
  bloodPressure: {
    systolic: number;
    diastolic: number;
  };
  timestamp: string;
}

export interface Alert {
  _id: string;
  type: 'vital' | 'patient_request' | 'emotional' | 'medical';
  message: string;
  severity: 'low' | 'medium' | 'high';
  timestamp: string;
  resolved: boolean;
  patientId: string;
  patientName?: string;
  roomNumber?: string;
}

export interface PatientInfo {
  _id: string;
  name: string;
  roomNumber: string;
  status: 'stable' | 'warning' | 'critical';
  lastVitals?: {
    heartRate: number;
    oxygenSaturation: number;
    temperature: number;
    bloodPressure: string;
    timestamp: string;
  };
  lastAlert?: {
    message: string;
    severity: 'low' | 'medium' | 'high';
    timestamp: string;
  };
}

export const getPatientVitals = async (patientId: string): Promise<PatientVital[]> => {
  try {
    const response = await axios.get(`${API_URL}/patients/${patientId}/vitals`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching patient vitals:', error);
    throw error;
  }
};

export const getAlerts = async (resolved = false): Promise<Alert[]> => {
  try {
    const response = await axios.get(`${API_URL}/alerts`, {
      params: { resolved },
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching alerts:', error);
    throw error;
  }
};

export const resolveAlert = async (alertId: string): Promise<void> => {
  try {
    await axios.patch(
      `${API_URL}/alerts/${alertId}/resolve`,
      {},
      { headers: await getAuthHeader() }
    );
  } catch (error) {
    console.error('Error resolving alert:', error);
    throw error;
  }
};

export const getAssignedPatients = async (): Promise<PatientInfo[]> => {
  try {
    const response = await axios.get(`${API_URL}/nurse/patients`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching assigned patients:', error);
    throw error;
  }
};

export const getPatientDetails = async (patientId: string): Promise<PatientInfo> => {
  try {
    const response = await axios.get(`${API_URL}/patients/${patientId}/details`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching patient details:', error);
    throw error;
  }
};
