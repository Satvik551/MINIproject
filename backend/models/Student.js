const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    usn: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    semester: { type: Number, required: true, default: 5 },
    semesterLabel: { type: String, required: true, default: '5th Semester' },
    divisionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Division', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rollNumber: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'students'
  }
);

studentSchema.index({ usn: 1 }, { unique: true, name: 'idx_students_usn_unique' });
studentSchema.index({ divisionId: 1, rollNumber: 1 }, { name: 'idx_students_division_roll' });
studentSchema.index({ email: 1 }, { name: 'idx_students_email' });

module.exports = mongoose.model('Student', studentSchema);
