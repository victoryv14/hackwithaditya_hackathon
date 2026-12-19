import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import http from 'node:http';

const root = process.cwd();
const apiScript = resolve(root, 'scripts', 'api', 'susceptibility_api.py');
const HEALTH_URL = 'http://127.0.0.1:8000/health';
const MAX_API_RESTARTS = 3;

function findPython() {
  const candidates = [
    resolve(root, 'venv', 'Scripts', 'python.exe'),
    resolve(root, 'venv', 'bin', 'python'),
    process.platform === 'win32' ? 'python' : 'python3',
  ];
  for (const candidate of candidates) {
    if (candidate.includes('venv') && existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[candidates.length - 1];
}

function isApiAlive() {
  return new Promise((done) => {
    const req = http.get(HEALTH_URL, { timeout: 1000 }, (res) => {
      res.resume();
      done(res.statusCode === 200);
    });
    req.on('error', () => done(false));
    req.on('timeout', () => {
      req.destroy();
      done(false);
    });
  });
}

async function main() {
  let apiProc = null;
  let shuttingDown = false;
  let restarts = 0;

  const startApi = () => {
    const pythonBin = findPython();
    console.log(`[dev] Starting susceptibility API with ${pythonBin}...`);
    const proc = spawn(pythonBin, [apiScript], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });
    proc.on('error', (err) => {
      console.error(`[dev] Failed to start API: ${err.message}`);
    });
    proc.on('exit', (code) => {
      if (shuttingDown) return;
      if (code !== null && code !== 0) {
        console.error(`[dev] API exited with code ${code}`);
      }
      if (restarts < MAX_API_RESTARTS) {
        restarts += 1;
        console.log(`[dev] Restarting susceptibility API (${restarts}/${MAX_API_RESTARTS})...`);
        setTimeout(() => {
          if (!shuttingDown) apiProc = startApi();
        }, 1500);
      }
    });
    return proc;
  };

  if (await isApiAlive()) {
    console.log('[dev] Susceptibility API is already running on http://127.0.0.1:8000');
  } else {
    apiProc = startApi();
  }

  const viteBin = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const viteProc = spawn(process.execPath, [viteBin, ...process.argv.slice(2)], {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  });

  const shutdown = () => {
    shuttingDown = true;
    if (apiProc && !apiProc.killed) {
      apiProc.kill();
    }
    if (!viteProc.killed) {
      viteProc.kill();
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  viteProc.on('exit', (code) => {
    shuttingDown = true;
    if (apiProc && !apiProc.killed) {
      apiProc.kill();
    }
    process.exit(code ?? 0);
  });
}

main();
