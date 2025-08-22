import { useEffect, useState, useCallback } from 'react';
import { useSocket } from '../contexts/SocketContext';
import { useAuth } from '../contexts/AuthContext';
import { EVENTS } from '../constants/socketEvents';

interface ReportNotification {
  type: string;
  report: {
    id: string;
    title: string;
    category: string;
    reportDate: string | Date;
    uploadedBy: {
      name: string;
      role: string;
    };
    patientName?: string;
  };
  timestamp: Date;
}

export const useReportNotifications = () => {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<ReportNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Handle new report notifications
  const handleNewReport = useCallback((notification: ReportNotification) => {
    console.log('New report notification:', notification);
    
    setNotifications(prev => [notification, ...prev]);
    setUnreadCount(prev => prev + 1);
    
    // Show a toast notification
    const { report } = notification;
    const message = `New ${report.category} report available: ${report.title}`;
    // You can replace this with your preferred toast notification system
    console.log(`[Notification] ${message}`);
  }, []);

  // Mark notifications as read
  const markAsRead = useCallback((notificationId?: string) => {
    if (notificationId) {
      // Mark specific notification as read
      setNotifications(prev => 
        prev.map(n => 
          n.report.id === notificationId ? { ...n, read: true } : n
        )
      );
    } else {
      // Mark all notifications as read
      setNotifications(prev => 
        prev.map(n => ({ ...n, read: true }))
      );
      setUnreadCount(0);
    }
  }, []);

  // Set up socket listeners
  useEffect(() => {
    if (!socket) return;

    socket.on(EVENTS.NOTIFICATION, handleNewReport);

    return () => {
      socket.off(EVENTS.NOTIFICATION, handleNewReport);
    };
  }, [socket, handleNewReport]);

  // Filter notifications for the current user
  const userNotifications = notifications.filter(notification => {
    // Show all notifications for now, but you can add filtering logic here
    // For example, only show notifications for the current patient
    return true;
  });

  return {
    notifications: userNotifications,
    unreadCount,
    markAsRead,
  };
};

export default useReportNotifications;
