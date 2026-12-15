const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    subjectCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    semester: { type: Number, required: true, default: 5 },
    semesterLabel: { type: String, required: true, default: '5th Semester' },
    divisionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Division', required: true },
    type: { type: String, enum: ['THEORY', 'LAB'], required: true, default: 'THEORY' },
    credits: { type: Number, required: true, default: 3 },
    facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', required: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'subjects'
  }
);

subjectSchema.index({ subjectCode: 1 }, { unique: true, name: 'idx_subjects_code_unique' });
subjectSchema.index({ divisionId: 1, department: 1, semester: 1 }, { name: 'idx_subjects_division_sem' });

module.exports = mongoose.model('Subject', subjectSchema);
