import React, { useState, useEffect, useCallback } from 'react';
import { 
  LogOut, 
  Heart, 
  Thermometer, 
  Activity, 
  AlertTriangle, 
  CheckCircle, 
  FileText, 
  Calendar, 
  Upload 
} from 'lucide-react';
import { toast } from 'react-toastify';
import type { User } from '../contexts/AuthContext';
import { socketService } from '../services/socket';
import { 
  getPatientVitals, 
  getAlerts, 
  resolveAlert, 
  getAssignedPatients, 
  PatientVital,
  Alert as ApiAlert,
  PatientInfo
} from '../services/api/nurse';

import VitalChart from './VitalChart';
import VideoStream from './VideoStream';

interface NurseDashboardProps {
  user: User;
  onLogout: () => void;
}

interface LocalAlert extends Omit<ApiAlert, 'timestamp'> {
  timestamp: Date;
  id: string;
}

interface LocalVitalReading extends Omit<PatientVital, 'timestamp' | 'bloodPressure'> {
  timestamp: Date;
  bloodPressureSys: number;
  bloodPressureDia: number;
}

interface LocalPatientInfo extends Omit<PatientInfo, 'lastVitals' | 'lastAlert'> {
  lastVitals?: {
    heartRate: number;
    oxygenSaturation: number;
    temperature: number;
    bloodPressure: string;
    timestamp: Date;
  };
  lastAlert?: {
    message: string;
    severity: 'low' | 'medium' | 'high';
    timestamp: Date;
  };
}

