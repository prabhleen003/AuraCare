import axios from 'axios';
import { getAuthHeader } from '../auth';

const API_URL = process.env.REACT_APP_API_URL || '/api';

export interface MedicalUpdate {
  _id: string;
  type: 'medication' | 'progress' | 'report';
  title: string;
  description: string;
  timestamp: string;
  author: string;
  patientId: string;
}

export const getPatientUpdates = async (patientId: string): Promise<MedicalUpdate[]> => {
  try {
    const response = await axios.get(`${API_URL}/patients/${patientId}/updates`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching patient updates:', error);
    throw error;
  }
};
