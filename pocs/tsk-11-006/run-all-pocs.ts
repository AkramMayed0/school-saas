import { runPoc01 } from './poc-01-sector-manifest-dag';
import { runPoc02 } from './poc-02-config-resolver';
import { runPoc03 } from './poc-03-multi-instance-auth';

async function main() {
  const startedAt = new Date().toISOString();
  const poc01 = await runPoc01();
  const poc02 = runPoc02();
  const poc03 = await runPoc03();

  const summary = {
    taskId: 'TSK-11-006',
    issue: '#30',
    executedAt: startedAt,
    nodeVersion: process.version,
    platform: `${process.platform}-${process.arch}`,
    note: 'Evidence-only PoC execution (OD-05). Hypothesis pass/fail does NOT auto-approve DEC-11-* or ADR-11-*.',
    results: { poc01, poc02, poc03 },
    allHypothesesMetThresholds:
      poc01.hypothesisPassed && poc02.hypothesisPassed && poc03.hypothesisPassed,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (!summary.allHypothesesMetThresholds) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
