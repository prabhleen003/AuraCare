import { useAuth } from '../contexts/AuthContext';

export const getAuthHeader = (): Record<string, string> => {
  const { token } = useAuth();
  
  if (!token) {
    throw new Error('No authentication token found');
  }
  
  return {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};
