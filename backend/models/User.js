const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      required: true,
      enum: ['ADMIN', 'HOD', 'FACULTY', 'STUDENT']
    },
    department: { type: String, default: 'CSE', trim: true },
    facultyRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Faculty', default: null },
    studentRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'users'
  }
);

userSchema.index({ email: 1 }, { unique: true, name: 'idx_users_email_unique' });
userSchema.index({ role: 1, department: 1 }, { name: 'idx_users_role_dept' });

module.exports = mongoose.model('User', userSchema);
