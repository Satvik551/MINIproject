const mongoose = require('mongoose');

const divisionSchema = new mongoose.Schema(
  {
    divisionCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    semester: { type: Number, required: true, default: 5 },
    semesterLabel: { type: String, required: true, default: '5th Semester', trim: true },
    academicYear: { type: String, default: '2026-27', trim: true },
    classAdvisorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', default: null },
    primaryClassroomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Classroom', default: null },
    studentStrength: { type: Number, default: 50 },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'divisions'
  }
);

divisionSchema.index({ divisionCode: 1 }, { unique: true, name: 'idx_divisions_code_unique' });
divisionSchema.index({ department: 1, semester: 1 }, { name: 'idx_divisions_dept_sem' });

module.exports = mongoose.model('Division', divisionSchema);
