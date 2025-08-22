import React from 'react';
import { useParams } from 'react-router-dom';
import VitalsDisplay from './VitalsDisplay';

const VitalsTestPage: React.FC = () => {
  const { patientId = 'test123' } = useParams();
  
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Vitals Consistency Test</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Nurse View */}
        <div className="border rounded-lg p-4">
          <h2 className="text-lg font-semibold mb-3 text-blue-600">Nurse Dashboard</h2>
          <VitalsDisplay patientId={patientId} />
        </div>
        
        {/* Family View */}
        <div className="border rounded-lg p-4">
          <h2 className="text-lg font-semibold mb-3 text-green-600">Family Dashboard</h2>
          <VitalsDisplay patientId={patientId} />
        </div>
        
        {/* Patient View */}
        <div className="border rounded-lg p-4">
          <h2 className="text-lg font-semibold mb-3 text-purple-600">Patient Dashboard</h2>
          <VitalsDisplay patientId={patientId} />
        </div>
      </div>
      
      <div className="mt-8 p-4 bg-gray-50 rounded-lg">
        <h3 className="font-medium mb-2">Test Instructions:</h3>
        <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
          <li>All three views should show identical vitals at the same time</li>
          <li>Vitals should update simultaneously across all views</li>
          <li>Values should be consistent (same patient ID = same vitals)</li>
          <li>Check the browser console for WebSocket connection logs</li>
        </ul>
        <div className="mt-4 text-sm">
          <p>Current Patient ID: <code className="bg-gray-200 px-2 py-1 rounded">{patientId}</code></p>
          <p className="text-xs text-gray-500 mt-2">Note: All views are using the same patient ID to demonstrate consistency</p>
        </div>
      </div>
    </div>
  );
};

export default VitalsTestPage;
