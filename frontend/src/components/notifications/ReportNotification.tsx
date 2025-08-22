import React from 'react';
import { X, FileText, Download } from 'react-feather';
import { format } from 'date-fns';

interface ReportNotificationProps {
  notification: {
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
    read?: boolean;
  };
  onDismiss: (id: string) => void;
  onView: (id: string) => void;
}

const ReportNotification: React.FC<ReportNotificationProps> = ({
  notification,
  onDismiss,
  onView,
}) => {
  const { report, timestamp } = notification;
  
  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      lab: 'bg-blue-100 text-blue-800',
      radiology: 'bg-purple-100 text-purple-800',
      prescription: 'bg-green-100 text-green-800',
      discharge_summary: 'bg-yellow-100 text-yellow-800',
      other: 'bg-gray-100 text-gray-800',
    };
    return colors[category] || colors.other;
  };

  return (
    <div 
      className={`relative p-4 mb-2 rounded-lg border-l-4 ${
        notification.read ? 'bg-gray-50 border-gray-300' : 'bg-blue-50 border-blue-500'
      }`}
    >
      <button
        onClick={() => onDismiss(report.id)}
        className="absolute top-2 right-2 text-gray-400 hover:text-gray-600"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start">
        <div className="flex-shrink-0 pt-0.5">
          <FileText className="h-5 w-5 text-blue-600" />
        </div>
        <div className="ml-3 flex-1">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-900">
              New {report.category} Report
            </h3>
            <span className="text-xs text-gray-500">
              {format(new Date(timestamp), 'h:mm a')}
            </span>
          </div>
          
          <p className="mt-1 text-sm text-gray-700">
            {report.title}
          </p>
          
          <div className="mt-2 flex items-center text-xs text-gray-500">
            <span>Uploaded by {report.uploadedBy.name}</span>
            {report.patientName && (
              <span className="mx-2">•</span>
            )}
            {report.patientName && (
              <span>For {report.patientName}</span>
            )}
          </div>
          
          <div className="mt-3 flex space-x-2">
            <button
              onClick={() => onView(report.id)}
              className="inline-flex items-center px-2.5 py-1.5 border border-transparent text-xs font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <Download className="h-3 w-3 mr-1" />
              Download
            </button>
            <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium ${getCategoryColor(report.category)}`}>
              {report.category.replace('_', ' ')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ReportNotification;
