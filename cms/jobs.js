import { Worker } from 'node:worker_threads';
import { lockWorkspace } from './workspace.js';

export function createJobs() {
  let current = null;
  let nextId = 0;

  function start(kind, message) {
    if (current?.state === 'running') throw new Error('A build or publish job is already running.');
    const unlock = lockWorkspace();
    let worker;
    try {
      worker = new Worker(new URL('./job-worker.js', import.meta.url), { workerData: { kind, message } });
    } catch (error) {
      unlock();
      throw error;
    }
    const job = { id: ++nextId, kind, state: 'running', status: 'Starting…', writesLocked: true };
    current = job;

    function release() {
      if (!job.writesLocked) return;
      job.writesLocked = false;
      unlock();
    }

    function finish(state, status) {
      if (job.state !== 'running') return;
      job.state = state;
      job.status = status;
      release();
    }

    function fail(error) {
      if (job.state !== 'running') return;
      job.error = error;
      finish('failed', kind === 'build' ? 'Build failed.' : 'Publish failed.');
    }

    worker.on('message', (event) => {
      switch (event.type) {
        case 'progress': job.status = event.status; break;
        case 'pushed':
          job.status = 'Verifying the GitHub Pages deployment…';
          release();
          break;
        case 'success':
          job.result = event.result;
          finish('succeeded', kind === 'build'
            ? 'Static HTML written to build/.'
            : `Deployed ${event.result.commit.slice(0, 7)}.`);
          break;
        case 'failure': fail(event.status); break;
      }
    });
    worker.on('error', (error) => fail(error.message));
    worker.on('exit', (code) => fail(`Background worker exited before reporting a result (code ${code}).`));
    return job;
  }

  return { start, current: () => current };
}
