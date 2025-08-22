import React, { useState, useRef, useEffect } from 'react';
import { Bell, X, Check } from 'react-feather';
import { useReportNotifications } from '../../hooks/useReportNotifications';
import ReportNotification from './ReportNotification';

const NotificationsDropdown: React.FC = () => {
  const { notifications, unreadCount, markAsRead } = useReportNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleNotificationClick = (notificationId: string) => {
    // Mark as read when clicked
    markAsRead(notificationId);
    // TODO: Implement navigation to the report
  };

  const handleMarkAllAsRead = () => {
    markAsRead();
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="p-1 rounded-full text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 relative"
      >
        <Bell className="h-6 w-6" />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 block h-2 w-2 rounded-full bg-red-500 ring-2 ring-white">
            <span className="sr-only">{unreadCount} unread notifications</span>
          </span>
        )}
      </button>

      {isOpen && (
        <div className="origin-top-right absolute right-0 mt-2 w-80 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none z-50">
          <div className="p-2 border-b border-gray-200">
            <div className="flex justify-between items-center px-2 py-1">
              <h3 className="text-sm font-medium text-gray-900">Notifications</h3>
              <div className="flex space-x-2">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllAsRead}
                    className="text-xs text-blue-600 hover:text-blue-800 focus:outline-none"
                  >
                    Mark all as read
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-gray-400 hover:text-gray-500 focus:outline-none"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">
                No new notifications
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {notifications.map((notification) => (
                  <div key={notification.report.id} className="hover:bg-gray-50">
                    <ReportNotification
                      notification={notification}
                      onDismiss={(id) => {
                        // TODO: Implement dismiss functionality if needed
                        console.log('Dismiss notification:', id);
                      }}
                      onView={(id) => handleNotificationClick(id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
          {notifications.length > 0 && (
            <div className="p-2 border-t border-gray-200 text-center">
              <button
                onClick={() => {
                  // TODO: Navigate to notifications page
                  setIsOpen(false);
                }}
                className="text-xs text-blue-600 hover:text-blue-800 focus:outline-none"
              >
                View all notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationsDropdown;
