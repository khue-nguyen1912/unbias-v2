import { useState } from 'react';
import { pdfAPI, BiasedTerm } from '../services/api';
import { toast } from 'sonner';
import { FileText, Upload, AlertCircle, TrendingDown } from 'lucide-react';

export function PDFAnalyzer() {
  const [file, setFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = (selectedFile: File) => {
    if (selectedFile.type !== 'application/pdf') {
      toast.error('Please upload a PDF file');
      return;
    }
    setFile(selectedFile);
    setAnalysis(null);
  };

  const handleAnalyze = async () => {
    if (!file) {
      toast.error('Please select a PDF file first');
      return;
    }

    setIsAnalyzing(true);
    try {
      const result = await pdfAPI.analyzePDF(file);
      setAnalysis(result);
      
      if (result.biasCount === 0) {
        toast.success('No biased terms found! This review looks fair.');
      } else {
        toast.warning(`Found ${result.biasCount} biased terms`);
      }
    } catch (error: any) {
      toast.error(error.message || 'Failed to analyze PDF');
      console.error('Analysis error:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50/30 via-pink-50/30 to-purple-50/30 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            Performance Review Bias Detector
          </h1>
          <p className="text-gray-600">
            Upload your performance review to detect biased language and see potential salary impact
          </p>
        </div>

        {/* Upload Section */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-6">
          <div
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
              dragActive
                ? 'border-pink-500 bg-pink-50'
                : 'border-gray-300 hover:border-pink-400'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <input
              type="file"
              id="file-upload"
              className="hidden"
              accept=".pdf"
              onChange={handleChange}
            />
            
            <FileText className="w-16 h-16 mx-auto mb-4 text-gray-400" />
            
            {file ? (
              <div className="mb-4">
                <p className="text-lg font-semibold text-gray-900">{file.name}</p>
                <p className="text-sm text-gray-500">{(file.size / 1024).toFixed(2)} KB</p>
              </div>
            ) : (
              <div className="mb-4">
                <p className="text-lg font-semibold text-gray-900 mb-2">
                  Drop your PDF here or click to browse
                </p>
                <p className="text-sm text-gray-500">
                  Upload your performance review PDF
                </p>
              </div>
            )}

            <label
              htmlFor="file-upload"
              className="inline-flex items-center gap-2 px-6 py-3 bg-pink-500 text-white rounded-lg font-medium hover:bg-pink-600 cursor-pointer transition-colors"
            >
              <Upload className="w-5 h-5" />
              {file ? 'Choose Different File' : 'Choose File'}
            </label>
          </div>

          {file && (
            <div className="mt-6 text-center">
              <button
                onClick={handleAnalyze}
                disabled={isAnalyzing}
                className="px-8 py-3 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-lg font-semibold hover:from-pink-600 hover:to-purple-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl"
              >
                {isAnalyzing ? 'Analyzing...' : 'Analyze for Bias'}
              </button>
            </div>
          )}
        </div>

        {/* Results Section */}
        {analysis && (
          <div className="space-y-6">
            {/* Summary Card */}
            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Analysis Results</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-gradient-to-br from-pink-50 to-purple-50 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <AlertCircle className="w-6 h-6 text-pink-500" />
                    <h3 className="font-semibold text-gray-700">Biased Terms</h3>
                  </div>
                  <p className="text-4xl font-bold text-gray-900">{analysis.biasCount}</p>
                </div>

                <div className="bg-gradient-to-br from-red-50 to-orange-50 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <TrendingDown className="w-6 h-6 text-red-500" />
                    <h3 className="font-semibold text-gray-700">Potential Impact</h3>
                  </div>
                  <p className="text-4xl font-bold text-gray-900">
                    ${analysis.totalImpact.toLocaleString()}
                  </p>
                </div>

                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <FileText className="w-6 h-6 text-blue-500" />
                    <h3 className="font-semibold text-gray-700">Review Length</h3>
                  </div>
                  <p className="text-4xl font-bold text-gray-900">
                    {analysis.originalText.split(' ').length}
                  </p>
                  <p className="text-sm text-gray-500">words</p>
                </div>
              </div>
            </div>

            {/* Flagged Terms */}
            {analysis.flaggedTerms.length > 0 && (
              <div className="bg-white rounded-2xl shadow-lg p-8">
                <h2 className="text-2xl font-bold text-gray-900 mb-6">Flagged Terms</h2>
                
                <div className="space-y-4">
                  {analysis.flaggedTerms.map((term: BiasedTerm, index: number) => (
                    <div
                      key={index}
                      className="border border-gray-200 rounded-xl p-6 hover:border-pink-300 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <span className="inline-block px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-semibold mb-2">
                            "{term.term}"
                          </span>
                          <p className="text-sm text-gray-500">
                            Found {term.count || 1} time{(term.count || 1) > 1 ? 's' : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-2xl font-bold text-red-600">
                            ${(term.impact ?? 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-gray-500">impact</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex-shrink-0 w-20">
                          <span className="text-xs text-gray-500">Severity:</span>
                        </div>
                        <div className="flex-1 bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-gradient-to-r from-yellow-400 to-red-500 h-2 rounded-full"
                            style={{ width: `${term.severity * 10}%` }}
                          />
                        </div>
                        <span className="text-sm font-semibold text-gray-700">
                          {term.severity}/10
                        </span>
                      </div>

                      <div className="mt-4 p-4 bg-green-50 rounded-lg">
                        <p className="text-sm text-gray-600 mb-1">
                          <strong>Suggested Alternative:</strong>
                        </p>
                        <p className="text-green-700 font-medium">{term.suggestion}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Original Text Preview */}
            <div className="bg-white rounded-2xl shadow-lg p-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Review Text</h2>
              <div className="bg-gray-50 rounded-xl p-6 max-h-96 overflow-y-auto">
                <p className="text-gray-700 whitespace-pre-wrap font-mono text-sm">
                  {analysis.originalText}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}