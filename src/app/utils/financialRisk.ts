export interface RiskAssumptions {
  baseSalary: number;            // e.g., 120000
  horizonYears: number;          // e.g., 7
  baselineGrowthRate: number;    // e.g., 0.05 (5% annual merit growth)
  discountRate: number;          // e.g., 0.07 (7% discount rate)
  replacementMultiplier: number; // 0.5 (Junior), 1.0 (Mid), 1.5 (Senior)
  cohortSize: number;            // e.g., 25 employees in department/band
  cohortPrevalenceRate: number;  // e.g., 0.30 (30% of cohort reviews affected)
}

export interface TrajectoryPoint {
  year: number;
  baseline: number;
  biasAdjusted: number;
  annualGap: number;
  cumulativeGap: number;
  cohortExposure: number;
}

export interface TwoLayerFinancialRisk {
  hasAnalysis: boolean;
  weightedSeverityScore: number;
  riskTier: 'Low' | 'Moderate' | 'High' | 'Critical';
  lockedBiasPenaltyPct: number;
  individual: {
    annualWageGap: number;
    promotionDelayYears: number;
    promotionDragCost: number;
    cumulativeNpvLoss: number;
    baselineEndSalary: number;
    biasEndSalary: number;
    endYearGap: number;
    trajectory: TrajectoryPoint[];
  };
  company: {
    incrementalAttritionProb: number;
    expectedTurnoverCostPerSeat: number;
    cohortAnnualizedExposure: number;
    cohortHorizonExposure: number;
    calibrationAction: string;
  };
}

export const DEFAULT_RISK_ASSUMPTIONS: RiskAssumptions = {
  baseSalary: 120000,
  horizonYears: 7,
  baselineGrowthRate: 0.05,
  discountRate: 0.07,
  replacementMultiplier: 1.0,
  cohortSize: 25,
  cohortPrevalenceRate: 0.30,
};

export function computeTwoLayerRisk(
  weightedSeverityScore: number | null | undefined,
  assumptions: RiskAssumptions = DEFAULT_RISK_ASSUMPTIONS
): TwoLayerFinancialRisk {
  const hasAnalysis =
    weightedSeverityScore !== null && weightedSeverityScore !== undefined;
  const score = Math.max(0, weightedSeverityScore ?? 0);

  // Locked NLP-driven parameters (never user-adjustable)
  const penaltyRate = hasAnalysis ? Math.min(0.06, score * 0.005) : 0; // max 6.0%
  const lockedBiasPenaltyPct = Number((penaltyRate * 100).toFixed(1));
  const incrementalAttritionProb = hasAnalysis
    ? Math.min(0.35, score * 0.025)
    : 0;
  const promotionDelayYears = hasAnalysis ? Number((score * 0.12).toFixed(2)) : 0;

  const riskTier: TwoLayerFinancialRisk['riskTier'] =
    score === 0
      ? 'Low'
      : score <= 4
      ? 'Moderate'
      : score <= 8
      ? 'High'
      : 'Critical';

  const {
    baseSalary,
    horizonYears,
    baselineGrowthRate,
    discountRate,
    replacementMultiplier,
    cohortSize,
    cohortPrevalenceRate,
  } = assumptions;

  const biasedGrowthRate = Math.max(0, baselineGrowthRate - penaltyRate);
  const expectedTurnoverCostPerSeat = Math.round(
    baseSalary * replacementMultiplier * incrementalAttritionProb
  );
  const affectedSeats = cohortSize * cohortPrevalenceRate;

  const trajectory: TrajectoryPoint[] = [];
  let cumulativeGap = 0;
  let cumulativeNpvLoss = 0;

  for (let t = 0; t <= horizonYears; t++) {
    const baseline = Math.round(baseSalary * Math.pow(1 + baselineGrowthRate, t));
    const biasAdjusted = Math.round(
      baseSalary * Math.pow(1 + biasedGrowthRate, t)
    );
    const annualGap = baseline - biasAdjusted;

    if (t > 0) {
      cumulativeGap += annualGap;
      cumulativeNpvLoss += annualGap / Math.pow(1 + discountRate, t);
    }

    const cohortExposure =
      t === 0
        ? 0
        : Math.round(
            affectedSeats * (cumulativeNpvLoss + expectedTurnoverCostPerSeat)
          );

    trajectory.push({
      year: t,
      baseline,
      biasAdjusted,
      annualGap,
      cumulativeGap,
      cohortExposure,
    });
  }

  const endPoint = trajectory[trajectory.length - 1];
  const annualWageGap = trajectory[1]?.annualGap ?? 0;
  const promotionDragCost = Math.round(
    baseSalary * 0.12 * promotionDelayYears
  );

  const cohortAnnualizedExposure = Math.round(
    affectedSeats * (annualWageGap + expectedTurnoverCostPerSeat)
  );
  const cohortHorizonExposure = Math.round(
    affectedSeats * (cumulativeNpvLoss + expectedTurnoverCostPerSeat)
  );

  const calibrationAction =
    riskTier === 'Low'
      ? 'Cleared for standard compensation cycle'
      : riskTier === 'Moderate'
      ? 'Recommend behavioral rewrite prior to calibration'
      : riskTier === 'High'
      ? 'Hold compensation lock — HRBP calibration review required'
      : 'Critical disparate-impact flag — escalate to People Analytics & Legal';

  return {
    hasAnalysis,
    weightedSeverityScore: score,
    riskTier,
    lockedBiasPenaltyPct,
    individual: {
      annualWageGap,
      promotionDelayYears,
      promotionDragCost,
      cumulativeNpvLoss: Math.round(cumulativeNpvLoss),
      baselineEndSalary: endPoint.baseline,
      biasEndSalary: endPoint.biasAdjusted,
      endYearGap: endPoint.annualGap,
      trajectory,
    },
    company: {
      incrementalAttritionProb,
      expectedTurnoverCostPerSeat,
      cohortAnnualizedExposure,
      cohortHorizonExposure,
      calibrationAction,
    },
  };
}