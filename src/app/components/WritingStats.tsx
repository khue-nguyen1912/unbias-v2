// @ts-ignore
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
// @ts-ignore
import { FileText, Target, Clock, BarChart3, TrendingUp, Award } from 'lucide-react';
import { TextAnalysis } from '../services/api';

interface WritingStatsProps {
  analysis: TextAnalysis | null;
}

export function WritingStats({ analysis }: WritingStatsProps) {
  if (!analysis) {
    return (
      <Card className="shadow-md border-pink-100 bg-gradient-to-br from-white to-rose-50/30">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-serif flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Writing Analytics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto bg-primary/10 rounded-2xl flex items-center justify-center mb-4">
              <BarChart3 className="h-8 w-8 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">Start typing to view your writing analytics</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const stats = [
    {
      label: 'Words',
      value: analysis.wordCount.toLocaleString(),
      icon: FileText,
      color: 'from-rose-400 to-pink-400',
      bgColor: 'bg-rose-50',
    },
    {
      label: 'Characters',
      value: analysis.characterCount.toLocaleString(),
      icon: Target,
      color: 'from-purple-400 to-violet-400',
      bgColor: 'bg-purple-50',
    },
    {
      label: 'Reading Time',
      value: `${analysis.readingTime} min`,
      icon: Clock,
      color: 'from-pink-400 to-rose-400',
      bgColor: 'bg-pink-50',
    },
    {
      label: 'Readability',
      value: `${analysis.readabilityScore}/100`,
      icon: BarChart3,
      color: 'from-primary to-purple-300',
      bgColor: 'bg-primary/10',
    },
  ];

  const readabilityPercentage = analysis.readabilityScore;
  const readabilityLabel = 
    readabilityPercentage >= 80 ? 'Excellent' :
    readabilityPercentage >= 60 ? 'Good' :
    readabilityPercentage >= 40 ? 'Fair' : 'Needs Work';

  return (
    <Card className="shadow-md border-pink-100 bg-gradient-to-br from-white to-rose-50/30">
      <CardHeader className="pb-4">
        <CardTitle className="text-lg font-serif flex items-center justify-between">
          <span className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Writing Analytics
          </span>
          <Award className="h-5 w-5 text-primary/40" />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div 
                key={stat.label} 
                className={`${stat.bgColor} rounded-xl p-3 space-y-2 border border-pink-100/50 hover:shadow-sm transition-shadow`}
              >
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 bg-gradient-to-br ${stat.color} rounded-lg flex items-center justify-center shadow-sm`}>
                    <Icon className="h-4 w-4 text-white" />
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">{stat.label}</span>
                </div>
                <div className="text-2xl font-light text-foreground pl-1">{stat.value}</div>
              </div>
            );
          })}
        </div>
        
        {/* Readability Progress */}
        <div className="pt-4 border-t border-pink-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Overall Score</span>
            <span className="text-xs font-medium text-primary">{readabilityLabel}</span>
          </div>
          <div className="w-full h-2 bg-pink-100 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-primary to-purple-300 rounded-full transition-all duration-500"
              style={{ width: `${readabilityPercentage}%` }}
            />
          </div>
        </div>

        {/* Tone Badge */}
        <div className="pt-3 border-t border-pink-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Writing Tone</span>
            <span className="inline-flex items-center rounded-full bg-gradient-to-r from-primary/10 to-purple-100/50 border border-primary/20 px-4 py-1.5 text-sm font-medium text-primary capitalize">
              {analysis.tone}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}