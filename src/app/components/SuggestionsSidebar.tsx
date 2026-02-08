import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
// @ts-ignore
import { CheckCircle, AlertCircle, AlertTriangle, Info, Sparkles } from 'lucide-react';
import { ScrollArea } from './ui/scroll-area';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { GrammarIssue } from '../services/api';
import RaiseSimulator from './RaiseSimulator';

interface SuggestionsSidebarProps {
  issues: GrammarIssue[];
  onApplySuggestion: (issue: GrammarIssue) => void;
  onIgnoreSuggestion: (issueId: string) => void;
}

export function SuggestionsSidebar({
  issues,
  onApplySuggestion,
  onIgnoreSuggestion,
}: SuggestionsSidebarProps) {
  const getSeverityIcon = (severity: GrammarIssue['severity']) => {
    switch (severity) {
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-orange-500" />;
      case 'info':
        return <Info className="h-4 w-4 text-blue-500" />;
    }
  };

  const getTypeColor = (type: GrammarIssue['type']) => {
    switch (type) {
      case 'grammar':
        return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'spelling':
        return 'bg-orange-50 text-orange-700 border border-orange-200';
      case 'punctuation':
        return 'bg-amber-50 text-amber-700 border border-amber-200';
      case 'style':
        return 'bg-purple-50 text-purple-700 border border-purple-200';
      case 'clarity':
        return 'bg-pink-50 text-pink-700 border border-pink-200';
    }
  };

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return (
    <Card className="h-full flex flex-col shadow-md border-pink-100 bg-gradient-to-br from-white to-purple-50/20">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-serif flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Suggestions
          </CardTitle>
          {issues.length === 0 ? (
            <div className="flex items-center gap-1.5 bg-green-50 px-3 py-1 rounded-full border border-green-200">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span className="text-xs font-medium text-green-700">Perfect</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 bg-primary/10 px-3 py-1 rounded-full border border-primary/30">
              <span className="text-xs font-medium text-primary">{issues.length} {issues.length === 1 ? 'Issue' : 'Issues'}</span>
            </div>
          )}
        </div>
        {issues.length > 0 && (
          <div className="flex gap-3 pt-2">
            {errorCount > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-rose-400"></div>
                <span className="text-xs text-muted-foreground">{errorCount} Critical</span>
              </div>
            )}
            {warningCount > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-orange-400"></div>
                <span className="text-xs text-muted-foreground">{warningCount} Warning</span>
              </div>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden p-0">
        {issues.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="w-20 h-20 mx-auto bg-gradient-to-br from-green-100 to-emerald-100 rounded-2xl flex items-center justify-center mb-4 shadow-sm">
              <CheckCircle className="h-10 w-10 text-green-600" />
            </div>
            <h3 className="font-serif text-lg text-foreground mb-2">Excellent Writing!</h3>
            <p className="text-sm text-muted-foreground max-w-[200px] mx-auto">
              Your text is clear and free of issues. Keep up the great work!
            </p>
          </div>
        ) : (
          <ScrollArea className="h-full px-6 pb-6">
            <div className="space-y-3">
              {issues.map((issue, index) => (
                <div
                  key={issue.id}
                  className="group border border-pink-100 rounded-2xl p-4 space-y-3 hover:border-primary/40 hover:shadow-md transition-all bg-white/80 backdrop-blur-sm"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      {getSeverityIcon(issue.severity)}
                    </div>
                    <div className="flex-1 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <Badge className={`${getTypeColor(issue.type)} text-xs font-medium`}>
                          {issue.type}
                        </Badge>
                        <span className="text-xs text-muted-foreground">#{index + 1}</span>
                      </div>
                      <p className="text-sm leading-relaxed text-foreground">{issue.message}</p>
                      {issue.suggestion && (
                        <div className="bg-gradient-to-br from-primary/5 to-purple-50/50 border border-primary/20 rounded-xl p-3 space-y-1">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Sparkles className="h-3 w-3 text-primary" />
                            <span className="text-xs font-medium text-primary">Suggested Fix</span>
                          </div>
                          <p className="text-sm text-foreground/90 font-medium">
                            "{issue.suggestion}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      className="flex-1 bg-gradient-to-r from-primary to-purple-300 hover:from-primary/90 hover:to-purple-300/90 shadow-sm hover:shadow-md transition-all"
                      onClick={() => onApplySuggestion(issue)}
                    >
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5" />
                      Apply Fix
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-pink-200 hover:bg-pink-50 transition-colors"
                      onClick={() => onIgnoreSuggestion(issue.id)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
        {/* Raise Simulator helps visualize compounding loss */}
        <div className="p-4">
          <RaiseSimulator />
        </div>
      </CardContent>
    </Card>
  );
}