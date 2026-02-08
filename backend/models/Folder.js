const mongoose = require('mongoose');

const DocumentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    size: { type: String, required: true },
    updatedAt: { type: String, required: true },
    extractedText: { type: String },
    analysis: {
      flagged: [{ term: String, context: String }],
      suggestions: [{ original: String, rewrite: String }],
      estimatedImpact: Number,
    },
  },
  { _id: true }
);

const FolderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    documents: [DocumentSchema],
  },
  { timestamps: true }
);

FolderSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Folder', FolderSchema);
