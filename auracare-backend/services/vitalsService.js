const seedrandom = require('seedrandom');

class VitalsService {
  constructor() {
    this.patientVitals = new Map();
  }

  // Generate a seeded random number between min and max
  seededRandom(seed, min, max) {
    const rng = seedrandom(seed);
    return Math.floor(rng() * (max - min + 1)) + min;
  }

  // Generate initial vitals based on patientId
  generateInitialVitals(patientId) {
    // Use patientId as part of the seed for consistency
    const timestamp = Math.floor(Date.now() / 60000); // Change seed every minute
    const seed = `${patientId}-${timestamp}`;
    
    return {
      heartRate: this.seededRandom(seed + 'hr', 60, 100),
      bloodPressure: {
        systolic: this.seededRandom(seed + 'bps', 90, 140),
        diastolic: this.seededRandom(seed + 'bpd', 60, 90)
      },
      temperature: this.seededRandom(seed + 'temp', 97, 99) + Math.random(),
      oxygenLevel: this.seededRandom(seed + 'o2', 95, 100),
      respiratoryRate: this.seededRandom(seed + 'rr', 12, 20),
      lastUpdated: new Date()
    };
  }

  // Update vitals based on previous values and patientId
  updateVitals(patientId) {
    const currentVitals = this.patientVitals.get(patientId) || this.generateInitialVitals(patientId);
    
    // Use a consistent seed based on patientId and current time (rounded to nearest 5 seconds)
    const timeSlot = Math.floor(Date.now() / 5000);
    const seed = `${patientId}-${timeSlot}`;
    
    // Small variations from previous values
    const newVitals = {
      heartRate: Math.max(40, Math.min(150, 
        currentVitals.heartRate + this.seededRandom(seed + 'hr', -2, 2))),
      bloodPressure: {
        systolic: Math.max(80, Math.min(180, 
          currentVitals.bloodPressure.systolic + this.seededRandom(seed + 'bps', -3, 3))),
        diastolic: Math.max(50, Math.min(110, 
          currentVitals.bloodPressure.diastolic + this.seededRandom(seed + 'bpd', -2, 2)))
      },
      temperature: Math.max(95, Math.min(105, 
        currentVitals.temperature + (this.seededRandom(seed + 'temp', -10, 10) / 10))),
      oxygenLevel: Math.max(85, Math.min(100, 
        currentVitals.oxygenLevel + this.seededRandom(seed + 'o2', -1, 1))),
      respiratoryRate: Math.max(8, Math.min(30, 
        currentVitals.respiratoryRate + this.seededRandom(seed + 'rr', -1, 1))),
      lastUpdated: new Date()
    };

    this.patientVitals.set(patientId, newVitals);
    return newVitals;
  }

  // Get current vitals for a patient
  getVitals(patientId) {
    if (!this.patientVitals.has(patientId)) {
      this.patientVitals.set(patientId, this.generateInitialVitals(patientId));
    }
    return this.patientVitals.get(patientId);
  }

  // Start periodic updates for all patients
  startVitalsUpdates(io) {
    console.log('Starting vitals updates service');
    setInterval(() => {
      // Get all connected patient rooms
      const rooms = io.sockets.adapter.rooms;
      console.log(`Active rooms: ${Array.from(rooms.keys()).join(', ')}`);
      
      rooms.forEach((sockets, roomId) => {
        if (roomId.startsWith('patient_')) {
          const patientId = roomId.replace('patient_', '');
          const vitals = this.updateVitals(patientId);
          const socketIds = Array.from(sockets);
          
          console.log(`Broadcasting vitals for patient ${patientId} to ${socketIds.length} sockets in room ${roomId}`);
          
          // Emit to all sockets in this patient's room
          io.to(roomId).emit('vitals_update', {
            patientId,
            vitals,
            timestamp: new Date().toISOString()
          });
        }
      });
    }, 5000); // Update every 5 seconds
  }
}

module.exports = new VitalsService();
