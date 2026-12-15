const mongoose = require('mongoose');

const overrideHistorySchema = new mongoose.Schema(
  {
    originalBookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    newBookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
    overriddenByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    overriddenByFacultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
    affectedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    affectedFacultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
    resourceType: { type: String, required: true, enum: ['CLASSROOM', 'LABORATORY'] },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    resourceCode: { type: String, required: true, trim: true, uppercase: true },
    bookingDate: { type: String, required: true, trim: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'overridehistories'
  }
);

overrideHistorySchema.index({ originalBookingId: 1 }, { name: 'idx_override_original_booking' });
overrideHistorySchema.index({ newBookingId: 1 }, { name: 'idx_override_new_booking' });
overrideHistorySchema.index(
  { overriddenByUserId: 1, createdAt: -1 },
  { name: 'idx_override_actor_time' }
);

module.exports = mongoose.model('OverrideHistory', overrideHistorySchema);
