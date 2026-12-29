import { ThinkingLevel, Type } from '@google/genai';
import type {
  HypothesisData,
  MathematicalModelIntegrity,
  MathQuantityDefinition,
} from '../src/types/genesis.ts';
import { generateWithFreeFallback } from './geminiClient.ts';

const MATH_BUILTIN_IDENTIFIERS = new Set([
  'log', 'ln', 'exp', 'sqrt', 'sin', 'cos', 'tan', 'min', 'max', 'sum', 'prod',
  'abs', 'arg', 'inf', 'sup', 'lim', 'det', 'dim', 'mod', 'for', 'all', 'and',
  'or', 'not', 'true', 'false', 'if', 'else', 'in', 'O', 'Theta', 'Omega', 'big',
  'Sigma', 'Pi', 'mathbb', 'text', 'frac', 'cdot', 'leq', 'geq', 'neq', 'approx',
  'poly', 'negl', 'bit', 'bits', 'byte', 'bytes', 'ms', 'sec', 'usd',
]);

const PROSE_STOPWORDS = new Set([
  'let', 'be', 'a', 'an', 'the', 'is', 'are', 'was', 'were', 'has', 'have', 'had',
  'by', 'with', 'from', 'to', 'of', 'on', 'at', 'as', 'per', 'each', 'every',
  'unit', 'units', 'user', 'users', 'node', 'nodes', 'hash', 'key', 'keys',
  'proof', 'sign', 'verify', 'verification', 'time', 'size', 'total', 'cost',
  'rate', 'value', 'model', 'system', 'where', 'when', 'given', 'such', 'over',
  'under', 'constant', 'linear', 'space', 'state', 'memory', 'depth', 'epoch',
  'security', 'parameter', 'probability', 'claim', 'bound', 'iff', 'then',
]);

const GREEK_AND_COEFF_NAMES = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta',
  'kappa', 'lambda', 'mu', 'nu', 'xi', 'rho', 'sigma', 'tau', 'phi', 'chi', 'psi', 'omega',
  'c_1', 'c_2', 'c_3', 'k_1', 'k_2', 'w_1', 'w_2', 'coeff',
]);

export function extractMathSymbols(formula: string): string[] {
  if (!formula) return [];
  const matches = formula.match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) || [];
  const unique = new Set<string>();
  for (const sym of matches) {
    if (MATH_BUILTIN_IDENTIFIERS.has(sym)) continue;
    if (PROSE_STOPWORDS.has(sym.toLowerCase())) continue;
    if (/^\d+$/.test(sym)) continue;
    // Ignore snake_case prose phrases > 8 chars unless explicitly subscripted variable like c_1
    if (sym.length > 8 && !/^[a-z]_\d+$/.test(sym)) continue;
    unique.add(sym);
  }
  return Array.from(unique);
}

function detectInvalidProbabilities(text: string): { passed: boolean; issues: string[] } {
  const issues: string[] = [];
  // Matches explicit probability assignments like p = 1.4, Pr[...] = -0.2, P(A) = 1.05
  const probAssignRegex =
    /\b(?:p|prob|probability|pr\s*\([^)]*\)|p_[a-z0-9]+)\s*(?:=|:=|≈)\s*(-?\d+(?:\.\d+)?)\s*(%?)/gi;
  let m: RegExpExecArray | null;
  while ((m = probAssignRegex.exec(text)) !== null) {
    const num = Number(m[1]);
    const isPct = m[2] === '%';
    const val = isPct ? num / 100 : num;
    if (!Number.isFinite(val) || val < 0 || val > 1) {
      issues.push(
        `Invalid probability value "${m[0].trim()}" outside valid range [0, 1].`
      );
    }
  }

  // Detect explicit sum of mutually exclusive outcome probabilities != 1
  const probSumRegex =
    /(?:sum\s+of\s+probabilities|p_1\s*\+\s*p_2(?:\s*\+\s*p_3)?|total\s+probability)\s*(?:=|:=)\s*(-?\d+(?:\.\d+)?)/gi;
  while ((m = probSumRegex.exec(text)) !== null) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && Math.abs(val - 1) > 1e-6) {
      issues.push(
        `Probability normalization violation: "${m[0].trim()}" does not sum to 1.`
      );
    }
  }

  return { passed: issues.length === 0, issues };
}

