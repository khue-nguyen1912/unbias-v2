import { useState } from 'react';
import { pdfAPI, BiasedTerm } from '../services/api';
import { toast } from 'sonner';
import { FileText, Upload, AlertCircle, TrendingDown } from 'lucide-react';

export function PDFAnalyzer() {
  const [file, setFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [selectedTermIndex, setSelectedTermIndex] = useState<number | null>(null);
  const [termComments, setTermComments] = useState<Record<string, string>>({});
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

              {/* Quick debug summary: helps verify what payload shape `analysis` has */}
              <div className="mb-4 p-3 bg-gray-50 border rounded text-xs text-gray-600">
                <div className="font-semibold text-gray-700 mb-1">Debug (analysis payload)</div>
                <pre className="whitespace-pre-wrap text-xs">{JSON.stringify({ hasFlaggedTerms: !!analysis.flaggedTerms, flaggedTermsLength: (analysis.flaggedTerms || []).length, biasCount: analysis.biasCount, totalImpact: analysis.totalImpact }, null, 2)}</pre>
              </div>
              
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
                    <h3 className="font-semibold text-gray-700">Annual compensation / salary disparity</h3>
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
                          <button
                            type="button"
                            onClick={() => {
                              console.log('[unbias][ui] term pill clicked', { term: term.term, index });
                              try { toast.info(`Toggled notes for ${term.term}`); } catch (e) {}
                              // use functional update to avoid stale closure issues
                              setSelectedTermIndex((prev) => (prev === index ? null : index));
                            }}
                            aria-pressed={selectedTermIndex === index}
                            tabIndex={0}
                            className="inline-block px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-semibold mb-2 hover:bg-red-200"
                          >
                            {`"${term.term}"`}
                          </button>
                          <p className="text-sm text-gray-500">
                            Found {term.count || 1} time{(term.count || 1) > 1 ? 's' : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-2xl font-bold text-red-600">
                            ${(term.impact ?? 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-gray-500">annual disparity</p>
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

                      {/* Click-to-open suggestions/comments */}
                      {selectedTermIndex === index && (
                        <div className="mt-4 p-4 bg-white border border-gray-100 rounded-lg">
                          <p className="text-sm text-gray-600 mb-2"><strong>Notes / Comments</strong></p>
                          <textarea
                            value={termComments[term.term] || ''}
                            onChange={(e) => {
                              console.log('[unbias][ui] note changed', { term: term.term, value: e.target.value });
                              setTermComments({ ...termComments, [term.term]: e.target.value });
                            }}
                            placeholder="Add reviewer notes or suggested rewrite..."
                            className="w-full border border-gray-200 rounded-md p-2 text-sm mb-2"
                            rows={3}
                          />
                          <div className="flex items-center justify-between">
                            <div className="text-sm text-gray-500">You can save notes locally for this session.</div>
                            <div>
                              <button
                                type="button"
                                onClick={() => toast.success('Note saved')}
                                className="px-3 py-1 bg-pink-500 text-white rounded-md text-sm mr-2"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedTermIndex(null)}
                                className="px-3 py-1 bg-gray-200 text-gray-700 rounded-md text-sm"
                              >
                                Close
                              </button>
                            </div>
                          </div>
                          {termComments[term.term] && (
                            <div className="mt-3 text-sm text-gray-700">
                              <strong>Saved note:</strong>
                              <p className="mt-1 whitespace-pre-wrap font-mono text-sm bg-gray-50 p-2 rounded">{termComments[term.term]}</p>
                            </div>
                          )}
                        </div>
                      )}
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

// Floating debug overlay (rendered outside of normal card layout so it's
// always visible during development). This helps when other styles/pages
// obscure the in-card debug boxes.
export function PDFAnalyzerDebugOverlay({ analysis, selectedTermIndex, termComments }: { analysis: any; selectedTermIndex: number | null; termComments: Record<string,string> }) {
  return (
    <div id="unbias-debug-overlay" style={{ position: 'fixed', right: 16, bottom: 16, width: 360, maxHeight: '50vh', overflow: 'auto', zIndex: 9999, background: 'rgba(255,255,255,0.96)', border: '1px solid rgba(0,0,0,0.08)', padding: 10, borderRadius: 8, boxShadow: '0 6px 24px rgba(0,0,0,0.12)' }}>
      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>unbias debug</div>
      <div style={{ fontSize: 11, color: '#444' }}>
        <div style={{ marginBottom: 6 }}><strong>hasFlaggedTerms:</strong> {(analysis && !!analysis.flaggedTerms) ? 'true' : 'false'}</div>
        <div style={{ marginBottom: 6 }}><strong>flaggedTermsLength:</strong> {(analysis && (analysis.flaggedTerms || []).length) || 0}</div>
        <div style={{ marginBottom: 6 }}><strong>biasCount:</strong> {analysis?.biasCount ?? 'n/a'}</div>
        <div style={{ marginBottom: 8 }}><strong>totalImpact:</strong> {analysis?.totalImpact ?? 'n/a'}</div>
        <details style={{ fontSize: 11 }}>
          <summary style={{ cursor: 'pointer' }}>Full state (click to expand)</summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 10, marginTop: 8 }}>{JSON.stringify({ analysis: analysis || null, selectedTermIndex, termComments }, null, 2)}</pre>
        </details>
      </div>
    </div>
  );
}