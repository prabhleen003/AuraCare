import axios from 'axios';
import { getAuthHeader } from '../auth';

const API_URL = process.env.REACT_APP_API_URL || '/api';

interface Report {
  _id: string;
  title: string;
  description: string;
  category: string;
  reportDate: string;
  uploadedBy: {
    id: string;
    model: string;
    name: string;
  };
  storage: {
    originalName: string;
    mime: string;
  };
}

export const getPatientReports = async (patientId: string): Promise<Report[]> => {
  try {
    const response = await axios.get(`${API_URL}/patients/${patientId}/reports`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching patient reports:', error);
    throw error;
  }
};

export const downloadReport = async (reportId: string, filename: string) => {
  try {
    const response = await axios.get(`${API_URL}/reports/${reportId}/stream`, {
      headers: await getAuthHeader(),
      responseType: 'blob',
    });

    // Create a download link and trigger download
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error('Error downloading report:', error);
    throw error;
  }
};

export const uploadReport = async (
  patientId: string, 
  file: File, 
  data: {
    title: string;
    description?: string;
    category?: string;
    tags?: string[];
  }
) => {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', data.title);
    if (data.description) formData.append('description', data.description);
    if (data.category) formData.append('category', data.category);
    if (data.tags) data.tags.forEach(tag => formData.append('tags[]', tag));

    const response = await axios.post(
      `${API_URL}/patients/${patientId}/reports`,
      formData,
      {
        headers: {
          ...(await getAuthHeader()),
          'Content-Type': 'multipart/form-data',
        },
      }
    );

    return response.data;
  } catch (error) {
    console.error('Error uploading report:', error);
    throw error;
  }
};
