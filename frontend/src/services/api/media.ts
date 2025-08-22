import axios, { AxiosProgressEvent } from 'axios';
import { getAuthHeader } from '@/services/auth';

const API_URL = process.env.REACT_APP_API_URL || '/api';

export interface MediaItem {
  _id: string;
  type: 'photo' | 'voice' | 'video';
  title: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  uploadedAt: string;
  uploadedBy: {
    id: string;
    name: string;
  };
  patientId: string;
}

export const getPatientMedia = async (patientId: string): Promise<MediaItem[]> => {
  try {
    const response = await axios.get(`${API_URL}/patients/${patientId}/media`, {
      headers: await getAuthHeader(),
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching patient media:', error);
    throw error;
  }
};

export const uploadMedia = async (
  patientId: string,
  file: File,
  type: 'photo' | 'voice' | 'video',
  title: string,
  onProgress?: (progress: number) => void
): Promise<MediaItem> => {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    formData.append('title', title);

    const response = await axios.post(
      `${API_URL}/patients/${patientId}/media`,
      formData,
      {
        headers: {
          ...(await getAuthHeader()),
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: onProgress ? (progressEvent: AxiosProgressEvent) => {
          if (progressEvent.total) {
            const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(percentCompleted);
          }
        } : undefined,
      }
    );

    return response.data;
  } catch (error) {
    console.error('Error uploading media:', error);
    throw error;
  }
};

export const deleteMedia = async (mediaId: string): Promise<void> => {
  try {
    await axios.delete(`${API_URL}/media/${mediaId}`, {
      headers: await getAuthHeader(),
    });
  } catch (error) {
    console.error('Error deleting media:', error);
    throw error;
  }
};
