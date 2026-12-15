const mongoose = require('mongoose');

const laboratorySchema = new mongoose.Schema(
  {
    labCode: { type: String, required: true, trim: true, uppercase: true },
    labNumber: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    building: { type: String, default: 'CS Lab Block', trim: true },
    floor: { type: Number, default: 2 },
    capacity: { type: Number, required: true, default: 30 },
    workstations: { type: Number, default: 30 },
    operationalStatus: {
      type: String,
      required: true,
      enum: ['ACTIVE', 'MAINTENANCE', 'UNAVAILABLE'],
      default: 'ACTIVE'
    },
    isBookable: { type: Boolean, default: true },
    unavailableReason: { type: String, default: null, trim: true },
    softwareStack: { type: [String], default: [] },
    inChargeFacultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', default: null },
    activeAllocationCount: { type: Number, default: 0 },
    bookingLockVersion: { type: Number, default: 0 },
    lastBookingCode: { type: String, default: null },
    lastBookedAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'laboratories'
  }
);

laboratorySchema.index({ labCode: 1 }, { unique: true, name: 'idx_laboratories_lab_code_unique' });
laboratorySchema.index({ labNumber: 1 }, { unique: true, name: 'idx_laboratories_lab_number_unique' });
laboratorySchema.index({ operationalStatus: 1, isBookable: 1 }, { name: 'idx_laboratories_status' });

module.exports = mongoose.model('Laboratory', laboratorySchema);
