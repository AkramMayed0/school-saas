import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_TEST_ROOT = path.resolve(__dirname, '../dist-test/test');
const REPORTER_PATH = path.resolve(__dirname, './structured-test-reporter.mjs');

export function collectSpecFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSpecFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.spec.js')) {
      results.push(path.resolve(fullPath));
    }
  }
  return results.sort((a, b) => a.localeCompare(b, 'en'));
}

export function selectFilesByMode(allFiles, mode) {
  if (mode === 'all') {
    return allFiles;
  }
  if (mode === 'unit') {
    return allFiles.filter(
      (f) => path.basename(f) === 'unit.spec.js' || path.basename(f).endsWith('.unit.spec.js'),
    );
  }
  if (mode === 'e2e') {
    return allFiles.filter(
      (f) => path.basename(f) !== 'unit.spec.js' && !path.basename(f).endsWith('.unit.spec.js'),
    );
  }
  return null;
}

const TEST_OUTCOMES = ['passed', 'failed', 'cancelled', 'skipped', 'todo'];
const SUMMARY_COUNTS = [...TEST_OUTCOMES, 'tests', 'suites', 'topLevel'];

export function evaluateStructuredEvents(events, expectedFiles) {
  const fileStats = new Map(expectedFiles.map((file) => [
    path.resolve(file),
    { summary: undefined, counts: emptyCounts() },
  ]));
  const errors = [];
  let globalSummary;

  for (const ev of events) {
    const data = ev?.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      errors.push('Malformed structured test event.');
      continue;
    }

    if (ev.type === 'test:summary' && data.file === undefined) {
      if (globalSummary) errors.push('Duplicate global test:summary evidence.');
      globalSummary = data;
      continue;
    }

    const file = typeof data.file === 'string' && path.resolve(data.file);
    const stats = fileStats.get(file);
    if (!stats) {
      errors.push('Structured test event refers to an unexpected or missing test file.');
      continue;
    }
    if (ev.type === 'test:summary') {
      if (stats.summary) errors.push(`Duplicate test:summary evidence for "${file}".`);
      stats.summary = data;
      continue;
    }

    const kind = data.details?.type;
    if (
      (ev.type !== 'test:pass' && ev.type !== 'test:fail') ||
      (kind !== 'test' && kind !== 'suite') ||
      typeof data.name !== 'string' ||
      !Number.isSafeInteger(data.nesting) || data.nesting < 0
    ) {
      errors.push(`Malformed test outcome event for "${file}".`);
      continue;
    }

    if (data.nesting === 0) stats.counts.topLevel += 1;
    if (kind === 'suite') {
      stats.counts.suites += 1;
      if (ev.type === 'test:fail' && !data.todo) {
        errors.push(`A suite failed in "${file}".`);
      }
      continue;
    }

    stats.counts.tests += 1;
    if (data.skip) stats.counts.skipped += 1;
    else if (data.todo) stats.counts.todo += 1;
    else if (ev.type === 'test:pass') stats.counts.passed += 1;
    else stats.counts.failed += 1;
  }

  const total = emptyCounts();
  for (const [file, { summary, counts }] of fileStats) {
    // Process isolation supplies a summary for a real suite on Node 22 and 24.
    // An empty file may only emit a synthetic pass, with no file summary.
    if (!summary) {
      errors.push(`Missing test:summary evidence for "${file}".`);
      continue;
    }
    verifySummary(summary, `File "${file}"`, counts, errors);
    if (counts.passed === 0) {
      errors.push(`File "${file}" executed 0 genuine passing test cases.`);
    }
    for (const key of SUMMARY_COUNTS) {
      total[key] += counts[key];
    }
  }

  if (globalSummary) {
    verifySummary(globalSummary, 'Global', total, errors);
  } else {
    errors.push('Missing global test:summary evidence.');
  }

  return { ok: errors.length === 0, totalGenuinePassed: total.passed, errors };
}

function emptyCounts() {
  return Object.fromEntries(SUMMARY_COUNTS.map((key) => [key, 0]));
}

function verifySummary(summary, label, observed, errors) {
  const { counts, success } = summary;
  if (
    typeof success !== 'boolean' ||
    !counts ||
    SUMMARY_COUNTS.some((key) => !Number.isSafeInteger(counts[key]) || counts[key] < 0)
  ) {
    errors.push(`${label} test:summary is malformed.`);
    return;
  }
  // Node can roll a child cancellation into a global failure. Reject either
  // before reconciling the counts of a successful run.
  if (!success || counts.failed > 0 || counts.cancelled > 0) {
    errors.push(`${label} test:summary reports failure or cancellation.`);
    return;
  }
  const mismatches = SUMMARY_COUNTS.filter((key) => counts[key] !== observed[key]);
  if (mismatches.length > 0) {
    errors.push(`${label} test:summary disagrees with execution events (${mismatches.join(', ')}).`);
  }
}

