const mongoose = require('mongoose');

const RewriteEventSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  analysisId: { type: String, required: true, index: true },
  term: { type: String, required: true },
  biasCategory: { type: String, default: 'implicit_bias' },
  severity: { type: Number, required: true },
  detectionSource: { type: String, enum: ['gemini', 'lexicon'], default: 'gemini' },
  status: { type: String, enum: ['accepted', 'edited', 'rejected'], required: true },
  finalText: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('RewriteEvent', RewriteEventSchema);
