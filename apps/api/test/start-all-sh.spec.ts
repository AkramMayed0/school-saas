import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

function findBash(): string | null {
  if (process.platform !== 'win32') return 'bash';
  const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  return fs.existsSync(gitBash) ? gitBash : null;
}

const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const scriptPath = path.join(repoRoot, 'start-all.sh');

test('start-all.sh: does not kill unrelated processes on ports and passes bash -n syntax check', () => {
  const raw = fs.readFileSync(scriptPath, 'utf8');
  assert.equal(raw.includes('\r\n'), false, 'start-all.sh must use LF line endings');
  assert.equal(/fuser\s+-k/.test(raw), false, 'start-all.sh must not kill processes with fuser -k');
  assert.equal(/lsof[^\n]*kill/.test(raw), false, 'start-all.sh must not kill processes found via lsof');
  assert.ok(raw.includes('trap cleanup INT TERM EXIT'), 'start-all.sh must trap INT TERM EXIT');

  const bash = findBash();
  if (!bash) return;
  const res = spawnSync(bash, ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(res.status, 0, `bash -n failed: ${res.stderr}`);
});

test('start-all.sh: --help succeeds and unknown flags fail fast', () => {
  const bash = findBash();
  if (!bash) return;

  const helpRes = spawnSync(bash, [scriptPath, '--help'], { encoding: 'utf8' });
  assert.equal(helpRes.status, 0);
  assert.ok(helpRes.stdout.includes('--no-app'));

  const badRes = spawnSync(bash, [scriptPath, '--invalid-flag'], { encoding: 'utf8' });
  assert.notEqual(badRes.status, 0);
});

test('start-all.sh: cleans up sibling services when a child service fails on startup', () => {
  const bash = findBash();
  if (!bash) return;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'start-all-test-'));
  const binDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(binDir);
  const marker = path.join(tmpDir, 'admin-stopped');

  // Fake pnpm: dev:api fails immediately; dev:admin sleeps and writes marker on TERM
  const fakePnpm = path.join(binDir, 'pnpm');
  fs.writeFileSync(
    fakePnpm,
    [
      '#!/usr/bin/env bash',
      'if [ "$1" = "dev:api" ]; then exit 42; fi',
      `trap 'touch "${marker.replace(/\\/g, '/')}"; exit 0' TERM INT`,
      'while true; do sleep 0.2; done',
    ].join('\n'),
    { mode: 0o755 },
  );

  const env = {
    ...process.env,
    PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}`,
  };
  const res = spawnSync(bash, [scriptPath, '--no-app'], {
    env,
    encoding: 'utf8',
    timeout: 15000,
  });

  assert.notEqual(res.status, 0, 'Expected non-zero exit when api service fails');
  assert.ok(
    res.stderr.includes('exited unexpectedly'),
    `Expected failure log in stderr, got: ${res.stderr}`,
  );
  assert.ok(
    fs.existsSync(marker),
    'Expected sibling admin-web process to be cleaned up on failure',
  );

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
