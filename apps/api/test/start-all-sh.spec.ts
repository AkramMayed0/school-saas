import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';

function requireBash(): string {
  if (process.platform !== 'win32') return 'bash';
  const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  assert.ok(fs.existsSync(gitBash), 'Git Bash is required to execute start-all.sh tests');
  return gitBash;
}

const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const scriptPath = path.join(repoRoot, 'start-all.sh');

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test('start-all.sh: uses LF, restricts lsof to LISTEN, does not kill external ports, and passes bash -n', () => {
  const raw = fs.readFileSync(scriptPath, 'utf8');
  assert.equal(raw.includes('\r\n'), false, 'start-all.sh must use LF line endings');
  assert.equal(/fuser\s+-k/.test(raw), false, 'start-all.sh must not kill processes with fuser -k');
  assert.equal(/lsof[^\n]*kill/.test(raw), false, 'start-all.sh must not kill processes found via lsof');
  assert.ok(raw.includes('-sTCP:LISTEN'), 'lsof check must be restricted to LISTEN sockets');
  assert.ok(raw.includes('trap cleanup INT TERM EXIT'), 'start-all.sh must trap INT TERM EXIT');

  const bash = requireBash();
  const res = spawnSync(bash, ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(res.status, 0, `bash -n failed: ${res.stderr}`);
});

test('start-all.sh: --help succeeds and unknown flags fail fast', () => {
  const bash = requireBash();

  const helpRes = spawnSync(bash, [scriptPath, '--help'], { encoding: 'utf8' });
  assert.equal(helpRes.status, 0);
  assert.ok(helpRes.stdout.includes('--no-app'));

  const badRes = spawnSync(bash, [scriptPath, '--invalid-flag'], { encoding: 'utf8' });
  assert.notEqual(badRes.status, 0);
});

test('start-all.sh: fails fast without killing an external process occupying port 3001', async () => {
  const bash = requireBash();
  // Start an external listener on 127.0.0.1:3001 (skip only if already occupied by real dev server)
  const server = net.createServer();
  const bound = await new Promise<boolean>((resolve) => {
    server.once('error', () => resolve(false));
    server.listen(3001, '127.0.0.1', () => resolve(true));
  });

  try {
    const res = spawnSync(bash, [scriptPath, '--no-app'], { encoding: 'utf8', timeout: 10000 });
    assert.notEqual(res.status, 0, 'Expected non-zero exit when port 3001 is occupied');
    assert.ok(
      res.stderr.includes('Port 3001 is already in use'),
      `Expected port-in-use error, got: ${res.stderr}`,
    );
    if (bound) {
      assert.equal(server.listening, true, 'External listener must NOT be killed');
    }
  } finally {
    if (bound) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }
});

test('start-all.sh: cleans up multi-level descendant trees when a child service fails', () => {
  const bash = requireBash();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'start-all-fail-'));
  const binDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(binDir);
  const grandchildPidFile = path.join(tmpDir, 'grandchild.pid');
  const grandchildPath = path.join(tmpDir, 'grandchild.sh');

  fs.writeFileSync(
    grandchildPath,
    '#!/usr/bin/env bash\nwhile true; do sleep 0.2; done\n',
    { mode: 0o755 },
  );

  const fakePnpm = path.join(binDir, 'pnpm');
  const gcPidPosix = grandchildPidFile.replace(/\\/g, '/');
  fs.writeFileSync(
    fakePnpm,
    [
      '#!/usr/bin/env bash',
      `if [ "$1" = "dev:api" ]; then`,
      `  for _ in $(seq 1 60); do [ -f "${gcPidPosix}" ] && break; sleep 0.05; done`,
      '  exit 42',
      'fi',
      `bash "${grandchildPath.replace(/\\/g, '/')}" &`,
      `echo $! > "${gcPidPosix}"`,
      'wait',
    ].join('\n'),
    { mode: 0o755 },
  );

  const env = { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}` };
  const res = spawnSync(bash, [scriptPath, '--no-app'], {
    env,
    encoding: 'utf8',
    timeout: 15000,
  });

  assert.notEqual(res.status, 0);
  assert.ok(res.stderr.includes('exited unexpectedly'));

  assert.equal(fs.existsSync(grandchildPidFile), true, 'grandchild.pid must be created');
  const gcPid = Number(fs.readFileSync(grandchildPidFile, 'utf8').trim());
  assert.ok(Number.isFinite(gcPid));
  assert.equal(isPidAlive(gcPid), false, 'Multi-level grandchild must be terminated');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  test(`start-all.sh: terminates multi-level descendant trees on ${signal}`, async () => {
    const bash = requireBash();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `start-all-${signal}-`));
    const binDir = path.join(tmpDir, 'bin');
    fs.mkdirSync(binDir);
    const grandchildPidFile = path.join(tmpDir, 'grandchild.pid');
    const grandchildPath = path.join(tmpDir, 'grandchild.sh');

    fs.writeFileSync(
      grandchildPath,
      '#!/usr/bin/env bash\nwhile true; do sleep 0.2; done\n',
      { mode: 0o755 },
    );

    const fakePnpm = path.join(binDir, 'pnpm');
    fs.writeFileSync(
      fakePnpm,
      [
        '#!/usr/bin/env bash',
        `if [ "$1" = "dev:api" ]; then`,
        `  bash "${grandchildPath.replace(/\\/g, '/')}" &`,
        `  echo $! > "${grandchildPidFile.replace(/\\/g, '/')}"`,
        `fi`,
        'while true; do sleep 0.2; done',
      ].join('\n'),
      { mode: 0o755 },
    );

    const env = { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}` };
    const child = spawn(bash, [scriptPath, '--no-app'], { env });

    try {
      // Wait for grandchild PID file to appear (up to 5s)
      const deadline = Date.now() + 5000;
      while (!fs.existsSync(grandchildPidFile) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(fs.existsSync(grandchildPidFile), 'Grandchild process should have started');
      const gcPid = Number(fs.readFileSync(grandchildPidFile, 'utf8').trim());

      child.kill(signal);
      await new Promise<void>((resolve) => child.once('exit', () => resolve()));

      // Give OS a moment to reap
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(isPidAlive(gcPid), false, `Grandchild ${gcPid} must not survive ${signal}`);
    } finally {
      if (!child.killed) child.kill('SIGKILL');
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
}

test('start-all.sh: kills stubborn grandchild ignoring SIGTERM even after parent exits on TERM', async () => {
  const bash = requireBash();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'start-all-stubborn-'));
  const binDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(binDir);
  const grandchildPidFile = path.join(tmpDir, 'stubborn-gc.pid');
  const grandchildPath = path.join(tmpDir, 'stubborn-gc.sh');

  // Grandchild traps SIGTERM (refuses to exit on TERM) so only KILL phase can stop it
  fs.writeFileSync(
    grandchildPath,
    '#!/usr/bin/env bash\ntrap "" TERM\nwhile true; do sleep 0.2; done\n',
    { mode: 0o755 },
  );

  const fakePnpm = path.join(binDir, 'pnpm');
  const gcPidPosix = grandchildPidFile.replace(/\\/g, '/');
  fs.writeFileSync(
    fakePnpm,
    [
      '#!/usr/bin/env bash',
      'if [ "$1" = "dev:api" ]; then',
      `  bash "${grandchildPath.replace(/\\/g, '/')}" &`,
      `  echo $! > "${gcPidPosix}"`,
      '  trap "exit 0" TERM',
      '  while true; do sleep 0.1; done',
      'fi',
      'if [ "$1" = "dev:admin" ]; then',
      `  for _ in $(seq 1 60); do [ -f "${gcPidPosix}" ] && break; sleep 0.05; done`,
      '  exit 43',
      'fi',
      'while true; do sleep 0.2; done',
    ].join('\n'),
    { mode: 0o755 },
  );

  const env = { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}` };
  const res = spawnSync(bash, [scriptPath, '--no-app'], {
    env,
    encoding: 'utf8',
    timeout: 15000,
  });

  try {
    assert.notEqual(res.status, 0);
    assert.equal(fs.existsSync(grandchildPidFile), true, 'stubborn-gc.pid must exist');
    const gcPid = Number(fs.readFileSync(grandchildPidFile, 'utf8').trim());
    assert.ok(Number.isFinite(gcPid));
    assert.equal(
      isPidAlive(gcPid),
      false,
      'Stubborn grandchild ignoring SIGTERM must still be killed after parent exits',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('start-all.sh: warns explicitly instead of silently skipping when no port-check tools exist', () => {
  const bash = requireBash();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'start-all-notools-'));
  const binDir = path.join(tmpDir, 'bin');
  fs.mkdirSync(binDir);

  // Provide only minimal commands needed for bash startup (no ss, lsof, nc, node)
  const fakePnpm = path.join(binDir, 'pnpm');
  fs.writeFileSync(fakePnpm, '#!/usr/bin/env bash\nexit 9\n', { mode: 0o755 });

  // Symlink/copy basic POSIX utilities if on non-Windows, or run with restricted PATH
  // On Git Bash, /usr/bin has sleep/kill/ps/etc., which may not include ss/lsof/nc;
  // hide node by shadowing it with a non-executable or check that warning appears if node/ss/lsof/nc absent.
  const fakeNode = path.join(binDir, 'node');
  // Actually test with PATH containing ONLY binDir + /usr/bin (excluding node if outside /usr/bin)
  const res = spawnSync(
    bash,
    [
      '-c',
      `command() { if [ "$1" = "-v" ] && [[ "$2" =~ ^(ss|lsof|nc|node|pg_isready)$ ]]; then return 1; fi; builtin command "$@"; }; export -f command; source "${scriptPath.replace(/\\/g, '/')}" --no-app`,
    ],
    {
      env: { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ''}` },
      encoding: 'utf8',
      timeout: 10000,
    },
  );

  assert.ok(
    res.stderr.includes('No port-checking tool'),
    `Expected explicit warning when no port-checking tools exist, got stderr: ${res.stderr}`,
  );
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
