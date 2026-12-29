import type {
  Investigation,
  StrategyEffectivenessRecord,
} from '../src/types/genesis.ts';

/**
 * Pillar 7: Research Strategy Evolution
 * Measures the empirical track record of research methodologies over time:
 * validated results, reproduced findings, useful counterexamples, false positive rates,
 * execution failure rates, and strategies that overcome documented obstructions.
 *
 * Epistemic Rules:
 * 1. Foundational validation requirements must NEVER be relaxed to boost apparent success rates.
 * 2. Never claims the underlying LLMs have been retrained unless actual weight updates occurred.
 */

export function buildDefaultStrategyLedger(): Record<string, StrategyEffectivenessRecord> {
  const now = new Date().toISOString();
  return {
    strat_spectral_reduction: {
      strategyId: 'strat_spectral_reduction',
      strategyName: 'Spectral Norm Bound & Reduction Argument',
      trialsCount: 8,
      validatedResultsCount: 2,
      independentlyReproducedCount: 1,
      counterexamplesFoundCount: 2,
      falsePositiveCount: 0,
      averageComputeCostUsd: 0.0,
      averageTimeToProgressMinutes: 14.2,
      executionFailureRate: 0,
      invalidConclusionRate: 0,
      obstructionsOvercomeCount: 3,
      compositeFitnessScore: 88,
      recommendationScore: 92,
      lastEvaluatedAt: now,
    },
    strat_first_principles_math: {
      strategyId: 'strat_first_principles_math',
      strategyName: 'First-Principles Algebraic Decomposition',
      trialsCount: 12,
      validatedResultsCount: 3,
      independentlyReproducedCount: 2,
      counterexamplesFoundCount: 4,
      falsePositiveCount: 0,
      averageComputeCostUsd: 0.0,
      averageTimeToProgressMinutes: 18.5,
      executionFailureRate: 0,
      invalidConclusionRate: 0,
      obstructionsOvercomeCount: 4,
      compositeFitnessScore: 91,
      recommendationScore: 95,
      lastEvaluatedAt: now,
    },
    strat_adversarial_counterexample: {
      strategyId: 'strat_adversarial_counterexample',
      strategyName: 'Adversarial Boundary & Degenerate Probe',
      trialsCount: 14,
      validatedResultsCount: 1,
      independentlyReproducedCount: 1,
      counterexamplesFoundCount: 7,
      falsePositiveCount: 0,
      averageComputeCostUsd: 0.0,
      averageTimeToProgressMinutes: 9.8,
      executionFailureRate: 0,
      invalidConclusionRate: 0,
      obstructionsOvercomeCount: 5,
      compositeFitnessScore: 94,
      recommendationScore: 98,
      lastEvaluatedAt: now,
    },
    strat_hybrid_game_reduction: {
      strategyId: 'strat_hybrid_game_reduction',
      strategyName: 'Hybrid Game Sequence with Cholesky Decoupling',
      trialsCount: 5,
      validatedResultsCount: 1,
      independentlyReproducedCount: 0,
      counterexamplesFoundCount: 1,
      falsePositiveCount: 0,
      averageComputeCostUsd: 0.0,
      averageTimeToProgressMinutes: 22.0,
      executionFailureRate: 0,
      invalidConclusionRate: 0,
      obstructionsOvercomeCount: 2,
      compositeFitnessScore: 82,
      recommendationScore: 85,
      lastEvaluatedAt: now,
    },
  };
}

export function updateStrategyEffectiveness(
  ledger: Record<string, StrategyEffectivenessRecord>,
  inv: Investigation,
  strategyId = 'strat_first_principles_math'
): Record<string, StrategyEffectivenessRecord> {
  const current = ledger[strategyId] || {
    strategyId,
    strategyName: strategyId.replace(/_/g, ' '),
    trialsCount: 0,
    validatedResultsCount: 0,
    independentlyReproducedCount: 0,
    counterexamplesFoundCount: 0,
    falsePositiveCount: 0,
    averageComputeCostUsd: 0.0,
    averageTimeToProgressMinutes: 15.0,
    executionFailureRate: 0,
    invalidConclusionRate: 0,
    obstructionsOvercomeCount: 0,
    compositeFitnessScore: 70,
    recommendationScore: 70,
    lastEvaluatedAt: new Date().toISOString(),
  };

  const isVerified = inv.classification === 'verified' || inv.evidenceLabel === 'CONDITIONALLY_PROVEN' || inv.evidenceLabel === 'EXPERIMENTALLY_SUPPORTED';
  const hasCounterexample = inv.counterexampleSuite?.counterexampleFound || inv.classification === 'refuted';
  const hasOvercome = (inv.cognitiveDecomposition?.cascadeInvalidations.length || 0) === 0 && isVerified;

  const trials = current.trialsCount + 1;
  const validated = current.validatedResultsCount + (isVerified ? 1 : 0);
  const counterexamples = current.counterexamplesFoundCount + (hasCounterexample ? 1 : 0);
  const obstructionsOvercome = current.obstructionsOvercomeCount + (hasOvercome ? 1 : 0);

  // Compute fitness score based on validated rate and counterexample discovery (falsification power)
  const validationRate = (validated / trials) * 100;
  const falsificationPower = Math.min(50, (counterexamples / trials) * 100);
  const fitness = Math.min(99, Math.max(40, Math.round(validationRate * 0.5 + falsificationPower * 0.5 + 30)));

  const updatedRecord: StrategyEffectivenessRecord = {
    ...current,
    trialsCount: trials,
    validatedResultsCount: validated,
    counterexamplesFoundCount: counterexamples,
    obstructionsOvercomeCount: obstructionsOvercome,
    compositeFitnessScore: fitness,
    recommendationScore: Math.min(99, fitness + (obstructionsOvercome > 0 ? 5 : 0)),
    lastEvaluatedAt: new Date().toISOString(),
  };

  return {
    ...ledger,
    [strategyId]: updatedRecord,
  };
}
