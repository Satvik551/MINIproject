const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipientFacultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', default: null },
    type: {
      type: String,
      required: true,
      enum: ['BOOKING_CONFIRMED', 'BOOKING_REJECTED', 'BOOKING_OVERRIDDEN', 'BOOKING_CANCELLED', 'SYSTEM_ALERT']
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedBookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'notifications'
  }
);

notificationSchema.index(
  { recipientUserId: 1, isRead: 1, createdAt: -1 },
  { name: 'idx_notifications_recipient' }
);

module.exports = mongoose.model('Notification', notificationSchema);
