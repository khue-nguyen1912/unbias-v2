import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { compensationAPI } from '../services/api';

export default function RaiseSimulator({ sampleText }: { sampleText?: string }) {
  const [salary, setSalary] = useState<number>(85000);
  const [years, setYears] = useState<number>(10);
  const [marketReturn, setMarketReturn] = useState<number>(0.06);
  const [penaltyPercent, setPenaltyPercent] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  async function runPrediction() {
    setLoading(true);
    try {
      if (sampleText && sampleText.trim().length > 0) {
        const resp = await compensationAPI.predictCompensation(sampleText, salary, years, marketReturn);
        const p = resp && resp.prediction && resp.prediction.penaltyPercent ? resp.prediction.penaltyPercent : 0;
        setPenaltyPercent(Number(p));
        const sim = await compensationAPI.simulateRaise(salary, p);
        setResult(sim);
      } else {
        // If no text supplied, use manual penaltyPercent input
        const p = penaltyPercent || 0;
        const sim = await compensationAPI.simulateRaise(salary, p);
        setResult(sim);
      }
    } catch (err) {
      console.error('Prediction error', err);
      setResult({ error: String(err) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Raise Simulator</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm text-muted-foreground">Current Salary</label>
            <Input value={String(salary)} onChange={(e) => setSalary(Number(e.target.value || 0))} />
            <label className="text-sm text-muted-foreground">Years to Project</label>
            <Input value={String(years)} onChange={(e) => setYears(Number(e.target.value || 0))} />
            <label className="text-sm text-muted-foreground">Market Return (r)</label>
            <Input value={String(marketReturn)} onChange={(e) => setMarketReturn(Number(e.target.value || 0))} />
            <label className="text-sm text-muted-foreground">Penalty Percent (optional)</label>
            <Input value={penaltyPercent === null ? '' : String(penaltyPercent)} onChange={(e) => setPenaltyPercent(e.target.value === '' ? null : Number(e.target.value))} />
          </div>

          <div className="flex gap-2">
            <Button onClick={runPrediction} disabled={loading}>{loading ? 'Running...' : 'Simulate'}</Button>
          </div>

          {result && (
            <div className="pt-3">
              {result.error ? (
                <div className="text-sm text-red-600">{result.error}</div>
              ) : (
                <div className="space-y-2 text-sm">
                  <div>Current Salary: ${result.currentSalary}</div>
                  <div>Neutralized Salary (mid): ${result.suggestedBand?.mid}</div>
                  <div>Suggested Band: ${result.suggestedBand?.low} — ${result.suggestedBand?.high}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
