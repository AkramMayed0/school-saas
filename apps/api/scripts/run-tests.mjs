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

function isSyntheticFileLevelEvent(data) {
  if (!data || !data.file) return false;
  return (
    data.nesting === 0 &&
    path.resolve(String(data.name)) === path.resolve(String(data.file))
  );
}

export function evaluateStructuredEvents(events, expectedFiles) {
  const fileStats = new Map();
  for (const file of expectedFiles) {
    fileStats.set(path.resolve(file), {
      genuinePassed: 0,
      failed: 0,
      skipped: 0,
      todo: 0,
      cancelled: 0,
      summarySeen: false,
    });
  }

  let globalSummary = null;

  for (const ev of events) {
    const data = ev?.data;
    if (!data) continue;

    if (ev.type === 'test:summary') {
      if (data.file) {
        const stats = fileStats.get(path.resolve(String(data.file)));
        if (stats) {
          stats.summarySeen = true;
          stats.cancelled += Number(data.counts?.cancelled ?? 0);
        }
      } else {
        globalSummary = data;
      }
      continue;
    }

    const fileKey = data.file ? path.resolve(String(data.file)) : null;
    const stats = fileKey ? fileStats.get(fileKey) : null;
    if (!stats) continue;

    if (ev.type === 'test:fail') {
      if (data.details?.type !== 'suite') {
        stats.failed += 1;
      }
      continue;
    }

    if (ev.type === 'test:pass') {
      if (data.details?.type === 'suite') continue;
      if (isSyntheticFileLevelEvent(data)) continue;
      if (data.skip) {
        stats.skipped += 1;
        continue;
      }
      if (data.todo) {
        stats.todo += 1;
        continue;
      }
      stats.genuinePassed += 1;
    }
  }

  const errors = [];
  if (!globalSummary) {
    errors.push('Missing global test:summary evidence.');
  } else {
    if (Number(globalSummary.counts?.failed ?? 0) > 0) {
      errors.push(`Global summary reported ${globalSummary.counts.failed} failed test(s).`);
    }
    if (Number(globalSummary.counts?.cancelled ?? 0) > 0) {
      errors.push(`Global summary reported ${globalSummary.counts.cancelled} cancelled test(s).`);
    }
  }

  let totalGenuinePassed = 0;
  for (const [file, stats] of fileStats.entries()) {
    totalGenuinePassed += stats.genuinePassed;
    if (stats.failed > 0) {
      errors.push(`File "${file}" had ${stats.failed} failed test(s).`);
    }
    if (stats.cancelled > 0) {
      errors.push(`File "${file}" had ${stats.cancelled} cancelled test(s).`);
    }
    if (stats.genuinePassed === 0) {
      errors.push(
        `File "${file}" executed 0 genuine passing test cases (skipped=${stats.skipped}, todo=${stats.todo}, summarySeen=${stats.summarySeen}).`,
      );
    }
  }

  if (totalGenuinePassed === 0) {
    errors.push('Zero genuine passing test cases were executed across all discovered files.');
  }

  return {
    ok: errors.length === 0,
    totalGenuinePassed,
    errors,
    fileStats,
  };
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
    // suites share a single MySQL database (TEST_DATABASE_URL) and perform table cleanups.
    const args = [
      '--test',
      '--test-concurrency=1',
      '--test-reporter=spec',
      '--test-reporter-destination=stdout',
      `--test-reporter=${reporterUrl}`,
      `--test-reporter-destination=${eventsFile}`,
      ...selectedFiles,
    ];

    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT;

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
