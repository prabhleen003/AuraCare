import React, { useState, useEffect, useCallback, useRef } from 'react';
import { LogOut, Upload, Image, Mic, Video, FileText, Calendar, Play, Download } from 'lucide-react';
import NotificationsDropdown from './notifications/NotificationsDropdown';
import { getPatientReports, downloadReport } from '../services/api/reports';
import { getPatientUpdates, MedicalUpdate as ApiMedicalUpdate } from '../services/api/updates';
import { getPatientMedia, uploadMedia, MediaItem } from '../services/api/media';
import type { User } from '../contexts/AuthContext';
import { format, parseISO } from 'date-fns';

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

interface FamilyDashboardProps {
  user: User;
  onLogout: () => void;
}

type MediaType = 'photo' | 'voice' | 'video';

interface LocalMediaItem extends Omit<MediaItem, 'uploadedAt' | 'type'> {
  type: MediaType;
  uploadedAt: Date;
  size: number; // Keep size as number for storage and calculations
  formattedSize?: string; // Add optional formatted size for display
}

interface LocalMedicalUpdate extends Omit<ApiMedicalUpdate, 'timestamp' | 'type'> {
  timestamp: Date;
  type: 'medication' | 'progress' | 'report';
}

export const FamilyDashboard: React.FC<FamilyDashboardProps> = ({ user, onLogout }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Media state
  const [media, setMedia] = useState<LocalMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(true);

  // Reports state
  const [reports, setReports] = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);

  // Updates state
  const [updates, setUpdates] = useState<LocalMedicalUpdate[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(true);

  // Form state
  const [newUpload, setNewUpload] = useState({ title: '', type: 'photo' as MediaType });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Active tab state
  const [activeTab, setActiveTab] = useState<'updates' | 'reports' | 'media'>('updates');

  // Fetch all data when component mounts or user changes
  useEffect(() => {
    const fetchData = async () => {
      if (!user.patientId) return;

      try {
        // Fetch reports
        setLoadingReports(true);
        const reportsData = await getPatientReports(user.patientId);
        setReports(reportsData);
      } catch (error) {
        console.error('Error fetching reports:', error);
      } finally {
        setLoadingReports(false);
      }

      try {
        // Fetch updates
        setLoadingUpdates(true);
        const updatesData = await getPatientUpdates(user.patientId);
        const formattedUpdates = updatesData.map(update => ({
          ...update,
          timestamp: parseISO(update.timestamp)
        }));
        setUpdates(formattedUpdates);
      } catch (error) {
        console.error('Error fetching updates:', error);
      } finally {
        setLoadingUpdates(false);
      }

      try {
        // Fetch media
        setLoadingMedia(true);
        const mediaData = await getPatientMedia(user.patientId);
        const formattedMedia = mediaData.map(item => ({
          ...item,
          uploadedAt: parseISO(item.uploadedAt),
          size: item.size, // Keep as number
          formattedSize: formatFileSize(item.size) // Add formatted version for display
        }));
        setMedia(formattedMedia);
      } catch (error) {
        console.error('Error fetching media:', error);
      } finally {
        setLoadingMedia(false);
      }
    };

    fetchData();
  }, [user.patientId]);

  // Helper function to format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleFileUpload = async () => {
    if (!newUpload.title || !selectedFile || !user.patientId) {
      alert('Please fill in all fields and select a file');
      return;
    }

    // Validate file type based on selected media type
    const fileType = selectedFile.type.split('/')[0];
    const isValidType = 
      (newUpload.type === 'photo' && fileType === 'image') ||
      (newUpload.type === 'video' && fileType === 'video') ||
      (newUpload.type === 'voice' && fileType === 'audio');
    
    if (!isValidType) {
      alert(`Please select a valid ${newUpload.type} file`);
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress(0);

      // Progress handler - receives progress as a number (0-100)
      const onUploadProgress = (progress: number) => {
        setUploadProgress(progress);
      };

      // Upload the file
      const uploadedMedia = await uploadMedia(
        user.patientId,
        selectedFile,
        newUpload.type,
        newUpload.title,
        onUploadProgress
      );

      // Update the media list with the new upload
      setMedia(prev => [
        {
          ...uploadedMedia,
          uploadedAt: new Date(uploadedMedia.uploadedAt),
          size: Number(uploadedMedia.size), // Ensure size is a number
          formattedSize: formatFileSize(Number(uploadedMedia.size)), // Format the number for display
          url: uploadedMedia.url || `#/media/${uploadedMedia._id}`
        } as LocalMediaItem, // Type assertion to ensure type safety
        ...prev
      ]);

      // Reset form
      setNewUpload({ title: '', type: 'photo' });
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      
      // Show success message
      alert('File uploaded successfully!');
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('Failed to upload file. Please try again.');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDownloadReport = async (report: Report) => {
    try {
      await downloadReport(report._id, report.storage.originalName);
    } catch (error) {
      console.error('Error downloading report:', error);
      alert('Failed to download report. Please try again.');
    }
  };

  const handlePlayMedia = (media: LocalMediaItem) => {
    // This would open the media in a new tab or a modal
    window.open(media.url, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-white border-b">
        <h1 className="text-2xl font-bold text-blue-800">Family Dashboard</h1>
        <div className="flex items-center space-x-4">
          <NotificationsDropdown />
          <button
            onClick={onLogout}
            className="flex items-center px-4 py-2 text-sm font-medium text-red-600 bg-red-100 rounded-lg hover:bg-red-200"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex -mb-px">
          <button
            onClick={() => setActiveTab('updates')}
            className={`py-4 px-6 text-sm font-medium ${
              activeTab === 'updates'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Updates & Vitals
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`py-4 px-6 text-sm font-medium ${
              activeTab === 'reports'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Medical Reports
          </button>
          <button
            onClick={() => setActiveTab('media')}
            className={`py-4 px-6 text-sm font-medium ${
              activeTab === 'media'
                ? 'border-b-2 border-blue-500 text-blue-600'
                : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Shared Media
          </button>
        </nav>
      </div>

      {/* Main Content */}
      <div className="p-6">
        {/* Updates */}
        {activeTab === 'updates' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold mb-4">Recent Updates</h2>
              {loadingUpdates ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                  <p className="mt-2 text-sm text-gray-600">Loading updates...</p>
                </div>
              ) : updates.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No updates available</p>
                </div>
              ) : (
                updates.map(update => (
                  <div key={update._id} className="border-b pb-4 last:border-b-0">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{update.title}</h3>
                        <p className="text-sm text-gray-600">{update.description}</p>
                      </div>
                      <span className="text-xs text-gray-500">
                        {format(update.timestamp, 'MMM d, yyyy')}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      {update.author}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Reports */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <div className="p-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Medical Reports</h2>
                <p className="mt-1 text-sm text-gray-500">View and download medical reports.</p>
              </div>
              {loadingReports ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                  <p className="mt-2 text-sm text-gray-600">Loading reports...</p>
                </div>
              ) : reports.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <FileText className="mx-auto h-12 w-12 text-gray-400" />
                  <p className="mt-2">No reports available</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {reports.map((report) => (
                    <div key={report._id} className="p-4 border rounded-lg hover:bg-gray-50">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-medium">{report.title}</h3>
                          <p className="text-sm text-gray-500">
                            {report.category} • {format(new Date(report.reportDate), 'MMM d, yyyy')}
                          </p>
                          {report.description && (
                            <p className="text-sm text-gray-600 mt-1">{report.description}</p>
                          )}
                        </div>
                        <button
                          onClick={() => handleDownloadReport(report)}
                          className="inline-flex items-center px-3 py-1 border border-transparent text-xs font-medium rounded-md text-blue-700 bg-blue-100 hover:bg-blue-200"
                        >
                          <Download className="h-3 w-3 mr-1" />
                          Download
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Media */}
        {activeTab === 'media' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-lg p-6">
              <div className="flex items-center gap-2 mb-4">
                <Upload className="w-6 h-6 text-blue-600" />
                <h2 className="text-xl font-semibold text-slate-800">Share with Patient</h2>
              </div>
              <div className="space-y-4">
                <input
                  type="text"
                  value={newUpload.title}
                  onChange={(e) => setNewUpload(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  placeholder="Enter a title..."
                />
                <div className="grid grid-cols-3 gap-2">
                  {['photo', 'voice', 'video'].map(type => (
                    <button
                      key={type}
                      onClick={() => setNewUpload(prev => ({ ...prev, type: type as 'photo' | 'voice' | 'video' }))}
                      className={`flex flex-col items-center p-3 rounded-lg border-2 ${
                        newUpload.type === type
                          ? 'border-blue-500 bg-blue-50 text-blue-600'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {type === 'photo' && <Image className="w-5 h-5 mb-1" />}
                      {type === 'voice' && <Mic className="w-5 h-5 mb-1" />}
                      {type === 'video' && <Video className="w-5 h-5 mb-1" />}
                      <span className="text-xs capitalize">{type}</span>
                    </button>
                  ))}
                </div>
                <label className="block">
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors cursor-pointer">
                    <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <p className="text-slate-600 mb-1">
                      {selectedFile ? selectedFile.name : 'Drop files here or click to browse'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {selectedFile ? formatFileSize(selectedFile.size) : 'Max file size: 10MB'}
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={handleFileChange}
                    accept={newUpload.type === 'photo' ? 'image/*' : newUpload.type === 'video' ? 'video/*' : 'audio/*'}
                  />
                </label>

                {isUploading && (
                  <div className="mt-2">
                    <div className="w-full bg-gray-200 rounded-full h-2.5">
                      <div 
                        className="bg-blue-600 h-2.5 rounded-full" 
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-500 text-center mt-1">
                      Uploading... {uploadProgress}%
                    </p>
                  </div>
                )}
                <button
                  onClick={handleFileUpload}
                  disabled={!newUpload.title || !selectedFile}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-medium py-3 rounded-lg"
                >
                  Upload Content
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-lg p-6">
              <h3 className="text-lg font-semibold mb-4">Recent Uploads</h3>
              {loadingMedia ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
                  <p className="mt-2 text-sm text-gray-600">Loading media...</p>
                </div>
              ) : media.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No media files uploaded yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {media.map(item => (
                    <div 
                      key={item._id} 
                      className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50 cursor-pointer"
                      onClick={() => handlePlayMedia(item)}
                    >
                      <div className="flex items-center gap-3">
                        {item.type === 'photo' && <Image className="w-5 h-5 text-green-600" />}
                        {item.type === 'voice' && <Mic className="w-5 h-5 text-blue-600" />}
                        {item.type === 'video' && <Video className="w-5 h-5 text-purple-600" />}
                        <div>
                          <p className="font-medium">{item.title}</p>
                          <p className="text-sm text-gray-500">
                            {format(item.uploadedAt, 'MMM d, yyyy')} • {item.size}
                          </p>
                        </div>
                      </div>
                      <Play className="w-4 h-4 text-slate-400" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Timeline */}
        <div className="mt-6 bg-white rounded-2xl shadow-lg p-6">
          <div className="flex items-center gap-2 mb-6">
            <Calendar className="w-6 h-6 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-800">Recovery Timeline</h2>
          </div>
          <div className="relative">
            <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-slate-200"></div>
            <div className="space-y-6">
              {[
                { time: '3 hours ago', event: 'Vital signs improving', status: 'positive' },
                { time: '6 hours ago', event: 'Medication administered', status: 'neutral' },
                { time: '12 hours ago', event: 'Patient responded well to family content', status: 'positive' },
                { time: '1 day ago', event: 'Initial treatment plan established', status: 'neutral' },
              ].map((item, index) => (
                <div key={index} className="flex items-start gap-6">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    item.status === 'positive' ? 'bg-green-100' : 'bg-blue-100'
                  }`}>
                    <div className={`w-3 h-3 rounded-full ${
                      item.status === 'positive' ? 'bg-green-500' : 'bg-blue-500'
                    }`} />
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">{item.time}</p>
                    <p className="text-base text-slate-800">{item.event}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
