import { parentPort, workerData } from 'node:worker_threads';
import { build, publish } from './workspace.js';

const progress = (status) => parentPort.postMessage({ type: 'progress', status });

try {
  let result;
  if (workerData.kind === 'build') {
    progress('Building the static site…');
    await build();
  } else {
    result = await publish(workerData.message, progress, () => parentPort.postMessage({ type: 'pushed' }));
  }
  parentPort.postMessage({ type: 'success', result });
} catch (error) {
  parentPort.postMessage({ type: 'failure', status: error.message });
}
