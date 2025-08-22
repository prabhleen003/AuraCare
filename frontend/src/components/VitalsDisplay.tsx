import React from 'react';
import { useVitals } from '../hooks/useVitals';
import { HeartPulse, Thermometer, Droplets, Activity, Clock } from 'lucide-react';

interface VitalsDisplayProps {
  patientId: string;
  className?: string;
}

const VitalsDisplay: React.FC<VitalsDisplayProps> = ({ patientId, className = '' }) => {
  const { vitals, isConnected, error } = useVitals(patientId);

  if (error) {
    return (
      <div className={`bg-red-50 border border-red-200 rounded-lg p-4 ${className}`}>
        <p className="text-red-600">Error loading vitals: {error.message}</p>
      </div>
    );
  }

  if (!vitals) {
    return (
      <div className={`bg-gray-50 border border-gray-200 rounded-lg p-4 ${className}`}>
        <p className="text-gray-500">Loading vitals...</p>
      </div>
    );
  }

  // Helper function to determine status colors
  const getStatusColor = (value: number, goodRange: [number, number], warningRange: [number, number] = [0, 0]) => {
    if (value < goodRange[0] || value > goodRange[1]) return 'text-red-600';
    if ((warningRange[0] !== 0 || warningRange[1] !== 0) && 
        (value < warningRange[0] || value > warningRange[1])) {
      return 'text-yellow-600';
    }
    return 'text-green-600';
  };

  return (
    <div className={`bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden ${className}`}>
      <div className="p-4 border-b border-gray-200 bg-gray-50">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-medium text-gray-900">Vital Signs</h3>
          <div className="flex items-center">
            <span className={`inline-block w-2 h-2 rounded-full mr-2 ${
              isConnected ? 'bg-green-500' : 'bg-red-500'
            }`}></span>
            <span className="text-sm text-gray-500">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>
        <div className="mt-1 flex items-center text-sm text-gray-500">
          <Clock className="w-4 h-4 mr-1" />
          <span>Last updated: {new Date(vitals.lastUpdated).toLocaleTimeString()}</span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4">
        {/* Heart Rate */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <div className="flex items-center mb-2">
            <HeartPulse className="w-5 h-5 text-red-500 mr-2" />
            <span className="text-sm font-medium text-gray-700">Heart Rate</span>
          </div>
          <div className="flex items-baseline">
            <span className={`text-2xl font-bold ${getStatusColor(vitals.heartRate, [60, 100], [50, 110])}`}>
              {vitals.heartRate}
            </span>
            <span className="ml-1 text-gray-500">bpm</span>
          </div>
        </div>

        {/* Blood Pressure */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <div className="flex items-center mb-2">
            <Activity className="w-5 h-5 text-blue-500 mr-2" />
            <span className="text-sm font-medium text-gray-700">Blood Pressure</span>
          </div>
          <div className="flex items-baseline">
            <span className={`text-2xl font-bold ${
              getStatusColor(vitals.bloodPressure.systolic, [90, 120], [80, 140])
            }`}>
              {vitals.bloodPressure.systolic}
            </span>
            <span className="mx-1 text-gray-500">/</span>
            <span className={`text-2xl font-bold ${
              getStatusColor(vitals.bloodPressure.diastolic, [60, 80], [50, 90])
            }`}>
              {vitals.bloodPressure.diastolic}
            </span>
            <span className="ml-1 text-gray-500">mmHg</span>
          </div>
        </div>

        {/* Oxygen Level */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <div className="flex items-center mb-2">
            <Droplets className="w-5 h-5 text-blue-400 mr-2" />
            <span className="text-sm font-medium text-gray-700">Oxygen Level</span>
          </div>
          <div className="flex items-baseline">
            <span className={`text-2xl font-bold ${
              getStatusColor(vitals.oxygenLevel, [95, 100], [90, 94])
            }`}>
              {vitals.oxygenLevel}
            </span>
            <span className="ml-1 text-gray-500">%</span>
          </div>
        </div>

        {/* Temperature */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <div className="flex items-center mb-2">
            <Thermometer className="w-5 h-5 text-orange-500 mr-2" />
            <span className="text-sm font-medium text-gray-700">Temperature</span>
          </div>
          <div className="flex items-baseline">
            <span className={`text-2xl font-bold ${
              getStatusColor(vitals.temperature, [97, 99], [96, 100])
            }`}>
              {vitals.temperature.toFixed(1)}
            </span>
            <span className="ml-1 text-gray-500">°F</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VitalsDisplay;
