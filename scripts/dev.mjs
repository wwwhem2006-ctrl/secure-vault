import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

function launch(name, args, colorCode) {
  const child = spawn(npmCmd, args, {
    cwd: rootDir,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWindows,
  });

  const prefix = `\x1b[${colorCode}m[${name}]\x1b[0m `;

  child.stdout?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.length > 0) process.stdout.write(`${prefix}${line}\n`);
    }
  });

  child.stderr?.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.length > 0) process.stderr.write(`${prefix}${line}\n`);
    }
  });

  return child;
}

const backend = launch('backend', ['--prefix', 'backend', 'run', 'dev'], '36');
const frontend = launch('frontend', ['--prefix', 'frontend', 'run', 'dev'], '35');

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

backend.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`[backend] exited with code ${code}`);
  }
});

frontend.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`[frontend] exited with code ${code}`);
  }
});
