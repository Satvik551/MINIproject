const mongoose = require('mongoose');

const facultySchema = new mongoose.Schema(
  {
    facultyId: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    department: { type: String, required: true, default: 'CSE', trim: true },
    designation: { type: String, required: true, trim: true },
    isHOD: { type: Boolean, default: false },
    phone: { type: String, trim: true, default: '' },
    specialization: { type: String, trim: true, default: '' },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'faculty'
  }
);

facultySchema.index({ facultyId: 1 }, { unique: true, name: 'idx_faculty_id_unique' });
facultySchema.index({ email: 1 }, { unique: true, name: 'idx_faculty_email_unique' });
facultySchema.index({ department: 1, isHOD: 1 }, { name: 'idx_faculty_dept_hod' });

module.exports = mongoose.model('Faculty', facultySchema);
