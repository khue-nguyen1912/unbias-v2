const mongoose = require('mongoose');

const BiasedTermSchema = new mongoose.Schema({
  term: { type: String, required: true },
  severity: { type: Number, required: true },
  suggestion: { type: String },
  impact: { type: Number, default: 0 },
  count: { type: Number, default: 1 },
});

const AnalysisSchema = new mongoose.Schema({
  userId: { type: String, required: false },
  originalText: { type: String },
  flaggedTerms: { type: [BiasedTermSchema], default: [] },
  totalImpact: { type: Number, default: 0 },
  biasCount: { type: Number, default: 0 },
  // Optional metadata for portfolio/departmental analysis
  department: { type: String, required: false },
  managerId: { type: String, required: false },
  subjectGender: { type: String, enum: ['female', 'male', 'nonbinary', 'unknown'], default: 'unknown' },
  neutralizedText: { type: String, required: false },
  predictedPenaltyPercent: { type: Number, required: false },
  predictedFutureValueLoss: { type: Number, required: false },
  suggestedSalaryBand: { type: Object, required: false },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Analysis', AnalysisSchema);
