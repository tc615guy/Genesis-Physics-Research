import JSZip from 'jszip';
import type {
  ExperimentRun,
  Investigation,
  ResearchPriority,
  UsageSummary,
} from '../types/genesis.ts';

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'investigation'
  );
}

export function buildExportFiles(
  investigations: Investigation[],
  experiments: ExperimentRun[],
  priorities: ResearchPriority[],
  usage: UsageSummary
): Record<string, string> {
  const files: Record<string, string> = {};

  const verifiedCount = investigations.filter((i) => i.classification === 'verified').length;
  const untestedCount = investigations.filter((i) => i.classification === 'untested').length;
  const refutedCount = investigations.filter((i) => i.classification === 'refuted').length;

  files['README.md'] = `# GENESIS BRAIN — Research Archive

Autonomous scientific discovery archive exported from GENESIS BRAIN.

## Epistemic Summary
- Total Investigations: ${investigations.length}
- Verified Discoveries (simulation-corroborated): ${verifiedCount}
- Refuted Hypotheses (falsified in sandbox): ${refutedCount}
- Untested / Inconclusive: ${untestedCount + investigations.filter((i) => i.classification === 'inconclusive').length}
- Isolated Python Experiments Executed: ${experiments.length}
- Queued Research Priorities: ${priorities.filter((p) => p.status === 'queued').length}

## Usage Telemetry
- Gemini Reasoning Calls: ${usage.geminiCalls}
- Open-Science Literature Queries (OpenAlex + arXiv): ${usage.literatureQueries}
- Isolated Python Sandbox Executions: ${usage.pythonExecutions}
- Total Gemini Tokens Consumed: ${usage.estimatedTokens}

## Architecture
1. **Reasoning Engine**: Formulates falsifiable scientific and mathematical hypotheses.
2. **Memory Engine**: Persists findings, assumptions, citations, experiments, and failures.
3. **Curiosity Engine**: Bridges unrelated disciplines via real OpenAlex and arXiv literature.
4. **Experiment Engine**: Generates and executes Python 3 simulations in an AST-guarded, resource-limited sandbox.
5. **Critic Engine**: Independently challenges logic, confounders, and falsification bounds.
6. **Executive Engine**: Prioritizes future investigations by novelty, testability, impact, and cost.
`;

  files['RESEARCH_LOG.md'] =
    `# Research Log\n\n` +
    (investigations.length === 0
      ? '_No completed investigations recorded yet._\n'
      : investigations
          .map(
            (inv) => `## ${inv.title}
- **Classification**: ${inv.classification.toUpperCase()}
- **Confidence**: ${inv.verification.confidenceLevel}
- **Disciplines**: ${inv.domains.join(', ')}
- **Date**: ${inv.createdAt}
- **Question**: ${inv.question}
- **Hypothesis**: ${inv.hypothesis.statement}
- **Supporting Citations**: ${inv.citations.map((c) => `[${c.id}](${c.url})`).join(', ') || 'None'}
- **Linked Experiments**: ${inv.experimentIds.join(', ') || 'None'}
`
          )
          .join('\n---\n\n'));

  for (const inv of investigations) {
    const slug = `${inv.id}_${slugify(inv.title)}`;
    files[`investigations/${slug}.md`] = `# ${inv.title}

**Classification:** ${inv.classification.toUpperCase()} (${inv.verification.confidenceLevel} confidence)  
**Disciplines:** ${inv.domains.join(', ')}  
**Created:** ${inv.createdAt}

## 1. Research Question
${inv.question}

## 2. Observation (Curiosity Engine + Open Science)
${inv.observationSummary}

### Citations
${inv.citations.map((c) => `- **${c.id}** (${c.year ?? 'n.d.'}): ${c.title} — ${c.url}`).join('\n') || '- None'}

## 3. Hypothesis (Reasoning Engine)
${inv.hypothesis.statement}

**Mathematical Formulation:** \`${inv.hypothesis.mathematicalForm}\`

**Assumptions:**
${inv.hypothesis.assumptions.map((a) => `- ${a}`).join('\n')}

**Predictions:**
${inv.hypothesis.predictions.map((p) => `- ${p}`).join('\n')}

## 4. Adversarial Critique (Critic Engine)
**Falsification Criteria:** ${inv.criticReport.falsificationCriteria}

**Vulnerabilities:**
${inv.criticReport.vulnerabilities.map((v) => `- ${v}`).join('\n')}

**Confounders:**
${inv.criticReport.confounders.map((c) => `- ${c}`).join('\n')}

## 5. Verification Verdict
${inv.verification.reasoning}

**Evidence Links:** ${inv.verification.evidenceLinks.join(', ') || 'None'}
`;
  }

  for (const exp of experiments) {
    files[`experiments/${exp.id}.py`] = `# Experiment: ${exp.title}
# Investigation ID: ${exp.investigationId}
# Status: ${exp.status} | Exit Code: ${exp.exitCode} | Duration: ${exp.durationMs}ms
# Parsed Metrics: ${JSON.stringify(exp.parsedMetrics)}

${exp.code}
`;
    files[`evidence/${exp.id}_output.json`] = JSON.stringify(
      {
        id: exp.id,
        investigationId: exp.investigationId,
        status: exp.status,
        exitCode: exp.exitCode,
        timedOut: exp.timedOut,
        durationMs: exp.durationMs,
        resourceLimits: exp.resourceLimits,
        parsedMetrics: exp.parsedMetrics,
        stdout: exp.stdout,
        stderr: exp.stderr,
        createdAt: exp.createdAt,
      },
      null,
      2
    );
  }

  files['priorities.json'] = JSON.stringify(priorities, null, 2);

  files['.github/workflows/genesis-autonomous-cycle.yml'] = `# GENESIS BRAIN — Free-Tier Autonomous Wake-Up Scheduler (GitHub Actions)
# Keeps autonomous cognition running 24/7 even when browsers are closed and Cloud Run scales to zero.
# Setup:
# 1. In your GitHub repo -> Settings -> Secrets and variables -> Actions, add:
#    - GENESIS_APP_URL: Your deployed GENESIS BRAIN URL (no trailing slash)
#    - SCHEDULER_CRON_SECRET: Matching SCHEDULER_CRON_SECRET configured in your server Secrets
# 2. Uncomment the schedule block below (or run manually via workflow_dispatch) after enabling Autonomous Mode.
name: Genesis Brain Autonomous Wake-Up Cycle

on:
  workflow_dispatch:
    inputs:
      complete_cycle:
        description: 'Run one full research cycle per wake-up (true/false)'
        required: false
        default: 'true'
  # Uncomment to wake the server every 30 minutes on GitHub's free Actions tier:
  # schedule:
  #   - cron: '*/30 * * * *'

jobs:
  trigger-autonomous-cycle:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger Server Autonomous Research Cycle
        env:
          GENESIS_APP_URL: \${{ secrets.GENESIS_APP_URL }}
          SCHEDULER_CRON_SECRET: \${{ secrets.SCHEDULER_CRON_SECRET }}
          COMPLETE_CYCLE: \${{ github.event.inputs.complete_cycle || 'true' }}
        run: |
          if [ -z "$GENESIS_APP_URL" ] || [ -z "$SCHEDULER_CRON_SECRET" ]; then
            echo "GENESIS_APP_URL and SCHEDULER_CRON_SECRET repository secrets must be configured."
            exit 1
          fi
          curl -fsS -X POST "$GENESIS_APP_URL/api/scheduler/tick" \\
            -H "Authorization: Bearer $SCHEDULER_CRON_SECRET" \\
            -H "Content-Type: application/json" \\
            -d "{\\"completeCycle\\": $COMPLETE_CYCLE}"
`;

  return files;
}

