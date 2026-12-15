const mongoose = require('mongoose');

const systemLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    level: { type: String, enum: ['INFO', 'WARN', 'ERROR'], default: 'INFO' },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorRole: { type: String, default: 'SYSTEM', trim: true },
    entityType: { type: String, default: null, trim: true },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    message: { type: String, required: true, trim: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    isDemoData: { type: Boolean, default: false }
  },
  {
    timestamps: true,
    collection: 'systemlogs'
  }
);

systemLogSchema.index({ action: 1, createdAt: -1 }, { name: 'idx_systemlogs_action_time' });
systemLogSchema.index({ actorUserId: 1, createdAt: -1 }, { name: 'idx_systemlogs_actor' });

module.exports = mongoose.model('SystemLog', systemLogSchema);
