import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from './ui/button';
import { jsPDF } from 'jspdf';
import { User, documentsAPI, pdfAPI } from '../services/api';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';
import { StoredDocument, StoredFolder } from '../types/documents';
import { toast } from 'sonner';
import {
  computeTwoLayerRisk,
  DEFAULT_RISK_ASSUMPTIONS,
  RiskAssumptions,
} from '../utils/financialRisk';

interface HomeProps {
  user: User;
  onLogout?: () => void;
  onOpenDocuments?: () => void;
  openDocument?: StoredDocument | null;
}

type FlaggedItem = {
  term: string;
  context: string;
  severity?: number;
};

type AnalysisResult = {
  flagged: FlaggedItem[];
  suggestions: { original: string; rewrite: string }[];
  estimatedImpact: number;
  weightedSeverityScore?: number;
};

const TERM_SEVERITY: Record<string, number> = {
  aggressive: 4,
  emotional: 5,
  difficult: 4,
  abrasive: 4,
  passive: 3,
  bossy: 4,
  'bossy and pushy': 5,
  'emotional connection': 3,
  'nurturing role': 4,
};

const normalizePhrase = (str: string) =>
  str.replace(/\s+/g, ' ').replace(/[’‘]/g, "'").trim().toLowerCase();

const buildPhrasePattern = (term: string) =>
  term
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/['’‘]/g, "['’‘]")
    .replace(/\s+/g, '\\s+');

const getSeverity = (item: FlaggedItem) =>
  typeof item.severity === 'number' && item.severity > 0
    ? item.severity
    : TERM_SEVERITY[normalizePhrase(item.term)] ?? 3;

const countOccurrences = (text: string, term: string) => {
  if (!text || !term.trim()) return 0;
  const re = new RegExp(buildPhrasePattern(term), 'gi');
  return (text.match(re) || []).length;
};