/**
 * Runs discovered tests with structured event verification.
 * Note: `testRoot` is only injectable via JS import for the isolated regression harness;
 * CLI invocations ALWAYS use `DEFAULT_TEST_ROOT` and ignore `TEST_DIST_DIR`.
 */
export function runTestSuite({
  mode = 'all',
  testRoot = DEFAULT_TEST_ROOT,
  spawnImpl = spawnSync,
  quiet = false,
} = {}) {
  const allFiles = collectSpecFiles(testRoot);
  const selectedFiles = selectFilesByMode(allFiles, mode);

  if (!selectedFiles) {
    const msg = `ERROR: Unknown test mode "${mode}". Expected "all", "unit", or "e2e".`;
    if (!quiet) console.error(msg);
    return { status: 1, error: msg, selectedFiles: [] };
  }

  if (selectedFiles.length === 0) {
    const msg = `ERROR: Zero test files discovered under "${testRoot}" for mode "${mode}".`;
    if (!quiet) console.error(msg);
    return { status: 1, error: msg, selectedFiles: [] };
  }

  if (!quiet) {
    console.log(`[test-runner] Mode="${mode}" | Discovered ${selectedFiles.length} test file(s):`);
    for (const file of selectedFiles) {
      console.log(`  - ${path.relative(process.cwd(), file)}`);
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-saas-test-events-'));
  const eventsFile = path.join(tmpDir, 'events.ndjson');

  try {
    const reporterUrl = pathToFileURL(REPORTER_PATH).href;
    // Serial file execution (--test-concurrency=1) is required because the E2E/integration
    // suites share a single PostgreSQL database (TEST_DATABASE_URL) and perform table cleanups.
    const args = [
      '--test',
      '--test-concurrency=1',
      '--test-reporter=spec',
      '--test-reporter-destination=stdout',
      `--test-reporter=${reporterUrl}`,
      `--test-reporter-destination=${eventsFile}`,
      ...selectedFiles,
    ];

    // Run with Node's default process isolation and no inherited test filters.
    // Environment variable names are case-insensitive on Windows.
    const childEnv = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !/^(NODE_OPTIONS|NODE_TEST_CONTEXT)$/i.test(key)),
    );

    const result = spawnImpl(process.execPath, args, {
      stdio: quiet ? 'ignore' : 'inherit',
      env: childEnv,
    });

    if (result.error) {
      const msg = `ERROR: Failed to execute node --test: ${result.error.message}`;
      if (!quiet) console.error(msg);
      return { status: 1, error: msg, selectedFiles };
    }

    if (result.signal) {
      const msg = `ERROR: Test execution terminated abnormally by signal ${result.signal}.`;
      if (!quiet) console.error(msg);
      return { status: 1, error: msg, selectedFiles };
    }

    if (result.status !== 0) {
      const msg = `ERROR: Test execution failed with exit code ${result.status}.`;
      if (!quiet) console.error(msg);
      return { status: result.status ?? 1, error: msg, selectedFiles };
    }

    if (!fs.existsSync(eventsFile)) {
      const msg = 'ERROR: Required structured test execution evidence file is missing.';
      if (!quiet) console.error(msg);
      return { status: 1, error: msg, selectedFiles };
    }

    const rawLines = fs
      .readFileSync(eventsFile, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      const msg = 'ERROR: Structured test execution evidence is empty.';
      if (!quiet) console.error(msg);
      return { status: 1, error: msg, selectedFiles };
    }

    const parsedEvents = [];
    for (const line of rawLines) {
      try {
        parsedEvents.push(JSON.parse(line));
      } catch {
        const msg = 'ERROR: Corrupted structured test execution evidence.';
        if (!quiet) console.error(msg);
        return { status: 1, error: msg, selectedFiles };
      }
    }

    const evaluation = evaluateStructuredEvents(parsedEvents, selectedFiles);
    if (!evaluation.ok) {
      const msg = `ERROR: Test execution failed structured verification:\n  - ${evaluation.errors.join('\n  - ')}`;
      if (!quiet) console.error(msg);
      return { status: 1, error: msg, selectedFiles, evaluation };
    }

    return { status: 0, selectedFiles, evaluation };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isCliEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCliEntry) {
  // Always lock CLI execution to DEFAULT_TEST_ROOT; never honor TEST_DIST_DIR or alternate roots.
  const mode = process.argv[2] || 'all';
  const outcome = runTestSuite({ mode, testRoot: DEFAULT_TEST_ROOT });
  process.exit(outcome.status);
}
