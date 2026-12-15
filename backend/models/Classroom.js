const mongoose = require('mongoose');

const classroomSchema = new mongoose.Schema(
  {
    roomCode: { type: String, required: true, trim: true, uppercase: true },
    roomNumber: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    building: { type: String, default: 'Academic Block A', trim: true },
    floor: { type: Number, default: 1 },
    capacity: { type: Number, required: true, default: 60 },
    operationalStatus: {
      type: String,
      required: true,
      enum: ['ACTIVE', 'OCCUPIED_BY_CONFIG', 'RESERVED', 'MAINTENANCE', 'UNAVAILABLE'],
      default: 'ACTIVE'
    },
    isBookable: { type: Boolean, default: true },
    isInitiallyFree: { type: Boolean, default: false },
    unavailableReason: { type: String, default: null, trim: true },
    facilities: { type: [String], default: [] },
    activeAllocationCount: { type: Number, default: 0 },
    bookingLockVersion: { type: Number, default: 0 },
    lastBookingCode: { type: String, default: null },
    lastBookedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'classrooms'
  }
);

classroomSchema.index({ roomCode: 1 }, { unique: true, name: 'idx_classrooms_room_code_unique' });
classroomSchema.index({ roomNumber: 1 }, { unique: true, name: 'idx_classrooms_room_number_unique' });
classroomSchema.index(
  { operationalStatus: 1, isBookable: 1, isInitiallyFree: 1 },
  { name: 'idx_classrooms_availability_config' }
);

module.exports = mongoose.model('Classroom', classroomSchema);