export default function Home({ user, onLogout, onOpenDocuments, openDocument }: HomeProps) {
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewHistory, setReviewHistory] = useState<string[]>([]);

  const [selectedDoc, setSelectedDoc] = useState<StoredDocument | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTerm, setActiveTerm] = useState<string | null>(null);

  const [riskLayer, setRiskLayer] = useState<'individual' | 'company'>('individual');
  const [salaryInput, setSalaryInput] = useState<number>(120000);
  const [marketReturnInput, setMarketReturnInput] = useState<number>(5);
  const [chartYears, setChartYears] = useState<number>(7);
  const [chartShowBaseline, setChartShowBaseline] = useState<boolean>(true);
  const [chartShowBiased, setChartShowBiased] = useState<boolean>(true);

  const [assumptions, setAssumptions] = useState<RiskAssumptions>({
    ...DEFAULT_RISK_ASSUMPTIONS,
    baseSalary: 120000,
    horizonYears: 7,
    baselineGrowthRate: 0.05,
  });

  useEffect(() => {
    setAssumptions((prev) => ({
      ...prev,
      baseSalary: salaryInput,
      horizonYears: chartYears,
      baselineGrowthRate: marketReturnInput / 100,
    }));
  }, [salaryInput, chartYears, marketReturnInput]);

  // Dynamic severity sum updates automatically as biased terms are replaced in reviewText
  const currentSeveritySum = useMemo(() => {
    if (!analysis?.flagged?.length || !reviewText) return 0;
    return analysis.flagged.reduce(
      (sum, item) => sum + getSeverity(item) * countOccurrences(reviewText, item.term),
      0
    );
  }, [analysis?.flagged, reviewText]);

  const twoLayerRisk = useMemo(
    () => computeTwoLayerRisk(analysis ? currentSeveritySum : null, assumptions),
    [analysis, currentSeveritySum, assumptions]
  );

  useEffect(() => {
    if (!openDocument) return;
    setSelectedDoc(openDocument);
    setFile(null);
    const text = openDocument.extractedText || '';
    setExtractedText(text);
    setReviewText(text);
    setReviewHistory([]);

    if (openDocument.analysis) {
      const docAnalysis: any = openDocument.analysis;
      setAnalysis({
        flagged: (docAnalysis.flagged || []).map((f: any) => ({
          term: String(f.term || ''),
          context: f.context || '',
          severity: f.severity,
        })),
        suggestions: docAnalysis.suggestions || [],
        estimatedImpact: docAnalysis.estimatedImpact || 0,
      });
    } else {
      setAnalysis(null);
    }

    if (openDocument.finance) {
      const f = openDocument.finance;
      if (typeof f.salaryInput === 'number') setSalaryInput(f.salaryInput);
      if (typeof f.marketReturnInput === 'number') setMarketReturnInput(f.marketReturnInput);
      if (typeof f.chartYears === 'number') setChartYears(f.chartYears);
      setChartShowBaseline(f.chartShowBaseline ?? true);
      setChartShowBiased(f.chartShowBiased ?? true);
    }
  }, [openDocument]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) {
      setSelectedDoc(null);
      setFile(f);
    }
  };

  const onSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setSelectedDoc(null);
      setFile(f);
    }
  };

  const clear = () => {
    setFile(null);
    setAnalysis(null);
    setExtractedText('');
    setReviewText('');
    setReviewHistory([]);
    setSelectedDoc(null);
    setActiveTerm(null);
  };

  const runAnalysis = async () => {
    if (!file) return;
    setAnalyzing(true);
    try {
      const result: any = await pdfAPI.analyzePDF(file, {
        salary: salaryInput,
        years: chartYears,
        marketReturn: marketReturnInput / 100,
      });
      const server = result?._server;
      const originalText = server?.originalText || result?.originalText || '';
      const rawFlagged = server?.flaggedTerms || result?.flaggedTerms || [];

      setExtractedText(originalText);
      setReviewText(originalText);
      setReviewHistory([]);

      const flagged: FlaggedItem[] = rawFlagged.map((t: any) => ({
        term: String(t.term || ''),
        context: String(t.context || ''),
        severity: typeof t.severity === 'number' ? t.severity : undefined,
      }));

      const suggestions = rawFlagged.map((t: any) => ({
        original: String(t.term || ''),
        rewrite: String(
          t.suggestion ||
            t.replacement ||
            t.rewrite ||
            `Replace "${t.term}" with specific, observable performance evidence`
        ),
      }));

      setAnalysis({
        flagged,
        suggestions,
        estimatedImpact: Number(server?.totalImpact ?? result?.totalImpact ?? 0),
        weightedSeverityScore: server?.weightedSeverityScore ?? result?.weightedSeverityScore,
      });
      setActiveTerm(null);
    } catch (err: any) {
      toast.error(err?.message || 'PDF analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const suggestionByTerm = useMemo(() => {
    return (analysis?.suggestions || []).reduce<Record<string, string>>((acc, s) => {
      acc[normalizePhrase(s.original)] = s.rewrite;
      return acc;
    }, {});
  }, [analysis?.suggestions]);

  const applySuggestion = (term: string) => {
    if (!reviewText) return;
    const normKey = normalizePhrase(term);
    const suggestion =
      suggestionByTerm[normKey] ||
      `Replace "${term}" with specific, observable performance evidence`;
    const re = new RegExp(buildPhrasePattern(term), 'gi');
    const next = reviewText.replace(re, suggestion);
    setReviewHistory((h) => [...h.slice(-9), reviewText]);
    setReviewText(next);
    setActiveTerm(null);
  };

  const undoLastChange = () => {
    setReviewHistory((h) => {
      if (!h.length) return h;
      const last = h[h.length - 1];
      setReviewText(last);
      setActiveTerm(null);
      return h.slice(0, -1);
    });
  };

  const renderHighlightedText = (
    text: string,
    terms: string[],
    lookup: Record<string, string>
  ) => {
    const uniqueSorted = Array.from(new Set(terms.filter((t) => t && t.trim()))).sort(
      (a, b) => b.length - a.length
    );
    if (!uniqueSorted.length) return <>{text}</>;

    const re = new RegExp(`(${uniqueSorted.map(buildPhrasePattern).join('|')})`, 'gi');
    const parts = text.split(re);

    return (
      <>
        {parts.map((part, i) => {
          if (!part) return null;
          const normPart = normalizePhrase(part);
          const matched = uniqueSorted.find((t) => normalizePhrase(t) === normPart);
          if (matched) {
            const suggestion =
              lookup[normPart] || `Replace "${matched}" with objective, measurable impact`;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setActiveTerm(matched)}
                className="inline px-1 rounded bg-yellow-100 text-yellow-900 hover:bg-yellow-200 border border-yellow-300 transition-colors"
                title={suggestion}
              >
                {part}
              </button>
            );
          }
          return <span key={i}>{part}</span>;
        })}
      </>
    );
  };

  const handleExportSummary = () => {
    if (!file && !selectedDoc) {
      window.alert('Cannot export empty file results');
      return;
    }
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const margin = 48;
    let y = 64;

    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.text('Unbias FP&A & Compensation Risk Summary', margin, y);

    y += 26;
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.text(
      `Risk Tier: ${twoLayerRisk.riskTier} (Score ${twoLayerRisk.weightedSeverityScore}) | Locked Bias Penalty: ${twoLayerRisk.lockedBiasPenaltyPct.toFixed(1)}%`,
      margin,
      y
    );

    y += 24;
    doc.setFont('times', 'bold');
    doc.text('Flagged Terms', margin, y);
    y += 16;
    doc.setFont('times', 'normal');
    const flaggedTerms = analysis?.flagged || [];
    if (!flaggedTerms.length) {
      doc.text('No flagged terms found.', margin, y);
      y += 16;
    } else {
      flaggedTerms.slice(0, 12).forEach((item) => {
        doc.text(`- ${item.term}`, margin, y);
        y += 15;
      });
    }

    y += 18;
    doc.setFont('times', 'bold');
    doc.text(`Individual Impact (${chartYears}-Year Horizon)`, margin, y);
    y += 16;
    doc.setFont('times', 'normal');
    doc.text(`Annual Merit Compression: -$${twoLayerRisk.individual.annualWageGap.toLocaleString()}/yr`, margin, y);
    y += 15;
    doc.text(
      `Promotion Velocity Drag: ${twoLayerRisk.individual.promotionDelayYears.toFixed(2)} yrs (-$${twoLayerRisk.individual.promotionDragCost.toLocaleString()})`,
      margin,
      y
    );
    y += 15;
    doc.text(
      `Cumulative NPV Wealth Loss: -$${twoLayerRisk.individual.cumulativeNpvLoss.toLocaleString()}`,
      margin,
      y
    );
    y += 15;
    doc.text(
      `Baseline End: $${twoLayerRisk.individual.baselineEndSalary.toLocaleString()} | Bias End: $${twoLayerRisk.individual.biasEndSalary.toLocaleString()} | Gap: -$${twoLayerRisk.individual.endYearGap.toLocaleString()}`,
      margin,
      y
    );

    y += 24;
    doc.setFont('times', 'bold');
    doc.text(`Company FP&A Risk (${assumptions.cohortSize}-Seat Cohort)`, margin, y);
    y += 16;
    doc.setFont('times', 'normal');
    doc.text(
      `Expected Attrition Cost (Per Seat): $${twoLayerRisk.company.expectedTurnoverCostPerSeat.toLocaleString()} (+${(twoLayerRisk.company.incrementalAttritionProb * 100).toFixed(1)}% exit risk)`,
      margin,
      y
    );
    y += 15;
    doc.text(
      `Cohort Annualized Bias Tax: $${twoLayerRisk.company.cohortAnnualizedExposure.toLocaleString()}/yr`,
      margin,
      y
    );
    y += 15;
    doc.text(`Governance Action: ${twoLayerRisk.company.calibrationAction}`, margin, y);

    doc.save('unbias-summary.pdf');
  };

  const handleSaveDocument = async () => {
    if (!file) {
      window.alert('Upload a PDF before saving.');
      return;
    }

    const folders = await documentsAPI.listFolders();
    const folderHint = folders.length
      ? `Existing folders: ${folders.map((f) => f.name).join(', ')}`
      : 'No folders yet. Create one now.';
    const targetName = window.prompt(`Save to which folder? ${folderHint}`);

    if (!targetName || !targetName.trim()) return;

    const trimmedName = targetName.trim();
    const existingFolder = folders.find((f) => f.name.toLowerCase() === trimmedName.toLowerCase());
    const targetFolder: StoredFolder = existingFolder
      ? existingFolder
      : await documentsAPI.createFolder(trimmedName);

    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const newDoc: StoredDocument = {
      id: `doc-${Date.now()}`,
      name: file.name,
      updatedAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      size: `${sizeKb} KB`,
      extractedText: extractedText || undefined,
      analysis: analysis
        ? ({
            flagged: analysis.flagged,
            suggestions: analysis.suggestions,
            estimatedImpact: analysis.estimatedImpact,
            penaltyPercent: twoLayerRisk.lockedBiasPenaltyPct / 100,
            annualSalaryDiff: twoLayerRisk.individual.annualWageGap,
            futureValueLoss: twoLayerRisk.individual.cumulativeNpvLoss,
          } as any)
        : undefined,
      finance: {
        salaryInput,
        yearsInput: chartYears,
        marketReturnInput,
        chartYears,
        chartShowBaseline,
        chartShowBiased,
      },
    };

    targetFolder.documents = [newDoc, ...targetFolder.documents];
    await documentsAPI.saveDocument(targetFolder.id, newDoc);
    window.alert(`Saved to ${targetFolder.name}.`);
  };

  const hasDocument = Boolean(file || selectedDoc);
  const selectedName = file?.name || selectedDoc?.name || '';
  const canAnalyze = Boolean(file);

  const chartPoints = twoLayerRisk.individual.trajectory;
  const maxChartSalary = Math.max(1, ...chartPoints.map((p) => p.baseline));
  const baselinePolyline = chartPoints
    .map((p, idx) => {
      const x = 30 + (idx / Math.max(1, chartPoints.length - 1)) * 270;
      const y = 110 - (p.baseline / maxChartSalary) * 90;
      return `${x},${y}`;
    })
    .join(' ');
  const biasedPolyline = chartPoints
    .map((p, idx) => {
      const x = 30 + (idx / Math.max(1, chartPoints.length - 1)) * 270;
      const y = 110 - (p.biasAdjusted / maxChartSalary) * 90;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl">
            <img src={butterflyLogo} alt="Unbias logo" className="h-7 w-7 object-contain" />
          </div>
          <div className="text-xl font-serif">unbias.</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="inline-flex items-center gap-3 px-3 py-1 rounded-full bg-transparent"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary to-purple-300 text-white flex items-center justify-center font-semibold">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="text-sm">{user?.name ?? 'My Account'}</div>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded shadow p-2 border border-gray-100 z-20">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDocuments && onOpenDocuments();
                  }}
                  className="w-full text-left px-2 py-2 text-sm"
                >
                  My Documents
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout && onLogout();
                  }}
                  className="w-full text-left px-2 py-2 text-sm text-destructive"
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-12">
        <div className="flex flex-wrap gap-3 mb-4">
          <Button variant="outline" className="rounded-2xl text-base" onClick={handleExportSummary}>
            Export Summary
          </Button>
          <Button variant="outline" className="rounded-2xl text-base" onClick={handleSaveDocument}>
            Save Document
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left: Document Viewer + Salary Trajectory */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-3xl bg-white/95 p-6 shadow-sm border border-pink-50 min-h-[460px]">
              {!hasDocument ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={onDrop}
                  className="h-[410px] border-2 border-dashed border-gray-100 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-gray-50 transition"
                  onClick={() => inputRef.current?.click()}
                >
                  <div className="text-sm text-muted-foreground">Upload a PDF for review</div>
                  <svg
                    className="w-14 h-14 text-pink-400 my-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M12 3v12"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M8.5 7.5L12 3l3.5 4.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <rect
                      x="3"
                      y="15"
                      width="18"
                      height="6"
                      rx="2"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <p className="text-sm text-muted-foreground">Click or drag and drop a PDF</p>
                  <input
                    ref={inputRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={onSelect}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-4 h-full">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium">Selected document</div>
                      <div className="text-sm text-muted-foreground">{selectedName}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={clear}>
                        Clear
                      </Button>
                      {canAnalyze ? (
                        <Button onClick={runAnalysis} disabled={analyzing}>
                          {analyzing ? 'Analyzing...' : 'Analyze'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground self-center">
                          Saved document
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative flex-1 min-h-[300px] overflow-auto rounded-2xl border border-gray-100 bg-white/80 p-4 text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                    {reviewText ? (
                      renderHighlightedText(
                        reviewText,
                        analysis?.flagged.map((f) => f.term) || [],
                        suggestionByTerm
                      )
                    ) : canAnalyze ? (
                      <span className="text-muted-foreground">
                        Run Analyze to extract text from this PDF.
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        This saved document has no extracted text.
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute bottom-2 right-2 h-7 px-3 text-xs"
                      disabled={!reviewHistory.length}
                      onClick={undoLastChange}
                    >
                      Undo
                    </Button>
                  </div>

                  {activeTerm && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                      <div className="font-semibold">Suggestion for “{activeTerm}”</div>
                      <div className="text-sm mt-0.5">
                        {suggestionByTerm[normalizePhrase(activeTerm)] ||
                          `Replace "${activeTerm}" with specific, observable performance evidence.`}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Button size="sm" onClick={() => applySuggestion(activeTerm)}>
                          Replace in text
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setActiveTerm(null)}>
                          Close
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!reviewHistory.length}
                          onClick={undoLastChange}
                        >
                          Undo
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Salary Trajectory Card (Locked Bias Penalty + Dynamic Horizon) */}
            <div className="rounded-3xl bg-white/90 p-5 shadow-sm border border-gray-100">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Salary trajectory
                  </div>
                  <div className="text-sm text-foreground">
                    Baseline vs bias-affected projections
                  </div>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      className="h-3 w-3"
                      checked={chartShowBaseline}
                      onChange={(e) => setChartShowBaseline(e.target.checked)}
                    />
                    Baseline
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      className="h-3 w-3"
                      checked={chartShowBiased}
                      onChange={(e) => setChartShowBiased(e.target.checked)}
                    />
                    Bias-affected
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-muted-foreground mb-3 items-center">
                <label className="flex flex-col gap-1">
                  <span>Projection horizon: {chartYears} yrs</span>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    value={chartYears}
                    onChange={(e) => setChartYears(Number(e.target.value))}
                    className="accent-neutral-500"
                  />
                </label>

                <div className="flex items-center justify-between rounded-xl border border-purple-100 bg-purple-50/50 px-3 py-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Detected Bias Penalty (Locked)
                    </div>
                    <div className="text-xs font-semibold text-foreground">
                      {twoLayerRisk.hasAnalysis
                        ? `${twoLayerRisk.lockedBiasPenaltyPct.toFixed(1)}% · Score ${twoLayerRisk.weightedSeverityScore}`
                        : 'Awaiting document analysis'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      !twoLayerRisk.hasAnalysis
                        ? 'bg-gray-100 text-gray-500'
                        : twoLayerRisk.riskTier === 'Low'
                        ? 'bg-emerald-100 text-emerald-700'
                        : twoLayerRisk.riskTier === 'Moderate'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {twoLayerRisk.hasAnalysis ? `${twoLayerRisk.riskTier} Risk` : 'Idle'}
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-100 p-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
                  <div>
                    <svg
                      className="h-36 w-full"
                      viewBox="0 0 320 160"
                      role="img"
                      aria-label="Salary trajectory with and without bias"
                    >
                      <line x1="30" y1="120" x2="300" y2="120" stroke="#e5e7eb" strokeWidth="1" />
                      <line x1="30" y1="30" x2="30" y2="120" stroke="#e5e7eb" strokeWidth="1" />
                      {chartShowBaseline && (
                        <polyline
                          fill="none"
                          stroke="#c89ab8"
                          strokeWidth="3"
                          strokeLinecap="round"
                          points={baselinePolyline}
                        />
                      )}
                      {chartShowBiased && (
                        <polyline
                          fill="none"
                          stroke="#e3a3c1"
                          strokeWidth="3"
                          strokeLinecap="round"
                          points={biasedPolyline}
                        />
                      )}
                      <text x="165" y="144" textAnchor="middle" className="fill-gray-500 text-[10px]">
                        Years
                      </text>
                      <text
                        x="12"
                        y="75"
                        textAnchor="middle"
                        transform="rotate(-90 12 75)"
                        className="fill-gray-500 text-[10px]"
                      >
                        Salary
                      </text>
                      <text x="30" y="132" textAnchor="middle" className="fill-gray-400 text-[10px]">
                        0
                      </text>
                      <text x="300" y="132" textAnchor="middle" className="fill-gray-400 text-[10px]">
                        {chartYears} yrs
                      </text>
                    </svg>

                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                      {chartShowBaseline && (
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: '#c89ab8' }}
                          ></span>
                          Baseline progression
                        </span>
                      )}
                      {chartShowBiased && (
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: '#e3a3c1' }}
                          ></span>
                          Bias-affected progression
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 space-y-2.5">
                    <div className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                      At a glance ({chartYears} yrs)
                    </div>
                    <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Baseline end</span>
                      <span>${twoLayerRisk.individual.baselineEndSalary.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Bias end</span>
                      <span>${twoLayerRisk.individual.biasEndSalary.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>End-year gap</span>
                      <span className="font-semibold text-rose-500">
                        -${twoLayerRisk.individual.endYearGap.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-gray-200/70">
                      <span>Cumulative NPV loss</span>
                      <span className="font-semibold text-foreground">
                        {twoLayerRisk.hasAnalysis
                          ? `-$${twoLayerRisk.individual.cumulativeNpvLoss.toLocaleString()}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Flagged Terms + Two-Layer Finance Impact Tracker */}
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100">
              <div className="text-sm font-medium mb-2">Analysis results</div>
              {!analysis && (
                <p className="text-sm text-muted-foreground">
                  No analysis yet. Upload a PDF and click Analyze.
                </p>
              )}

              {analysis && (
                <div>
                  <div className="text-sm font-medium mb-2">Flagged terms</div>
                  {analysis.flagged.length ? (
                    <div className="flex flex-wrap gap-2">
                      {analysis.flagged.map((f, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveTerm(f.term)}
                          className="px-3 py-1 rounded-full border text-xs bg-yellow-50 hover:bg-yellow-100 border-yellow-200 text-yellow-900 transition"
                        >
                          {f.term}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No flagged terms found.</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-lg font-semibold text-foreground">Finance impact tracker</div>
                  <div className="text-xs text-muted-foreground">
                    Two-layer FP&A & compensation risk model
                  </div>
                </div>

                <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setRiskLayer('individual')}
                    className={`px-3 py-1 rounded-lg transition ${
                      riskLayer === 'individual'
                        ? 'bg-white text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Individual
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiskLayer('company')}
                    className={`px-3 py-1 rounded-lg transition ${
                      riskLayer === 'company'
                        ? 'bg-white text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Company FP&A
                  </button>
                </div>
              </div>

              {/* Dynamic Financial Context Strip */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-gray-100 bg-gray-50/70 p-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Base Salary ($)</span>
                  <input
                    type="number"
                    min={20000}
                    step={5000}
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(Math.max(0, Number(e.target.value)))}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-foreground"
                  />
                </label>

                {riskLayer === 'individual' ? (
                  <label className="flex flex-col gap-1">
                    <span className="text-muted-foreground">Merit Growth (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={marketReturnInput}
                      onChange={(e) => setMarketReturnInput(Math.max(0, Number(e.target.value)))}
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-foreground"
                    />
                  </label>
                ) : (
                  <label className="flex flex-col gap-1">
                    <span className="text-muted-foreground">Cohort Headcount (N)</span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={assumptions.cohortSize}
                      onChange={(e) =>
                        setAssumptions((prev) => ({
                          ...prev,
                          cohortSize: Math.max(1, Number(e.target.value)),
                        }))
                      }
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 font-medium text-foreground"
                    />
                  </label>
                )}

                {riskLayer === 'company' && (
                  <div className="col-span-2 flex items-center justify-between pt-1">
                    <span className="text-muted-foreground">Replacement Multiple</span>
                    <div className="flex gap-1">
                      {[
                        { label: 'Junior 0.5x', val: 0.5 },
                        { label: 'Mid 1.0x', val: 1.0 },
                        { label: 'Senior 1.5x', val: 1.5 },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            setAssumptions((prev) => ({ ...prev, replacementMultiplier: opt.val }))
                          }
                          className={`px-2 py-1 rounded-md border text-[11px] ${
                            assumptions.replacementMultiplier === opt.val
                              ? 'border-primary bg-primary/10 text-primary font-semibold'
                              : 'border-gray-200 bg-white text-muted-foreground'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {riskLayer === 'individual' ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        Annual Merit Compression
                      </span>
                      <span className="text-sm font-bold text-rose-500">
                        {twoLayerRisk.hasAnalysis
                          ? `-$${twoLayerRisk.individual.annualWageGap.toLocaleString()}/yr`
                          : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {twoLayerRisk.hasAnalysis
                        ? `Year-1 salary suppression driven by a locked ${twoLayerRisk.lockedBiasPenaltyPct.toFixed(1)}% bias penalty.`
                        : 'Analyze a review to compute annual compensation compression.'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        Promotion Velocity Drag
                      </span>
                      <span className="text-sm font-bold text-foreground">
                        {twoLayerRisk.hasAnalysis
                          ? `${twoLayerRisk.individual.promotionDelayYears.toFixed(2)} yrs (-$${twoLayerRisk.individual.promotionDragCost.toLocaleString()})`
                          : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      Estimated step-up opportunity cost assuming a 12% promotional raise cycle.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-white to-purple-50/50 p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        {chartYears}-Year Compounded Wealth Loss (NPV)
                      </span>
                      <span className="text-sm font-bold text-rose-600">
                        {twoLayerRisk.hasAnalysis
                          ? `-$${twoLayerRisk.individual.cumulativeNpvLoss.toLocaleString()}`
                          : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      Present value (discounted at 7%) of cumulative earnings lost across the trajectory.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        Expected Attrition Cost (Per Seat)
                      </span>
                      <span className="text-sm font-bold text-foreground">
                        {twoLayerRisk.hasAnalysis
                          ? `$${twoLayerRisk.company.expectedTurnoverCostPerSeat.toLocaleString()}`
                          : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {twoLayerRisk.hasAnalysis
                        ? `+${(twoLayerRisk.company.incrementalAttritionProb * 100).toFixed(1)}% incremental exit probability × ${assumptions.replacementMultiplier}x replacement cost.`
                        : 'Analyze a review to model per-seat replacement exposure.'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-white to-purple-50/50 p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        Cohort Annualized Bias Tax ({assumptions.cohortSize} seats)
                      </span>
                      <span className="text-sm font-bold text-rose-600">
                        {twoLayerRisk.hasAnalysis
                          ? `$${twoLayerRisk.company.cohortAnnualizedExposure.toLocaleString()}/yr`
                          : '—'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      Systemic P&L exposure assuming 30% review prevalence across the cohort.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">
                        Calibration Governance
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        {twoLayerRisk.hasAnalysis ? `${twoLayerRisk.riskTier} Risk` : 'Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {twoLayerRisk.hasAnalysis
                        ? twoLayerRisk.company.calibrationAction
                        : 'Governance trigger activates once document severity is scored.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}