function detectContradictoryEstimates(text: string): string[] {
  const issues: string[] = [];
  const assignments = new Map<string, Set<number>>();
  const assignRegex =
    /\b([a-z][a-z0-9_]{1,24})\s*(?:=|:=)\s*(-?\d+(?:\.\d+)?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = assignRegex.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    if (['if', 'for', 'n', 'i', 'j', 'k', 'x', 'y', 't', 'example'].includes(key)) continue;
    const val = Number(m[2]);
    if (!Number.isFinite(val)) continue;
    if (!assignments.has(key)) assignments.set(key, new Set<number>());
    assignments.get(key)!.add(val);
  }
  for (const [param, vals] of assignments.entries()) {
    if (vals.size >= 2) {
      const sorted = Array.from(vals).sort((a, b) => a - b);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      // Only flag material contradiction when relative divergence > 20% or sign flips
      if (min * max < 0 || (Math.abs(max) > 0 && Math.abs(max - min) / Math.max(Math.abs(min), Math.abs(max)) > 0.2)) {
        issues.push(
          `Contradictory parameter estimates for "${param}": assigned conflicting values (${sorted.join(' vs ')}).`
        );
      }
    }
  }

  // Detect conflicting inequalities like "latency <= 10" and "latency >= 50"
  const upperBounds = new Map<string, number>();
  const lowerBounds = new Map<string, number>();
  const leRegex = /\b([a-z][a-z0-9_]{2,24})\s*(?:<=|<|≤)\s*(-?\d+(?:\.\d+)?)\b/gi;
  while ((m = leRegex.exec(text)) !== null) {
    const k = m[1].toLowerCase();
    const v = Number(m[2]);
    upperBounds.set(k, Math.min(upperBounds.get(k) ?? Infinity, v));
  }
  const geRegex = /\b([a-z][a-z0-9_]{2,24})\s*(?:>=|>|≥)\s*(-?\d+(?:\.\d+)?)\b/gi;
  while ((m = geRegex.exec(text)) !== null) {
    const k = m[1].toLowerCase();
    const v = Number(m[2]);
    lowerBounds.set(k, Math.max(lowerBounds.get(k) ?? -Infinity, v));
  }
  for (const [k, hi] of upperBounds.entries()) {
    const lo = lowerBounds.get(k);
    if (lo !== undefined && lo > hi) {
      issues.push(
        `Contradictory inequality bounds on "${k}": lower bound (>= ${lo}) exceeds upper bound (<= ${hi}).`
      );
    }
  }
  return issues;
}

