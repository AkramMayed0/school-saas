import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const mode = process.argv[2] || 'all';
const testRoot = path.resolve(process.cwd(), process.env.TEST_DIST_DIR || 'dist-test/test');

function collectSpecFiles(dir) {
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
      results.push(fullPath);
    }
  }
  return results.sort((a, b) => a.localeCompare(b, 'en'));
}

const allFiles = collectSpecFiles(testRoot);
let selectedFiles = allFiles;

if (mode === 'unit') {
  selectedFiles = allFiles.filter(
    (f) => path.basename(f) === 'unit.spec.js' || path.basename(f).endsWith('.unit.spec.js'),
  );
} else if (mode === 'e2e') {
  selectedFiles = allFiles.filter(
    (f) => path.basename(f) !== 'unit.spec.js' && !path.basename(f).endsWith('.unit.spec.js'),
  );
} else if (mode !== 'all') {
  console.error(`ERROR: Unknown test mode "${mode}". Expected "all", "unit", or "e2e".`);
  process.exit(1);
}

if (selectedFiles.length === 0) {
  console.error(`ERROR: Zero test files discovered under "${testRoot}" for mode "${mode}".`);
  process.exit(1);
}

console.log(`[test-runner] Mode="${mode}" | Discovered ${selectedFiles.length} test file(s):`);
for (const file of selectedFiles) {
  console.log(`  - ${path.relative(process.cwd(), file)}`);
}

// Serial file execution (--test-concurrency=1) is required because the E2E/integration
// suites share a single MySQL database (TEST_DATABASE_URL) and perform table cleanups.
const result = spawnSync(
  process.execPath,
  ['--test', '--test-concurrency=1', ...selectedFiles],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(`ERROR: Failed to execute node --test: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
