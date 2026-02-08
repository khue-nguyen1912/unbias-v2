import { TextAnalysis } from '../services/api';

interface WritingStatsProps {
  analysis: TextAnalysis | null;
}

export function WritingStats({ analysis }: WritingStatsProps) {
  return (
    <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100">
      <h3 className="text-sm font-semibold text-slate-900 mb-4">Writing Analytics</h3>
      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-500">Equity Score</span>
            <span className="font-medium text-primary">{analysis?.biasScore || 100}%</span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div 
              className="bg-primary h-full transition-all duration-500" 
              style={{ width: `${analysis?.biasScore || 100}%` }}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="text-center p-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">Words</p>
            <p className="text-lg font-bold text-slate-900">{analysis?.wordCount || 0}</p>
          </div>
          <div className="text-center p-2 bg-slate-50 rounded-lg">
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">Reading Time</p>
            <p className="text-lg font-bold text-slate-900">{analysis?.readingTime || 0}m</p>
          </div>
        </div>
      </div>
    </div>
  );
}