const NurseDashboard: React.FC<NurseDashboardProps> = ({ user, onLogout }) => {
  const [alerts, setAlerts] = useState<LocalAlert[]>([]);
  const [vitals, setVitals] = useState<LocalVitalReading[]>([]);
  const [patients, setPatients] = useState<LocalPatientInfo[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<LocalPatientInfo | null>(null);
  const [selectedSection, setSelectedSection] = useState<'vitals' | 'alerts' | 'medical' | 'history'>('vitals');
  const [patientCode, setPatientCode] = useState<string>('');
  const [autoRoom, setAutoRoom] = useState<string>('');
  const [isLoading, setIsLoading] = useState({
    vitals: false,
    alerts: false,
    patients: false
  });

  // Fetch initial data
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        setIsLoading(prev => ({ ...prev, patients: true }));
        const assignedPatients = await getAssignedPatients();
        const patientsWithDates = assignedPatients.map(patient => ({
          ...patient,
          lastVitals: patient.lastVitals ? {
            ...patient.lastVitals,
            timestamp: new Date(patient.lastVitals.timestamp)
          } : undefined,
          lastAlert: patient.lastAlert ? {
            ...patient.lastAlert,
            timestamp: new Date(patient.lastAlert.timestamp)
          } : undefined
        }));
        setPatients(patientsWithDates);
        
        // If there's a patient code in URL or local storage, select that patient
        const params = new URLSearchParams(window.location.search);
        const patientIdFromUrl = params.get('patientId');
        const defaultPatient = patientIdFromUrl 
          ? patientsWithDates.find(p => p._id === patientIdFromUrl)
          : patientsWithDates[0];
          
        if (defaultPatient) {
          setSelectedPatient(defaultPatient);
          setPatientCode(defaultPatient._id);
          loadPatientData(defaultPatient._id);
        }
      } catch (error) {
        console.error('Error fetching initial data:', error);
        toast.error('Failed to load patient data');
      } finally {
        setIsLoading(prev => ({ ...prev, patients: false }));
      }
    };

    fetchInitialData();
  }, []);

  // Load patient data when selected patient changes
  const loadPatientData = useCallback(async (patientId: string) => {
    try {
      setIsLoading(prev => ({ ...prev, vitals: true, alerts: true }));
      
      // Fetch vitals
      const vitalsData = await getPatientVitals(patientId);
      const formattedVitals: LocalVitalReading[] = vitalsData.map(vital => ({
        ...vital,
        timestamp: new Date(vital.timestamp),
        bloodPressureSys: vital.bloodPressure.systolic,
        bloodPressureDia: vital.bloodPressure.diastolic
      }));
      setVitals(formattedVitals);
      
      // Fetch alerts
      const alertsData = await getAlerts(false);
      const formattedAlerts: LocalAlert[] = alertsData
        .filter(alert => alert.patientId === patientId)
        .map(alert => ({
          ...alert,
          id: alert._id,
          timestamp: new Date(alert.timestamp)
        }));
      setAlerts(formattedAlerts);
      
    } catch (error) {
      console.error('Error loading patient data:', error);
      toast.error('Failed to load patient data');
    } finally {
      setIsLoading(prev => ({ ...prev, vitals: false, alerts: false }));
    }
  }, []);

  // Handle patient selection
  const handlePatientSelect = (patient: LocalPatientInfo) => {
    setSelectedPatient(patient);
    setPatientCode(patient._id);
    loadPatientData(patient._id);
    // Update URL without page reload
    window.history.pushState({}, '', `?patientId=${patient._id}`);
  };

  // Set up WebSocket listeners for real-time updates
  useEffect(() => {
    if (!selectedPatient) return;

    const handleNewVital = (vitalsData: any) => {
      if (vitalsData.patientId === selectedPatient._id) {
        setVitals(prev => [
          ...prev.slice(-29),
          {
            ...vitalsData.vitals,
            timestamp: new Date(vitalsData.vitals.timestamp),
            bloodPressureSys: parseInt(vitalsData.vitals.bloodPressure.split('/')[0], 10),
            bloodPressureDia: parseInt(vitalsData.vitals.bloodPressure.split('/')[1], 10)
          }
        ]);
      }
    };

    const handleNewAlert = (alert: ApiAlert) => {
      setAlerts(prev => [
        {
          ...alert,
          id: alert._id,
          timestamp: new Date(alert.timestamp)
        },
        ...prev.filter(a => a._id !== alert._id) // Prevent duplicates
      ]);
      
      // Show toast notification for new alerts
      toast.info(`New Alert: ${alert.message}`, {
        position: 'top-right',
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
      });
    };

    // Subscribe to vitals and alerts
    const unsubscribeVitals = socketService.subscribeToVitals(selectedPatient._id, handleNewVital);
    const unsubscribeAlerts = socketService.subscribeToAlerts(selectedPatient._id, handleNewAlert);

    // Initial fetch of alerts
    const fetchInitialAlerts = async () => {
      try {
        const initialAlerts = await getAlerts(false);
        setAlerts(initialAlerts.map(alert => ({
          ...alert,
          id: alert._id,
          timestamp: new Date(alert.timestamp)
        })));
      } catch (error) {
        console.error('Error fetching initial alerts:', error);
        toast.error('Failed to load alerts');
      }
    };
    
    fetchInitialAlerts();

    // Set up polling for alerts as a fallback
    const alertPollingInterval = setInterval(fetchInitialAlerts, 30000); // Every 30 seconds

    return () => {
      // Clean up event listeners and intervals
      unsubscribeVitals();
      unsubscribeAlerts();
      clearInterval(alertPollingInterval);
    };
  }, [selectedPatient?._id]);

  // Auto-detect active room from localStorage for video
  useEffect(() => {
    const key = 'auracare_active_room';
    try {
      const existing = localStorage.getItem(key) || '';
      setAutoRoom(existing);
      if (existing) {
        const normalized = existing.replace(/^\w+_/, '');
        setPatientCode(prev => prev || normalized);
      }
    } catch {}
    
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        const value = e.newValue || '';
        setAutoRoom(value);
        if (value) {
          const normalized = value.replace(/^\w+_/, '');
          setPatientCode(prev => prev || normalized);
        }
      }
    };
    
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Handle resolving alerts
  const handleResolveAlert = async (alertId: string) => {
    try {
      await resolveAlert(alertId);
      setAlerts(prev => 
        prev.map(alert =>
          alert.id === alertId ? { ...alert, resolved: true } : alert
        )
      );
      toast.success('Alert resolved successfully');
    } catch (error) {
      console.error('Error resolving alert:', error);
      toast.error('Failed to resolve alert');
    }
  };

  const currentVitals = vitals.length > 0 ? vitals[vitals.length - 1] : null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Nurse Dashboard</h1>
            <p className="text-slate-600">{user.name}</p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/test"
              className="flex items-center gap-2 px-4 py-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <Activity className="w-5 h-5" />
              Integration Test
            </a>
            <button
              onClick={onLogout}
              className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-slate-800 transition-colors"
            >
              <LogOut className="w-5 h-5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Live Video Feed */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl shadow-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-slate-800">Live Patient Monitoring</h2>
                <div className="flex items-center gap-3">
                  <input
                    placeholder={autoRoom ? `Auto-detected: ${autoRoom}` : "Enter Room (e.g., 101A) or Patient Code (e.g., P001)"}
                    value={patientCode}
                    onChange={(e) => setPatientCode(e.target.value)}
                    className="px-3 py-2 border rounded-lg text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
                    <span className="text-sm text-slate-600">LIVE</span>
                  </div>
                </div>
              </div>
              {autoRoom || patientCode ? (
                <VideoStream
                  role="viewer"
                  roomId={`${(autoRoom || '').startsWith('room_') || (autoRoom || '').startsWith('patient_') ? autoRoom : `${/^[Pp]/.test(patientCode.trim()) ? 'patient' : 'room'}_${patientCode.trim()}`}`}
                  className="w-full"
                />
              ) : (
                <div className="relative bg-slate-900 rounded-xl overflow-hidden text-white flex items-center justify-center" style={{ aspectRatio: '16/9' }}>
                  <span className="text-slate-300">Enter a patient code to start viewing the live stream</span>
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats & Alerts */}
          <div className="lg:col-span-2 space-y-6">
            {/* Vital Signs Summary */}
            <div className="bg-white rounded-2xl shadow-lg p-6">
              <h3 className="text-lg font-semibold text-slate-800 mb-4">Current Vitals</h3>
              {currentVitals && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center">
                      <Heart className="w-5 h-5 text-red-600" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Heart Rate</p>
                      <p className="font-semibold text-slate-800">{Math.round(currentVitals.heartRate)} BPM</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <Activity className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">O2 Saturation</p>
                      <p className="font-semibold text-slate-800">{Math.round(currentVitals.oxygenSaturation)}%</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center">
                      <Thermometer className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Temperature</p>
                      <p className="font-semibold text-slate-800">{currentVitals.temperature.toFixed(1)}°F</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                      <Activity className="w-5 h-5 text-purple-600" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-600">Blood Pressure</p>
                      <p className="font-semibold text-slate-800">
                        {Math.round(currentVitals.bloodPressureSys)}/{Math.round(currentVitals.bloodPressureDia)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active Alerts */}
            <div className="bg-white rounded-2xl shadow-lg p-6">
              <h3 className="text-lg font-semibold text-slate-800 mb-4">Active Alerts</h3>
              <div className="space-y-3">
                {alerts.filter(alert => !alert.resolved).map(alert => (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-lg border-l-4 ${alert.severity === 'high'
                        ? 'bg-red-50 border-red-500'
                        : alert.severity === 'medium'
                          ? 'bg-yellow-50 border-yellow-500'
                          : 'bg-blue-50 border-blue-500'
                      }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle className={`w-4 h-4 ${alert.severity === 'high'
                              ? 'text-red-600'
                              : alert.severity === 'medium'
                                ? 'text-yellow-600'
                                : 'text-blue-600'
                            }`} />
                          <span className="text-sm font-medium text-slate-800">{alert.message}</span>
                        </div>
                        <p className="text-xs text-slate-600">{alert.timestamp.toLocaleTimeString()}</p>
                      </div>
                      <button
                        onClick={() => resolveAlert(alert.id)}
                        className="ml-2 p-1 hover:bg-white rounded transition-colors"
                      >
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      </button>
                    </div>
                  </div>
                ))}
                {alerts.filter(alert => !alert.resolved).length === 0 && (
                  <p className="text-slate-500 text-center py-4">No active alerts</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Sections */}
        <div className="mt-6">
          {/* Section Navigation */}
          <div className="bg-white rounded-t-2xl shadow-lg">
            <div className="flex border-b border-slate-200">
              {[
                { key: 'vitals', label: 'Vital Signs', icon: Activity },
                { key: 'alerts', label: 'Alert History', icon: AlertTriangle },
                { key: 'medical', label: 'Medical Records', icon: FileText },
                { key: 'history', label: 'Patient History', icon: Calendar }
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setSelectedSection(key as any)}
                  className={`flex items-center gap-2 px-6 py-4 border-b-2 transition-colors ${selectedSection === key
                      ? 'border-blue-500 text-blue-600 bg-blue-50'
                      : 'border-transparent text-slate-600 hover:text-slate-800'
                    }`}
                >
                  <Icon className="w-5 h-5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-b-2xl shadow-lg p-6">
            {selectedSection === 'vitals' && (
              <VitalChart vitals={vitals} />
            )}

            {selectedSection === 'alerts' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800">All Alerts</h3>
                <div className="space-y-3">
                  {alerts.map(alert => (
                    <div
                      key={alert.id}
                      className={`p-4 rounded-lg border ${alert.resolved ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-300'}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <AlertTriangle className={`w-5 h-5 ${alert.resolved ? 'text-slate-400' :
                              alert.severity === 'high' ? 'text-red-600' :
                                alert.severity === 'medium' ? 'text-yellow-600' : 'text-blue-600'
                            }`} />
                          <div>
                            <p className={`font-medium ${alert.resolved ? 'text-slate-600' : 'text-slate-800'}`}>
                              {alert.message}
                            </p>
                            <p className="text-sm text-slate-500">{alert.timestamp.toLocaleString()}</p>
                          </div>
                        </div>
                        {alert.resolved && (
                          <CheckCircle className="w-5 h-5 text-green-600" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedSection === 'medical' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-800">Medical Management</h3>
                  <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    <Upload className="w-4 h-4" />
                    Upload Document
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-medium text-slate-800">Recent Uploads</h4>
                    <div className="space-y-2">
                      <div className="p-3 border border-slate-200 rounded-lg">
                        <p className="font-medium text-slate-800">Medication Schedule</p>
                        <p className="text-sm text-slate-600">Uploaded 2 hours ago</p>
                      </div>
                      <div className="p-3 border border-slate-200 rounded-lg">
                        <p className="font-medium text-slate-800">Lab Results</p>
                        <p className="text-sm text-slate-600">Uploaded yesterday</p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="font-medium text-slate-800">Progress Notes</h4>
                    <textarea
                      className="w-full h-32 p-3 border border-slate-200 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Add progress notes..."
                    />
                    <button className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors">
                      Save Note
                    </button>
                  </div>
                </div>
              </div>
            )}

            {selectedSection === 'history' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-slate-800">Patient History</h3>
                <div className="space-y-3">
                  {[
                    { time: '2 hours ago', event: 'Medication administered - Antibiotics' },
                    { time: '4 hours ago', event: 'Vital signs checked - Normal ranges' },
                    { time: '6 hours ago', event: 'Family content auto-played due to stress detection' },
                    { time: '8 hours ago', event: 'Patient requested water - Fulfilled' },
                  ].map((entry, index) => (
                    <div key={index} className="flex items-start gap-4 p-3 bg-slate-50 rounded-lg">
                      <div className="w-2 h-2 bg-blue-500 rounded-full mt-2 flex-shrink-0"></div>
                      <div>
                        <p className="font-medium text-slate-800">{entry.event}</p>
                        <p className="text-sm text-slate-600">{entry.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NurseDashboard;