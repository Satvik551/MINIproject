const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    bookingCode: { type: String, required: true, trim: true, uppercase: true },
    resourceType: {
      type: String,
      required: false,
      enum: ['CLASSROOM', 'LABORATORY']
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
      refPath: 'resourceModel'
    },
    resourceModel: {
      type: String,
      required: false,
      enum: ['Classroom', 'Laboratory']
    },
    resourceCode: { type: String, required: true, trim: true, uppercase: true },
    bookingDate: { type: String, required: true, trim: true }, // YYYY-MM-DD
    dayOfWeek: {
      type: String,
      required: false,
      enum: ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
    },
    startTime: { type: String, required: false, trim: true }, // HH:MM
    endTime: { type: String, required: false, trim: true }, // HH:MM
    startMinute: { type: Number, required: false },
    endMinute: { type: Number, required: false },
    bookedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
    bookedByRole: {
      type: String,
      required: true,
      enum: ['FACULTY', 'HOD', 'ADMIN']
    },
    divisionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Division', default: null },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', default: null },
    purpose: { type: String, required: false, trim: true, default: '' },
    rejectionReason: { type: String, default: null, trim: true },
    emailNotificationStatus: {
      type: String,
      enum: ['PENDING', 'SENDING', 'SENT', 'FAILED', 'NOT_CONFIGURED'],
      default: 'PENDING'
    },
    emailNotificationError: { type: String, default: null, trim: true },
    emailNotificationUpdatedAt: { type: Date, default: null },
    overrideEmailNotificationStatus: {
      type: String,
      enum: ['PENDING', 'SENDING', 'SENT', 'FAILED', 'NOT_CONFIGURED'],
      default: null
    },
    overrideEmailNotificationError: { type: String, default: null, trim: true },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'APPROVED', 'OVERRIDDEN', 'CANCELLED', 'REJECTED'],
      default: 'APPROVED'
    },
    overriddenByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    overriddenAt: { type: Date, default: null },
    overrideReason: { type: String, default: null, trim: true },
    overridesBookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'bookings'
  }
);

bookingSchema.index({ bookingCode: 1 }, { unique: true, name: 'idx_bookings_code_unique' });
bookingSchema.index({ resourceId: 1 }, { name: 'idx_bookings_resource_id' });
bookingSchema.index({ bookingDate: 1 }, { name: 'idx_bookings_date' });
bookingSchema.index({ status: 1 }, { name: 'idx_bookings_status' });
bookingSchema.index({ facultyId: 1, bookingDate: 1 }, { name: 'idx_bookings_faculty_date' });
bookingSchema.index(
  { resourceType: 1, resourceId: 1, bookingDate: 1, startMinute: 1, endMinute: 1 },
  { name: 'idx_bookings_intervals' }
);
bookingSchema.index(
  { resourceType: 1, resourceId: 1, bookingDate: 1, startMinute: 1, endMinute: 1 },
  {
    unique: true,
    name: 'idx_bookings_active_slot_unique',
    partialFilterExpression: { status: { $in: ['APPROVED', 'PENDING'] } }
  }
);

module.exports = mongoose.model('Booking', bookingSchema);
