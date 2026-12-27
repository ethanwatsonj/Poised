// Runs the Swift helper, which does the work that needs Apple's frameworks.
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { app } = require('electron');

const helperPath = () => app.isPackaged
  ? path.join(process.resourcesPath, 'versed-helper')
  : path.join(__dirname, '../../native/build/versed-helper');

const running = new Set();

/** Calls onEvent(type, value) for each result. `done` resolves with whether the helper succeeded. */
function run(args, onEvent) {
  // The open input pipe closes when this app ends for any reason, which tells the helper to stop.
  const child = spawn(helperPath(), args, {
    stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, VERSED_STOP_WITH_PARENT: '1' },
  });
  running.add(child);

  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    try {
      const { type, value } = JSON.parse(line);
      onEvent(type, value);
    } catch (error) {
      console.error('Unexpected helper output:', error);
    }
  });

  const done = new Promise((resolve) => {
    child.on('error', () => { running.delete(child); resolve(false); });
    child.on('close', (code) => { running.delete(child); resolve(code === 0); });
  });
  return { done, stop: () => child.kill() };
}

function stopAll() {
  for (const child of running) child.kill();
}

module.exports = { run, stopAll };