export async function downloadGitHubArchiveZip(
  investigations: Investigation[],
  experiments: ExperimentRun[],
  priorities: ResearchPriority[],
  usage: UsageSummary
): Promise<void> {
  const files = buildExportFiles(investigations, experiments, priorities, usage);
  const zip = new JSZip();

  for (const [filePath, content] of Object.entries(files)) {
    zip.file(filePath, content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `genesis-brain-archive-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function publishToGitHubGist(
  token: string,
  isPublic: boolean,
  investigations: Investigation[],
  experiments: ExperimentRun[],
  priorities: ResearchPriority[],
  usage: UsageSummary
): Promise<{ htmlUrl: string; id: string }> {
  const allFiles = buildExportFiles(investigations, experiments, priorities, usage);
  const gistFiles: Record<string, { content: string }> = {};

  // GitHub Gists use flat filenames (replace slashes with double-underscores)
  for (const [filePath, content] of Object.entries(allFiles)) {
    if (!content.trim()) continue;
    const flatName = filePath.replace(/\//g, '__');
    gistFiles[flatName] = { content };
  }

  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      description: `GENESIS BRAIN Scientific Research Archive (${investigations.length} investigations, ${experiments.length} experiments)`,
      public: isPublic,
      files: gistFiles,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub Gist export failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { html_url: string; id: string };
  return { htmlUrl: data.html_url, id: data.id };
}
