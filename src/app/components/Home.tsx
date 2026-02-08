import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from './ui/button';
import { jsPDF } from 'jspdf';
import { User, documentsAPI, pdfAPI, compensationAPI } from '../services/api';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';
import { StoredDocument, StoredFolder } from '../types/documents';
import { toast } from 'sonner';

interface HomeProps {
  user: User;
  onLogout?: () => void;
  onOpenDocuments?: () => void;
  openDocument?: StoredDocument | null;
}

type AnalysisResult = {
  flagged: { term: string; context: string }[];
  suggestions: { original: string; rewrite: string }[];
  estimatedImpact: number; // dollars per year
  penaltyPercent?: number;
  annualSalaryDiff?: number;
  futureValueLoss?: number;
};

const BIASED_TERMS = [
  'aggressive',
  'emotional',
  'difficult',
  'abrasive',
  'passive',
  'soft',
  'bossy',
];
const TERM_SEVERITY: Record<string, number> = {
  aggressive: 4,
  emotional: 5,
  difficult: 4,
  abrasive: 4,
  passive: 3,
  bossy: 4,
};

const getSeverity = (term: string) => TERM_SEVERITY[term.toLowerCase()] ?? 3;

const countOccurrences = (text: string, term: string) => {
  const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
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

  const initialSeveritySum = useMemo(() => {
    if (!analysis?.flagged?.length) return 0;
    return analysis.flagged.reduce((sum, f) => sum + getSeverity(f.term), 0);
  }, [analysis?.flagged]);

  const currentSeveritySum = useMemo(() => {
    if (!analysis?.flagged?.length || !reviewText) return 0;
    return analysis.flagged.reduce((sum, f) => sum + getSeverity(f.term) * countOccurrences(reviewText, f.term), 0);
  }, [analysis?.flagged, reviewText]);

  const severityMetrics = useMemo(() => {
    const severitySum = currentSeveritySum;
    const riskPct = severitySum * 0.02; // 2% per severity point
    const delayMonths = severitySum * 0.5; // 0.5 month per severity point
    const penaltyRate = (severitySum / 6) * 0.02; // (S/6)*2%
    return { severitySum, riskPct, delayMonths, penaltyRate };
  }, [currentSeveritySum]);
  const [selectedDoc, setSelectedDoc] = useState<StoredDocument | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTerm, setActiveTerm] = useState<string | null>(null);
  const [salaryInput, setSalaryInput] = useState<number>(120000);
  const [yearsInput, setYearsInput] = useState<number>(10);
  const [marketReturnInput, setMarketReturnInput] = useState<number>(6);
  const [compPrediction, setCompPrediction] = useState<{ penaltyPercent: number; annualSalaryDiff: number; futureValueLoss: number } | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [chartYears, setChartYears] = useState<number>(yearsInput);
  const [chartPenaltyOverride, setChartPenaltyOverride] = useState<number | null>(null);
  const [chartShowBaseline, setChartShowBaseline] = useState<boolean>(true);
  const [chartShowBiased, setChartShowBiased] = useState<boolean>(true);

  useEffect(() => {
    if (!openDocument) return;
    setSelectedDoc(openDocument);
    setFile(null);
    setExtractedText(openDocument.extractedText || '');

    if (openDocument.analysis) {
      const docAnalysis: any = openDocument.analysis;
      const next: AnalysisResult = {
        flagged: (docAnalysis.flagged || []).map((f: any) => ({ ...f, context: f.context || '' })),
        suggestions: docAnalysis.suggestions || [],
        estimatedImpact: docAnalysis.estimatedImpact || 0,
        penaltyPercent: docAnalysis.penaltyPercent,
        annualSalaryDiff: docAnalysis.annualSalaryDiff,
        futureValueLoss: docAnalysis.futureValueLoss,
      };
      setAnalysis(next);
      if (docAnalysis.penaltyPercent || docAnalysis.futureValueLoss) {
        setCompPrediction({
          penaltyPercent: Number(docAnalysis.penaltyPercent || 0),
          annualSalaryDiff: Number(docAnalysis.annualSalaryDiff || 0),
          futureValueLoss: Number(docAnalysis.futureValueLoss || 0),
        });
      }
    } else {
      setAnalysis(null);
    }

    if (openDocument.finance) {
      const f = openDocument.finance;
      setSalaryInput(f.salaryInput ?? salaryInput);
      setYearsInput(f.yearsInput ?? yearsInput);
      setMarketReturnInput(f.marketReturnInput ?? marketReturnInput);
      setChartYears(f.chartYears ?? f.yearsInput ?? chartYears);
      setChartPenaltyOverride(typeof f.chartPenaltyOverride === 'number' ? f.chartPenaltyOverride : null);
      setChartShowBaseline(f.chartShowBaseline ?? true);
      setChartShowBiased(f.chartShowBiased ?? true);
      if (f.compPrediction) setCompPrediction(f.compPrediction);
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
    setSelectedDoc(null);
    setActiveTerm(null);
    setCompPrediction(null);
  };

  const fakeAnalyze = (name: string): AnalysisResult => {
    const flagged = BIASED_TERMS.slice(0, 3).map((t) => ({ term: t, context: `...${t}...` }));
    const suggestions = flagged.map((f) => ({ original: f.term, rewrite: `Describe specific behavior instead of calling them ${f.term}` }));
    const estimatedImpact = 12000 + (name.length % 5) * 1000;
    return { flagged, suggestions, estimatedImpact };
  };

  const runAnalysis = async () => {
    if (!file) return;
    setAnalyzing(true);
    try {
      const result: any = await pdfAPI.analyzePDF(file, {
        salary: salaryInput,
        years: yearsInput,
        marketReturn: marketReturnInput / 100,
      });
      const server = result?._server;
      const originalText = server?.originalText || result?.originalText || '';
      let flaggedTerms = server?.flaggedTerms || result?.flaggedTerms || [];
      let totalImpact = typeof server?.totalImpact === 'number'
        ? server.totalImpact
        : (typeof result?.totalImpact === 'number' ? result.totalImpact : 0);
      const penaltyPercent = typeof server?.predictedPenaltyPercent === 'number'
        ? server.predictedPenaltyPercent
        : undefined;
      const futureValueLoss = typeof server?.predictedFutureValueLoss === 'number'
        ? server.predictedFutureValueLoss
        : undefined;
      const annualSalaryDiff = penaltyPercent ? salaryInput * penaltyPercent : undefined;

      setExtractedText(originalText || '');
      setReviewText(originalText || '');

      // Client-side safety net: if the backend missed some biased terms, scan locally using the default list
      if ((flaggedTerms?.length || 0) < 3 && originalText) {
        const existing = new Set((flaggedTerms || []).map((t: any) => (t.term || '').toLowerCase()));
        BIASED_TERMS.forEach((term) => {
          const re = new RegExp(`\b${escapeTerm(term)}\b`, 'gi');
          const matches = originalText.match(re) || [];
          if (matches.length && !existing.has(term.toLowerCase())) {
            const impact = 1800 * matches.length;
            totalImpact += impact;
            flaggedTerms = [
              ...flaggedTerms,
              ...matches.map(() => ({ term, suggestion: `Replace "${term}" with a specific behavior`, impact })),
            ];
            existing.add(term.toLowerCase());
          }
        });
      }

      if (flaggedTerms.length) {
        const flagged = flaggedTerms.map((t: any) => ({
          term: String(t.term || 'flagged'),
          context: '',
        }));
        const suggestions = flaggedTerms.map((t: any) => ({
          original: String(t.term || 'flagged'),
          rewrite: String(t.suggestion || ''),
        }));
        setAnalysis({ flagged, suggestions, estimatedImpact: totalImpact, penaltyPercent, annualSalaryDiff, futureValueLoss });
      } else {
        setAnalysis({ flagged: [], suggestions: [], estimatedImpact: 0 });
      }
      if (penaltyPercent || futureValueLoss) {
        setCompPrediction({
          penaltyPercent: penaltyPercent || 0,
          annualSalaryDiff: annualSalaryDiff || 0,
          futureValueLoss: futureValueLoss || 0,
        });
      }
      setActiveTerm(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const renderHighlightedText = (text: string, terms: string[], suggestionByTerm: Record<string, string>) => {
    if (!terms.length) return <>{text}</>;
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(re);
    return (
      <>
        {parts.map((part, i) => {
          const matched = terms.find((t) => t.toLowerCase() === part.toLowerCase());
          if (matched) {
            const suggestion = suggestionByTerm[matched.toLowerCase()] || suggestionByTerm[matched] || '';
            return (
              <button
                key={i}
                type="button"
                onClick={() => setActiveTerm(matched)}
                className="inline px-1 rounded bg-yellow-100 text-yellow-900 hover:bg-yellow-200 border border-yellow-200"
                title={suggestion || 'Click for suggestion'}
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
      window.alert('Cant export empty file results');
      return;
    }
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const margin = 48;
    let y = 64;

    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.text('Unbias Summary', margin, y);

    y += 28;
    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    doc.text('Flagged terms', margin, y);

    y += 18;
    const flaggedTerms = analysis?.flagged || [];
    if (!flaggedTerms.length) {
      doc.text('No flagged terms found.', margin, y);
      y += 18;
    } else {
      flaggedTerms.slice(0, 12).forEach((term) => {
        doc.text(`- ${term.term}`, margin, y);
        y += 16;
      });
    }

    // Start the salary chart shortly after the flagged terms to avoid large white gaps in the PDF
    y = y + 24;
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.text('Salary progression', margin, y);

    const chartTop = y + 14;
    const chartHeight = 120;
    const chartWidth = 440;

    // Chart frame
    doc.setDrawColor(212, 198, 214);
    doc.rect(margin, chartTop, chartWidth, chartHeight);

    // Dynamic salary lines based on current projection points
    const pts = compensationProjection.points || [];
    if (pts.length >= 2) {
      const maxVal = Math.max(1, compensationProjection.maxVal || 1);
      const xForIndex = (idx: number) => margin + (idx / (pts.length - 1)) * chartWidth;
      const yForVal = (val: number) => chartTop + chartHeight - (val / maxVal) * chartHeight;

      // Baseline
      doc.setDrawColor(200, 154, 184);
      doc.setLineWidth(2);
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        doc.line(xForIndex(i - 1), yForVal(p0.baseline), xForIndex(i), yForVal(p1.baseline));
      }

      // Bias-affected
      doc.setDrawColor(227, 163, 193);
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        doc.line(xForIndex(i - 1), yForVal(p0.biased), xForIndex(i), yForVal(p1.biased));
      }
    }

    const legendTop = chartTop + chartHeight + 18;
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text('Baseline progression', margin + 14, legendTop);
    doc.text('Bias-affected progression', margin + 160, legendTop);

    // Finance tracker summary
    const financeSectionTop = legendTop + 30;
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.text('Financial tracker', margin, financeSectionTop);

    const financeStartY = financeSectionTop + 16;
    const highlights = financeHighlights.slice(0, 3);
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    highlights.forEach((item, idx) => {
      const lineY = financeStartY + idx * 16;
      doc.text(`${item.title}: ${item.title === 'Promotion Velocity' ? `${item.value.toFixed(1)} yrs` : `$${item.value.toLocaleString()}`}`, margin, lineY);
    });

    const projectionY = financeStartY + highlights.length * 18 + 10;
    doc.setFont('times', 'bold');
    doc.text('Projection summary', margin, projectionY);
    doc.setFont('times', 'normal');
    doc.text(
      `Baseline end: $${projectionSummary.baselineEnd.toLocaleString()} | Bias end: $${projectionSummary.biasedEnd.toLocaleString()} | Gap: $${projectionSummary.gap.toLocaleString()}`,
      margin,
      projectionY + 14,
    );

    const atGlanceY = projectionY + 38;
    doc.setFont('times', 'bold');
    doc.text('At a glance', margin, atGlanceY);
    doc.setFont('times', 'normal');
    doc.text(`Baseline end: $${projectionSummary.baselineEnd.toLocaleString()}`, margin, atGlanceY + 14);
    doc.text(`Bias end: $${projectionSummary.biasedEnd.toLocaleString()}`, margin, atGlanceY + 28);
    doc.text(`Gap: -$${projectionSummary.gap.toLocaleString()}`, margin, atGlanceY + 42);
    doc.text(`Baseline bar: $${projectionSummary.baselineEnd.toLocaleString()}`, margin, atGlanceY + 56);
    doc.text(`Bias-affected bar: $${projectionSummary.biasedEnd.toLocaleString()}`, margin, atGlanceY + 70);

    const financeDetailsY = atGlanceY + 100;
    doc.setFont('times', 'bold');
    doc.text('Finance details', margin, financeDetailsY);
    doc.setFont('times', 'normal');
    const detailStart = financeDetailsY + 14;
    financeHighlights.forEach((item, idx) => {
      const blockY = detailStart + idx * 30;
      doc.text(`${item.title}: ${item.title === 'Promotion Velocity' ? `${item.value.toFixed(1)} yrs` : `$${item.value.toLocaleString()}`}`, margin, blockY);
      const wrapped = doc.splitTextToSize(item.detail, 440);
      doc.text(wrapped, margin, blockY + 12);
    });

    doc.save('unbias-summary.pdf');
  };

  const runCompPrediction = async () => {
    if (!reviewText.trim()) {
      toast.error('Analyze a document first so we can run the projection.');
      return;
    }
    if (!salaryInput || salaryInput <= 0) {
      toast.error('Enter a base salary to run the projection.');
      return;
    }
    setPredicting(true);
    try {
      const result = await compensationAPI.predictCompensation({
        text: reviewText,
        salary: salaryInput,
        years: yearsInput,
        marketReturn: marketReturnInput / 100,
      });
      setCompPrediction({
        penaltyPercent: Number(result.penaltyPercent || result.penalty || 0),
        annualSalaryDiff: Number(result.annualSalaryDiff || (salaryInput * (result.penaltyPercent || 0))),
        futureValueLoss: Number(result.futureValueLoss || result.predictedFutureValueLoss || 0),
      });
    } catch (err: any) {
      toast.error(err?.message || 'Prediction failed');
    } finally {
      setPredicting(false);
    }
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
      updatedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      size: `${sizeKb} KB`,
      extractedText: extractedText || undefined,
      analysis: analysis
        ? ({
          flagged: analysis.flagged,
          suggestions: analysis.suggestions,
          estimatedImpact: analysis.estimatedImpact,
          penaltyPercent: analysis.penaltyPercent,
          annualSalaryDiff: analysis.annualSalaryDiff,
          futureValueLoss: analysis.futureValueLoss,
        } as any)
        : undefined,
      finance: {
        salaryInput,
        yearsInput,
        marketReturnInput,
        chartYears,
        chartPenaltyOverride,
        projection: compensationProjection,
        projectionSummary,
        financeHighlights,
        chartShowBaseline,
        chartShowBiased,
        compPrediction,
      },
    };

    targetFolder.documents = [newDoc, ...targetFolder.documents];

    await documentsAPI.saveDocument(targetFolder.id, newDoc);
    window.alert(`Saved to ${targetFolder.name}.`);
  };

  const hasDocument = Boolean(file || selectedDoc);
  const selectedName = file?.name || selectedDoc?.name || '';
  const canAnalyze = Boolean(file);

  const suggestionByTerm = (analysis?.suggestions || []).reduce<Record<string, string>>((acc, s) => {
    acc[s.original.toLowerCase()] = s.rewrite;
    return acc;
  }, {});

  const escapeTerm = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const remainingFlaggedCount = () => {
    if (!analysis || !reviewText) return 0;
    const terms = analysis.flagged.map(f => f.term);
    let total = 0;
    terms.forEach((t) => {
      const re = new RegExp(`\\b${escapeTerm(t)}\\b`, 'gi');
      const matches = reviewText.match(re) || [];
      total += matches.length;
    });
    return total;
  };

  const revisedImpact = () => {
    if (!analysis) return 0;
    const baselineImpact = analysis.estimatedImpact || 0;
    const initialCount = Math.max(1, analysis.flagged.length);
    const remaining = remainingFlaggedCount();
    // simple proportional reduction based on remaining flagged occurrences
    return Math.round(baselineImpact * (remaining / initialCount));
  };

  // ...will compute base/effective penalty after biasImprovement is defined

  // Derive improvement based on removing biased terms from the text
  const biasImprovement = useMemo(() => {
    const baseSeverity = Math.max(1, initialSeveritySum || 1);
    const currentSeverity = currentSeveritySum;
    const improvementRatio = Math.max(0, Math.min(1, 1 - currentSeverity / baseSeverity));

    const basePenalty = (baseSeverity / 6) * 0.02; // baseline penalty from initial severity
    const effectivePenalty = (currentSeverity / 6) * 0.02; // current penalty from remaining severity
    const recoveredPenalty = Math.max(0, basePenalty - effectivePenalty);

    const baseFutureLoss = compPrediction?.futureValueLoss
      ?? analysis?.futureValueLoss
      ?? (analysis?.estimatedImpact ? analysis.estimatedImpact * Math.max(1, yearsInput) : salaryInput * Math.max(1, yearsInput) * 0.05);

    const annualGain = salaryInput * recoveredPenalty;
    const futureGain = baseFutureLoss * improvementRatio;
    const promotionDelayBase = (baseSeverity * 0.5) / 12; // in years (0.5 months per severity)
    const promotionDelayImproved = (currentSeverity * 0.5) / 12;
    const promotionRecovered = Math.max(0, Number((promotionDelayBase - promotionDelayImproved).toFixed(1)));

    return {
      baseSeverity,
      currentSeverity,
      improvementRatio,
      basePenalty,
      effectivePenalty,
      recoveredPenalty,
      annualGain,
      futureGain,
      promotionRecovered,
    };
  }, [initialSeveritySum, currentSeveritySum, compPrediction, analysis, yearsInput, salaryInput]);

  const basePenaltyPercent = compPrediction?.penaltyPercent ?? analysis?.penaltyPercent ?? biasImprovement.basePenalty ?? 0;

  const effectivePenalty = useMemo(() => {
    if (chartPenaltyOverride !== null) return chartPenaltyOverride;
    return biasImprovement.effectivePenalty ?? basePenaltyPercent;
  }, [chartPenaltyOverride, biasImprovement.effectivePenalty, basePenaltyPercent]);

  const currentPenaltyPct = useMemo(
    () => Number(((effectivePenalty || 0) * 100).toFixed(1)),
    [effectivePenalty]
  );

  const compensationProjection = useMemo(() => {
    const r = marketReturnInput / 100;
    const years = Math.max(1, chartYears || yearsInput);
    const steps = 5;
    const stepSize = years / steps;
    const points: Array<{ year: number; baseline: number; biased: number }> = [];
    const penalty = typeof chartPenaltyOverride === 'number' ? chartPenaltyOverride : (effectivePenalty || 0);
    for (let i = 0; i <= steps; i++) {
      const yr = Math.round(i * stepSize);
      const base = salaryInput * Math.pow(1 + r, yr);
      const biased = base * (1 - penalty);
      points.push({ year: yr, baseline: base, biased });
    }
    const maxVal = points.reduce((m, p) => Math.max(m, p.baseline, p.biased), 1);

    const mapPoints = (arr: number[]) => {
      const xStart = 30; // align with left axis
      const xWidth = 270; // 300 - 30 to stay within axes
      const yBottom = 110; // aligns with x-axis line
      const yHeight = 90; // 110 - 20

      return arr
        .map((v, idx) => {
          const x = xStart + (idx / (arr.length - 1)) * xWidth;
          const y = yBottom - (v / maxVal) * yHeight;
          return `${x},${y}`;
        })
        .join(' ');
    };

    const baselinePoints = mapPoints(points.map(p => p.baseline));
    const biasedPoints = mapPoints(points.map(p => p.biased));

    return { points, baselinePoints, biasedPoints, maxVal };
  }, [salaryInput, chartYears, yearsInput, marketReturnInput, compPrediction, chartPenaltyOverride, effectivePenalty]);

  const projectionSummary = useMemo(() => {
    const last = compensationProjection.points[compensationProjection.points.length - 1];
    const baselineEnd = Math.round(last?.baseline || salaryInput);
    const biasedEnd = Math.round(last?.biased || salaryInput);
    const gap = Math.max(0, baselineEnd - biasedEnd);
    return { baselineEnd, biasedEnd, gap };
  }, [compensationProjection, salaryInput]);

  const financeHighlights = useMemo(() => {
    const riskPct = severityMetrics.riskPct; // decimal (e.g., 0.18 for 18%)
    const turnoverCost = riskPct * 11000; // HR relatable replacement cost
    const promoDelayYears = (severityMetrics.delayMonths / 12) || 0;

    const horizonYears = Math.max(chartYears || yearsInput || 27, 5);
    const r = marketReturnInput / 100;
    const penaltyRate = severityMetrics.penaltyRate || 0;
    const baselineFV = salaryInput * Math.pow(1 + r, horizonYears);
    const biasedFV = salaryInput * Math.pow(Math.max(0, 1 + r - penaltyRate), horizonYears);
    const biasTaxValue = Math.max(10000, Math.round(Math.max(0, baselineFV - biasedFV)));

    return [
      {
        title: 'Retention Calculator',
        detail: `Weighted bias raises turnover risk to ${(riskPct * 100).toFixed(1)}%, adding about $${Math.round(turnoverCost).toLocaleString()} in replacement exposure.`,
        value: Math.max(1000, Math.round(turnoverCost)),
        color: '#c89ab8',
      },
      {
        title: 'Promotion Velocity',
        detail: `Bias is slowing promotion by roughly ${promoDelayYears.toFixed(1)} years based on the current flagged language.`,
        value: Math.max(0.1, Number(promoDelayYears.toFixed(1))),
        color: '#8bb8e8',
      },
      {
        title: 'Bias Tax Audit',
        detail: `At a ${(penaltyRate * 100).toFixed(2)}% penalty over ${horizonYears} years, future value falls by about $${biasTaxValue.toLocaleString()}.`,
        value: biasTaxValue,
        color: '#9dd8a1',
      },
    ];
  }, [chartYears, yearsInput, severityMetrics, salaryInput, marketReturnInput]);

  const financeChart = useMemo(() => {
    const max = Math.max(...financeHighlights.map((i) => i.value || 1));
    return financeHighlights.map((item) => ({
      ...item,
      width: Math.max(12, Math.round((item.value / max) * 100)),
    }));
  }, [financeHighlights]);

  const applySuggestion = (term: string) => {
    if (!reviewText) return;
    const suggestion = suggestionByTerm[term.toLowerCase()] || '';
    if (!suggestion) return;
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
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

  return (
    <>
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl">
            <img src={butterflyLogo} alt="Unbias logo" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <div className="text-xl font-serif">unbias.</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="inline-flex items-center gap-3 px-3 py-1 rounded-full bg-transparent"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary to-purple-300 text-white flex items-center justify-center font-semibold">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</div>
              <div className="text-sm">{user?.name ?? 'My Account'}</div>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded shadow p-2 border border-gray-100">
                <button
                  onClick={() => { setMenuOpen(false); onOpenDocuments && onOpenDocuments(); }}
                  className="w-full text-left px-2 py-2 text-sm"
                >
                  My Documents
                </button>
                <button
                  onClick={() => { setMenuOpen(false); onLogout && onLogout(); }}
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
        {/* Top action row */}
        <div className="flex flex-wrap gap-3 mb-4">
          <Button
            variant="outline"
            className="rounded-2xl text-base"
          >
            Review Flagged Terms
          </Button>
          <Button
            variant="outline"
            className="rounded-2xl text-base"
            onClick={handleExportSummary}
          >
            Export Summary
          </Button>
          <Button
            variant="outline"
            className="rounded-2xl text-base"
            onClick={handleSaveDocument}
          >
            Save Document
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left: upload + document viewer */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-3xl bg-white/95 p-6 shadow-sm border border-pink-50 min-h-[720px]">
              {!hasDocument ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={onDrop}
                  className="h-full border-2 border-dashed border-gray-100 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-gray-50 transition"
                  onClick={() => inputRef.current?.click()}
                >
                  <div className="text-sm text-muted-foreground">Upload a PDF for review</div>
                  <svg className="w-14 h-14 text-pink-400 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 3v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M8.5 7.5L12 3l3.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    <rect x="3" y="15" width="18" height="6" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                  </svg>
                  <p className="text-sm text-muted-foreground">Click or drag and drop a PDF</p>
                  <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={onSelect} />
                </div>
              ) : (
                <div className="flex flex-col gap-4 h-full">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium">Selected document</div>
                      <div className="text-sm text-muted-foreground">{selectedName}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={clear}>Clear</Button>
                      {canAnalyze ? (
                        <Button onClick={runAnalysis} disabled={analyzing}>{analyzing ? 'Analyzing...' : 'Analyze'}</Button>
                      ) : (
                        <span className="text-xs text-muted-foreground self-center">Saved document</span>
                      )}
                    </div>
                  </div>
                  <div className="relative flex-1 overflow-auto rounded-2xl border border-gray-100 bg-white/80 p-4 text-sm text-muted-foreground whitespace-pre-wrap">
                    {reviewText ? (
                      renderHighlightedText(
                        reviewText,
                        analysis?.flagged.map(f => f.term) || [],
                        suggestionByTerm,
                      )
                    ) : (
                      canAnalyze
                        ? 'Run Analyze to extract text from this PDF.'
                        : 'This saved document has no extracted text.'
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
                    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      <div className="font-semibold">Suggestion for “{activeTerm}”</div>
                      <div className="text-sm">{suggestionByTerm[activeTerm.toLowerCase()] || 'No suggestion provided.'}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <Button size="sm" onClick={() => applySuggestion(activeTerm)}>Replace in text</Button>
                        <Button size="sm" variant="secondary" onClick={() => setActiveTerm(null)}>Close</Button>
                        <Button size="sm" variant="ghost" disabled={!reviewHistory.length} onClick={undoLastChange}>Undo last change</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Salary trajectory card under the text box for visibility */}
            <div className="rounded-3xl bg-white/90 p-5 shadow-sm border border-gray-100">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Salary trajectory</div>
                  <div className="text-sm text-foreground">Baseline vs bias-affected projections</div>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" className="h-3 w-3" checked={chartShowBaseline} onChange={(e) => setChartShowBaseline(e.target.checked)} />
                    Baseline
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" className="h-3 w-3" checked={chartShowBiased} onChange={(e) => setChartShowBiased(e.target.checked)} />
                    Bias-affected
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-muted-foreground mb-3">
                <label className="flex flex-col gap-1">
                  <span>Projection horizon: {chartYears} yrs</span>
                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={chartYears}
                    onChange={(e) => setChartYears(Number(e.target.value))}
                    className="accent-neutral-500"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span>Bias penalty: {currentPenaltyPct.toFixed(1)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={0.5}
                    value={currentPenaltyPct}
                    onChange={(e) => setChartPenaltyOverride(Number(e.target.value) / 100)}
                    className="accent-neutral-500"
                  />
                  {compPrediction && chartPenaltyOverride !== null && (
                    <button
                      type="button"
                      className="text-[10px] text-primary hover:underline self-start"
                      onClick={() => setChartPenaltyOverride(null)}
                    >
                      Reset to model
                    </button>
                  )}
                </label>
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
                          points={compensationProjection.baselinePoints}
                        />
                      )}
                      {chartShowBiased && (
                        <polyline
                          fill="none"
                          stroke="#e3a3c1"
                          strokeWidth="3"
                          strokeLinecap="round"
                          points={compensationProjection.biasedPoints}
                        />
                      )}
                      <text x="165" y="144" textAnchor="middle" className="fill-gray-500 text-[10px]">Years</text>
                      <text x="12" y="75" textAnchor="middle" transform="rotate(-90 12 75)" className="fill-gray-500 text-[10px]">Salary</text>
                      <text x="30" y="132" textAnchor="middle" className="fill-gray-400 text-[10px]">0</text>
                      <text x="300" y="132" textAnchor="middle" className="fill-gray-400 text-[10px]">{chartYears} yrs</text>
                    </svg>

                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                      {chartShowBaseline && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#c89ab8' }}></span>
                          Baseline progression
                        </span>
                      )}
                      {chartShowBiased && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#e3a3c1' }}></span>
                          Bias-affected progression
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">At a glance</div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                        <span>Baseline end</span>
                        <span>${projectionSummary.baselineEnd.toLocaleString()}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                        <span>Bias end</span>
                        <span>${projectionSummary.biasedEnd.toLocaleString()}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>Gap</span>
                        <span className="font-semibold text-rose-500">-${projectionSummary.gap.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-muted-foreground">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#c89ab8' }}></span>
                          Baseline
                        </span>
                        <span>${projectionSummary.baselineEnd.toLocaleString()}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-white overflow-hidden border border-gray-100">
                        <div className="h-full rounded-full" style={{ width: '100%', backgroundColor: '#c89ab8' }}></div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#e3a3c1' }}></span>
                          Bias-affected
                        </span>
                        <span>${projectionSummary.biasedEnd.toLocaleString()}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-white overflow-hidden border border-gray-100">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(5, Math.min(100, (projectionSummary.biasedEnd / Math.max(1, projectionSummary.baselineEnd)) * 100))}%`, backgroundColor: '#e3a3c1', transition: 'width 0.3s ease' }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: analysis + finance */}
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100">
              <div className="text-sm font-medium mb-2">Analysis results</div>
              {!analysis && <p className="text-sm text-muted-foreground">No analysis yet. Upload a PDF and click Analyze.</p>}

              {analysis && (
                <div className="space-y-4">
                  <div>
                    <div className="text-sm font-medium mb-2">Flagged terms</div>
                    {analysis.flagged.length ? (
                      <div className="flex flex-wrap gap-2">
                        {analysis.flagged.slice(0,8).map((f, i) => (
                          <span
                            key={i}
                            className="px-3 py-1 rounded-full border text-sm bg-yellow-50 border-yellow-100 text-yellow-800"
                          >
                            {f.term}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No flagged terms found.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col text-foreground leading-tight">
                  <div className="text-lg font-semibold whitespace-nowrap">Finance impact tracker</div>
                  <div className="text-sm text-muted-foreground">Retention, promotion velocity, and bias tax</div>
                </div>
                <Button size="sm" variant="outline" onClick={runCompPrediction} disabled={predicting || !hasDocument}>
                  {predicting ? 'Running...' : 'Refresh with latest analysis'}
                </Button>
              </div>

              <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-white to-purple-50/50 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Retention & risk</div>
                    <div className="text-base text-foreground">Visualized cost and time impact</div>
                  </div>
                  <div className="text-xs text-muted-foreground">Live</div>
                </div>
                <div className="space-y-3">
                  {financeChart.map((item, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm text-foreground font-semibold">
                        <span>{item.title}</span>
                        <span>
                          {item.title === 'Promotion Velocity' ? `${item.value.toFixed(1)} yrs` : `$${item.value.toLocaleString()}`}
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.width}%`, backgroundColor: item.color, transition: 'width 0.3s ease' }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {financeHighlights.map((item, idx) => (
                  <div key={idx} className="rounded-2xl border border-gray-100 bg-white/95 p-5 shadow-[0_1px_8px_rgba(0,0,0,0.05)]">
                    <div className="flex items-center justify-between">
                      <div className="text-base font-semibold text-foreground">{item.title}</div>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }}></span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
    </>
  );
}