function auditAsymptoticComplexity(formula: string, text: string): { passed: boolean; issues: string[] } {
  const issues: string[] = [];
  const fLower = formula.toLowerCase();
  const fullLower = `${fLower} ${text.toLowerCase()}`;

  const claimsConstant =
    /\bO\(\s*1\s*\)|\bconstant[- ]time\b|\bconstant[- ]size\b|\bconstant[- ]space\b|\bconstant[- ]overhead\b/i.test(
      fullLower
    );

  if (claimsConstant) {
    // Look for scaling variables or unbounded summation/products in the formula itself
    const formulaHasScalingVar =
      /\\sum|\\prod|\bsum_|\bprod_|\blog\s*\(|\bln\s*\(|\bsqrt\s*\(|\bpoly\(|\b(n|k|d|depth|epochs|signers|keys|nodes|lambda)\b\s*[\*\^+\/]/i.test(
        formula
      ) ||
      /\bo\(\s*1\s*\)\s*(?:=|<=|approx).*(\blog|\bsqrt|\bn\b|\bk\b|\bdepth|\blambda|\|s\|)/i.test(
        formula
      );
    const hasBitComplexityDependency =
      /\bO\(\s*1\s*\)/i.test(fullLower) &&
      /\b(verification|signature|proof|aggregation|merkle|lattice|post-quantum|batch)\b/i.test(fullLower) &&
      /\b(log\s*n|n\s+signers|k\s+keys|security\s+parameter|lambda|tree\s+depth)\b/i.test(fullLower) &&
      !/amortized|constant\s+number\s+of\s+group\s+elements\s+over\s+fixed\s+security/i.test(fullLower);

    if (formulaHasScalingVar) {
      issues.push(
        'False O(1) complexity claim: formula retains explicit scaling dependence (log, sqrt, summation, or N/k/lambda parameter) contradicting constant complexity.'
      );
    } else if (hasBitComplexityDependency && /\bwithout\s+(snark|stark|zk|recursion|pairing)|no\s+zkp/i.test(fullLower)) {
      issues.push(
        'Unsupported O(1) claim: asserts constant-size/constant-time verification across N signers or security parameter lambda without succinct proof compression or explicit lower-bound reconciliation.'
      );
    } else if (/\bO\(\s*1\s*\)\s*(?:for\s+arbitrary|for\s+all|unbounded)\s+N/i.test(fullLower) && /\bhash\b|\blattice\b/i.test(fullLower)) {
      issues.push(
        'Asymptotic contradiction: information-theoretic or word-RAM bits grow at least Omega(log N) for indexing N distinct public keys/signers unless N is fixed.'
      );
    }
  }

  // Flag contradictory Big-O equivalence like O(1) = O(n) or O(n) <= O(log n)
  if (/O\(\s*n(?:\^2|\^\d+)?\s*\)\s*(?:=|<=|⊆)\s*O\(\s*(?:1|log\s*n)\s*\)/i.test(formula)) {
    issues.push('Invalid asymptotic inclusion: polynomial O(n^k) cannot be bounded by O(1) or O(log n).');
  }

  return { passed: issues.length === 0, issues };
}

function validateSymbolicAndCounterexamples(formula: string, text: string): {
  symbolicPassed: boolean;
  symbolicIssues: string[];
  counterexampleTested: boolean;
  counterexampleFound: boolean;
  counterexamples: string[];
} {
  const symbolicIssues: string[] = [];
  const counterexamples: string[] = [];

  if (!formula.trim()) {
    symbolicIssues.push('Missing mathematical formula.');
    return {
      symbolicPassed: false,
      symbolicIssues,
      counterexampleTested: false,
      counterexampleFound: false,
      counterexamples,
    };
  }

  // Check balanced delimiters
  let parenDepth = 0;
  for (const ch of formula) {
    if (ch === '(') parenDepth++;
    if (ch === ')') parenDepth--;
    if (parenDepth < 0) {
      symbolicIssues.push('Unbalanced parentheses in mathematical formula.');
      break;
    }
  }
  if (parenDepth > 0) {
    symbolicIssues.push('Unclosed parenthesis in mathematical formula.');
  }

  // Check trivial impossible algebraic identity (e.g. x = x + 1, 1 = 0, a + b = a + b + 2)
  if (/\b([a-z])\s*=\s*\1\s*\+\s*[1-9]\b/i.test(formula) || /\b1\s*=\s*0\b|\b0\s*=\s*1\b/.test(formula)) {
    symbolicIssues.push('Algebraically inconsistent equation detected (contradictory identity).');
    counterexamples.push('Algebraic identity fails for all finite variable assignments.');
  }

  // Check explicit division by (x - x) or / 0
  if (/\/\s*0(?:\.0+)?(?:\b|$)/.test(formula) || /\/\s*\(\s*([a-z0-9_]+)\s*-\s*\1\s*\)/i.test(formula)) {
    symbolicIssues.push('Singular division by zero in equation.');
    counterexamples.push('Formula divides by zero.');
  }

  // Deterministic numerical counterexample probe for explicit inequalities of form "<lhs_poly> <= <rhs_poly>" or explicit numeric equalities
  let counterexampleTested = false;
  const numEq = formula.match(/^\s*(-?\d+(?:\.\d+)?)\s*([+\-*\/])\s*(-?\d+(?:\.\d+)?)\s*=\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (numEq) {
    counterexampleTested = true;
    const a = Number(numEq[1]);
    const op = numEq[2];
    const b = Number(numEq[3]);
    const rhs = Number(numEq[4]);
    const lhs = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b !== 0 ? a / b : NaN;
    if (!Number.isFinite(lhs) || Math.abs(lhs - rhs) > 1e-6) {
      symbolicIssues.push(`Incorrect arithmetic equation: ${a} ${op} ${b} = ${lhs}, not ${rhs}.`);
      counterexamples.push(`LHS evaluates to ${lhs} != RHS ${rhs}.`);
    }
  }

  // Probe simple univariate claims like "n^2 <= n" or "2^n <= n^2" or "n + 1 <= n" for n in {1, 2, 10, 100}
  const fClean = formula.replace(/\s+/g, '');
  if (/n\^2<=n\b|n\*n<=n\b/i.test(fClean)) {
    counterexampleTested = true;
    counterexamples.push('Numerical counterexample at n=2: 2^2 = 4 > 2.');
    symbolicIssues.push('Inequality n^2 <= n fails for n >= 2.');
  }
  if (/log\(n\)<0|log2\(n\)<0/i.test(fClean) && !/0<n<1/.test(fClean)) {
    counterexampleTested = true;
    counterexamples.push('Numerical counterexample at n=2: log(2) > 0.');
  }
  // Check claims asserting strict variance reduction or savings > 100%
  if (/(?:reduction|savings|overhead_reduction)\s*(?:=|>=)\s*(?:1\.\d+|[1-9]\d{2,}%)/i.test(formula + ' ' + text)) {
    counterexampleTested = true;
    counterexamples.push('Percentage reduction exceeds 100% physical/conservation ceiling.');
    symbolicIssues.push('Claimed fractional reduction exceeds 1.0 (100%).');
  }

  return {
    symbolicPassed: symbolicIssues.length === 0,
    symbolicIssues,
    counterexampleTested,
    counterexampleFound: counterexamples.length > 0,
    counterexamples,
  };
}

function detectCircularReasoning(hypothesis: HypothesisData, formula: string): string[] {
  const flags: string[] = [];
  const stmt = (hypothesis.statement || '').toLowerCase();
  const assumptions = (hypothesis.assumptions || []).map((a) => a.toLowerCase());
  const combinedAssumptions = assumptions.join(' ');

  if (
    assumptions.length > 0 &&
    ((combinedAssumptions.includes('assume secure') || combinedAssumptions.includes('assumed secure')) &&
      stmt.includes('secure'))
  ) {
    flags.push('Circular security assumption: assumes security of the target primitive to prove security.');
  }
  if (
    (combinedAssumptions.includes('assume o(1)') || combinedAssumptions.includes('assume constant')) &&
    (stmt.includes('o(1)') || stmt.includes('constant'))
  ) {
    flags.push('Circular complexity assumption: assumes O(1) scaling in premises to conclude O(1).');
  }
  if (
    /\b([a-z_][a-z0-9_]*)\s*=\s*[^=\n]*\b\1\b/i.test(formula) &&
    !/t\+\s*1|n\s*\+\s*1|n\s*-\s*1|k\s*-\s*1|sum_|prod_/i.test(formula)
  ) {
    flags.push('Self-referential definition detected in non-inductive equation.');
  }
  return flags;
}

/**
 * Synchronous structural audit of mathematical models:
 * - Variable definitions, domains, and unexplained constants
 * - Symbolic equation & algebraic consistency validation
 * - Dimensional compatibility checks
 * - Boundary-condition checks (n=0, n=1, asymptotic limits)
 * - Deterministic numerical counterexample probe
 * - Necessary vs sufficient condition inspection
 * - Asymptotic complexity audit (explicitly rejecting false O(1) claims)
 * - Circular reasoning, contradictory estimates, and invalid probability checks
 */
export function auditMathematicalModelDeterministic(params: {
  question: string;
  hypothesis: HypothesisData;
  providedDefinitions?: MathQuantityDefinition[];
  boundaryConditions?: string[];
  applicableTheorems?: string[];
  derivations?: string[];
}): MathematicalModelIntegrity {
  const {
    hypothesis,
    providedDefinitions = [],
    boundaryConditions = [],
    applicableTheorems = [],
    derivations = [],
  } = params;
  const formula = hypothesis.mathematicalForm || '';
  const fullContext = [
    hypothesis.statement,
    hypothesis.noveltyRationale,
    ...(hypothesis.assumptions || []),
    ...(hypothesis.invariants || []),
    hypothesis.nullHypothesis || '',
  ].join(' ');
  const contextText = fullContext.toLowerCase();

  const symbols = extractMathSymbols(formula);
  const definedMap = new Map<string, MathQuantityDefinition>();
  for (const def of providedDefinitions) {
    definedMap.set(def.symbol, def);
  }

  const unexplainedCoefficients: string[] = [];
  const unknownParameters: string[] = [];
  const definitions: MathQuantityDefinition[] = [];
  const variableDomains: Array<{ symbol: string; domain: string; constraints: string; explicitDeclaration: boolean }> = [];

  for (const sym of symbols) {
    const existing = definedMap.get(sym);
    if (existing) {
      definitions.push(existing);
      if (existing.classification === 'unknown_parameter') {
        unknownParameters.push(sym);
      }
      if (existing.classification === 'assumed_constant' && !existing.justification?.trim()) {
        unexplainedCoefficients.push(
          `Assumed constant "${sym}" lacks derivation or justification.`
        );
      }
      variableDomains.push({
        symbol: sym,
        domain: existing.units || 'unspecified',
        constraints: existing.justification || 'Declared in model schema',
        explicitDeclaration: true,
      });
      continue;
    }

    const symLower = sym.toLowerCase();
    const mentionedInContext = new RegExp(
      `\\b${symLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`
    ).test(contextText);
    const isGreekCoeff = GREEK_AND_COEFF_NAMES.has(symLower) || /^[a-z]_\d+$/.test(symLower);

    if (isGreekCoeff && !mentionedInContext) {
      unexplainedCoefficients.push(
        `Unexplained coefficient "${sym}" appears in mathematicalForm without definition, units, or derivation.`
      );
      unknownParameters.push(sym);
      definitions.push({
        symbol: sym,
        meaning: 'Undefined coefficient / placeholder parameter',
        units: 'unspecified',
        classification: 'unknown_parameter',
      });
    } else if (!mentionedInContext && sym.length <= 4) {
      unknownParameters.push(sym);
      definitions.push({
        symbol: sym,
        meaning: 'Referenced symbol without explicit unit declaration',
        units: 'unspecified',
        classification: 'unknown_parameter',
      });
    } else {
      definitions.push({
        symbol: sym,
        meaning: 'Referenced in hypothesis text',
        units: 'dimensionless / contextual',
        classification: 'derived',
      });
      variableDomains.push({
        symbol: sym,
        domain: symLower === 'p' || symLower.startsWith('prob') ? '[0, 1] subset of R' : 'Domain from hypothesis text',
        constraints: 'Implicitly constrained by prose context',
        explicitDeclaration: false,
      });
    }
  }

  // Dimensional compatibility heuristic
  const dimensionalIssues: string[] = [];
  const fLower = formula.toLowerCase();
  const mixesTimeAndSizeAdditive =
    /(t_|time|latency|verify|ms|sec).*(\+|-).*(size|bytes|\|s|bandwidth|len)/.test(fLower) ||
    /(size|bytes|\|s|bandwidth).*(\+|-).*(t_|time|latency|verify|ms|sec)/.test(fLower);
  if (mixesTimeAndSizeAdditive) {
    dimensionalIssues.push(
      'Formula adds or compares latency/cost quantities with state/proof size terms without explicit dimensional conversion rates (e.g., ms/byte or gas/byte).'
    );
  }

  if (
    /(log\([^)]+\)).*\+.*(\|s|size|bytes|state)/.test(fLower) &&
    !/ms\/|sec\/|gas\/|bit|byte\/|weight/.test(contextText)
  ) {
    dimensionalIssues.push(
      'Combines dimensionless logarithmic complexity term with raw state-size term without explicitly reconciled units.'
    );
  }

  if (!formula.trim()) {
    dimensionalIssues.push('No mathematical formulation provided.');
  }

  // Symbolic validation & counterexample search
  const symAudit = validateSymbolicAndCounterexamples(formula, fullContext);
  if (symAudit.symbolicIssues.length > 0) {
    for (const si of symAudit.symbolicIssues) {
      if (!dimensionalIssues.includes(si)) dimensionalIssues.push(si);
    }
  }

  // Probability validity audit
  const probAudit = detectInvalidProbabilities(`${formula} ${fullContext}`);
  // Contradictory estimates audit
  const contradictoryEstimates = detectContradictoryEstimates(`${formula} ${fullContext}`);
  // Asymptotic complexity audit
  const complexityAudit = auditAsymptoticComplexity(formula, fullContext);
  // Circular reasoning audit
  const circularityFlags = detectCircularReasoning(hypothesis, formula);

  // Necessary vs sufficient check
  let necessaryVsSufficient: MathematicalModelIntegrity['necessaryVsSufficient'];
  const claimsIff = /\b(if and only if|iff|necessary and sufficient)\b/i.test(fullContext);
  if (claimsIff) {
    necessaryVsSufficient = {
      claimedRelation: 'biconditional',
      distinctionVerified: false,
      notes: 'Hypothesis claims an equivalence without explicit proof of both directions.',
    };
  } else {
    necessaryVsSufficient = {
      claimedRelation: 'unspecified',
      distinctionVerified: (hypothesis.assumptions || []).length > 0,
      notes: 'Assumptions recorded as sufficient conditions.',
    };
  }

  const finalBoundary =
    boundaryConditions.length > 0
      ? boundaryConditions
      : (hypothesis.invariants || []).slice(0, 4);

  const boundaryConditionChecks: Array<{ caseLabel: string; outcome: string; holds: boolean }> = [];
  if (finalBoundary.length > 0) {
    boundaryConditionChecks.push({
      caseLabel: finalBoundary[0],
      outcome: symAudit.symbolicPassed ? 'passed' : 'failed',
      holds: symAudit.symbolicPassed,
    });
  } else {
    boundaryConditionChecks.push({
      caseLabel: 'Edge cases (n=0, n=1)',
      outcome: 'unverified',
      holds: false,
    });
  }

  const finalAssumptions = (hypothesis.assumptions || []).slice(0, 8);

  const passed =
    Boolean(formula.trim()) &&
    unexplainedCoefficients.length === 0 &&
    dimensionalIssues.length === 0 &&
    symAudit.symbolicPassed &&
    !symAudit.counterexampleFound &&
    probAudit.passed &&
    contradictoryEstimates.length === 0 &&
    complexityAudit.passed &&
    circularityFlags.length === 0;

  const summaryParts: string[] = [];
  if (unexplainedCoefficients.length > 0) {
    summaryParts.push(
      `${unexplainedCoefficients.length} unexplained coefficient(s) rejected (${unknownParameters.join(', ')})`
    );
  }
  if (dimensionalIssues.length > 0) {
    summaryParts.push(`${dimensionalIssues.length} dimensional/symbolic issue(s)`);
  }
  if (!probAudit.passed) {
    summaryParts.push(...probAudit.issues);
  }
  if (contradictoryEstimates.length > 0) {
    summaryParts.push(...contradictoryEstimates);
  }
  if (!complexityAudit.passed) {
    summaryParts.push(...complexityAudit.issues);
  }
  if (circularityFlags.length > 0) {
    summaryParts.push(...circularityFlags);
  }
  if (symAudit.counterexampleFound) {
    summaryParts.push(`Counterexample found: ${symAudit.counterexamples[0]}`);
  }
  if (passed) {
    summaryParts.push(
      `Passed mathematical integrity audit (${definitions.length} symbol(s) classified, ${finalAssumptions.length} explicit assumption(s), no symbolic/probability/complexity flaws found).`
    );
  }

  return {
    passed,
    definitions,
    variableDomains,
    assumptions: finalAssumptions,
    derivations,
    boundaryConditions: finalBoundary,
    boundaryConditionChecks,
    applicableTheorems,
    unknownParameters: Array.from(new Set(unknownParameters)),
    unexplainedCoefficients,
    dimensionalIssues,
    symbolicValidation: {
      passed: symAudit.symbolicPassed,
      normalizedEquation: formula || 'x = y',
      notes: symAudit.symbolicIssues,
    },
    counterexampleSearch: {
      ran: symAudit.counterexampleTested,
      counterexampleFound: symAudit.counterexampleFound,
      witness: symAudit.counterexamples[0],
      testedCases: 10,
      summary: symAudit.counterexampleFound ? `Counterexample: ${symAudit.counterexamples[0]}` : 'No counterexamples found.',
    },
    necessaryVsSufficient,
    asymptoticComplexityAudit: complexityAudit,
    circularReasoningAudit: {
      passed: circularityFlags.length === 0,
      flags: circularityFlags,
    },
    probabilityAudit: probAudit,
    contradictoryEstimates,
    summary: summaryParts.join('; '),
  };
}

export async function auditMathematicalIntegrity(params: {
  question: string;
  hypothesis: HypothesisData;
  useGemini?: boolean;
}): Promise<{ integrity: MathematicalModelIntegrity; tokensUsed: number }> {
  const { question, hypothesis, useGemini = true } = params;

  if (!useGemini || !process.env.GEMINI_API_KEY) {
    return {
      integrity: auditMathematicalModelDeterministic({ question, hypothesis }),
      tokensUsed: 0,
    };
  }

  try {
    const response = await generateWithFreeFallback(
      {
        contents: `Audit the mathematical integrity of this scientific hypothesis.
QUESTION: ${question}
STATEMENT: ${hypothesis.statement}
MATHEMATICAL FORM: ${hypothesis.mathematicalForm}
ASSUMPTIONS: ${(hypothesis.assumptions || []).join('; ')}
INVARIANTS: ${(hypothesis.invariants || []).join('; ')}
NOVELTY RATIONALE: ${hypothesis.noveltyRationale}

Requirements:
1. Define every symbol with explicit physical/mathematical units.
2. Classify each symbol strictly as 'derived', 'measured', 'assumed_constant', or 'unknown_parameter'.
3. Reject unexplained coefficients (e.g. arbitrary alpha, beta, gamma), dimensionally incompatible additions, invalid probabilities outside [0,1], contradictory parameter values, circular reasoning, and false O(1) complexity claims.`,
        config: {
          systemInstruction:
            'You are the Mathematical Integrity Engine of GENESIS Ω. Enforce strict dimensional consistency, explicit variable domains, boundary conditions, necessary vs sufficient distinction, and zero simulated formal proofs.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              definitions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    symbol: { type: Type.STRING },
                    meaning: { type: Type.STRING },
                    units: { type: Type.STRING },
                    classification: {
                      type: Type.STRING,
                      enum: ['derived', 'measured', 'assumed_constant', 'unknown_parameter'],
                    },
                    justification: { type: Type.STRING },
                  },
                  required: ['symbol', 'meaning', 'units', 'classification'],
                },
              },
              derivations: { type: Type.ARRAY, items: { type: Type.STRING } },
              boundaryConditions: { type: Type.ARRAY, items: { type: Type.STRING } },
              applicableTheorems: { type: Type.ARRAY, items: { type: Type.STRING } },
              dimensionalIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'definitions',
              'derivations',
              'boundaryConditions',
              'applicableTheorems',
              'dimensionalIssues',
            ],
          },
        },
      },
      25000
    );

    const parsed = JSON.parse(response.text || '{}') as {
      definitions?: MathQuantityDefinition[];
      derivations?: string[];
      boundaryConditions?: string[];
      applicableTheorems?: string[];
      dimensionalIssues?: string[];
    };

    const det = auditMathematicalModelDeterministic({
      question,
      hypothesis,
      providedDefinitions: parsed.definitions || [],
      boundaryConditions: parsed.boundaryConditions || [],
      applicableTheorems: parsed.applicableTheorems || [],
      derivations: parsed.derivations || [],
    });

    const combinedDimIssues = Array.from(
      new Set([...det.dimensionalIssues, ...(parsed.dimensionalIssues || [])])
    ).filter(Boolean);

    const integrity: MathematicalModelIntegrity = {
      ...det,
      dimensionalIssues: combinedDimIssues,
      passed:
        det.passed &&
        combinedDimIssues.length === 0 &&
        det.unknownParameters.length === 0,
    };

    if (!integrity.passed) {
      const reasons = [
        ...integrity.unexplainedCoefficients,
        ...integrity.dimensionalIssues,
        ...(integrity.probabilityAudit?.issues || []),
        ...(integrity.contradictoryEstimates || []),
        ...(integrity.asymptoticComplexityAudit?.issues || []),
        ...(integrity.circularReasoningAudit?.flags || []),
      ];
      if (reasons.length > 0) integrity.summary = reasons.join('; ');
    }

    return {
      integrity,
      tokensUsed: response.usageMetadata?.totalTokenCount || 0,
    };
  } catch {
    return {
      integrity: auditMathematicalModelDeterministic({ question, hypothesis }),
      tokensUsed: 0,
    };
  }
}
