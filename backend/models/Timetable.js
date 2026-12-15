const mongoose = require('mongoose');

const timetableSchema = new mongoose.Schema(
  {
    slotCode: { type: String, required: true, trim: true, uppercase: true },
    divisionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Division', required: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    semester: { type: Number, required: true, default: 5 },
    dayOfWeek: {
      type: String,
      required: true,
      enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
    },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    startMinute: { type: Number, required: true },
    endMinute: { type: Number, required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
    resourceType: { type: String, required: true, enum: ['CLASSROOM', 'LABORATORY'] },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true, refPath: 'resourceModel' },
    resourceModel: { type: String, required: true, enum: ['Classroom', 'Laboratory'] },
    resourceCode: { type: String, required: true, trim: true, uppercase: true },
    isOfficialClass: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'timetables'
  }
);

timetableSchema.index({ slotCode: 1 }, { unique: true, name: 'idx_timetables_slot_code_unique' });
timetableSchema.index({ divisionId: 1 }, { name: 'idx_timetables_division' });
timetableSchema.index(
  { divisionId: 1, dayOfWeek: 1, startMinute: 1, endMinute: 1 },
  { name: 'idx_timetables_division_schedule' }
);
timetableSchema.index(
  { resourceType: 1, resourceId: 1, dayOfWeek: 1, startMinute: 1, endMinute: 1 },
  { name: 'idx_timetables_resource_schedule' }
);

module.exports = mongoose.model('Timetable', timetableSchema);
