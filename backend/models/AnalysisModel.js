const mongoose = require('mongoose');

const BiasedTermSchema = new mongoose.Schema({
  term: { type: String, required: true },
  category: { type: String, default: 'implicit_bias' },
  severity: { type: Number, required: true },
  suggestion: { type: String },
  rationale: { type: String, default: '' },
  detectionSource: { type: String, enum: ['gemini', 'lexicon'], default: 'gemini' },
  impact: { type: Number, default: 0 },
  count: { type: Number, default: 1 },
  positions: {
    type: [
      new mongoose.Schema(
        {
          start: Number,
          end: Number,
          ocr: { type: Boolean, default: false },
          page: Number,
          bbox: { x0: Number, y0: Number, x1: Number, y1: Number },
        },
        { _id: false }
      ),
    ],
    default: [],
  },
});

const AnalysisSchema = new mongoose.Schema({
  userId: { type: String, required: false, index: true },
  originalText: { type: String },
  flaggedTerms: { type: [BiasedTermSchema], default: [] },
  totalImpact: { type: Number, default: 0 },
  biasCount: { type: Number, default: 0 },
  department: { type: String, required: false },
  managerId: { type: String, required: false },
  subjectGender: { type: String, enum: ['female', 'male', 'nonbinary', 'unknown'], default: 'unknown' },
  neutralizedText: { type: String, required: false },
  baseSalary: { type: Number, default: 110000 },
  predictedPenaltyPercent: { type: Number, required: false },
  annualWageGapAtRisk: { type: Number, default: 0 },
  predictedFutureValueLoss: { type: Number, required: false },
  suggestedSalaryBand: { type: Object, required: false },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Analysis', AnalysisSchema);