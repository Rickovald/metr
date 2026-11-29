/**
 * Таймер на Web Worker: шлёт 'frame' каждые intervalMs. В фоне вкладки,
 * в отличие от setInterval в основном потоке, не троттлится до 1 Гц.
 */
export interface FrameTimer {
  start(onFrame: () => void): void;
  stop(): void;
}

const WORKER_SRC = `
let id = null;
onmessage = (e) => {
  const d = e.data;
  if (d && d.cmd === 'start') {
    if (id !== null) clearInterval(id);
    id = setInterval(() => postMessage('frame'), d.interval);
  } else if (d && d.cmd === 'stop') {
    if (id !== null) clearInterval(id);
    id = null;
  }
};
`;

export function createWorkerTimer(intervalMs: number): FrameTimer {
  let worker: Worker | null = null;
  let url: string | null = null;
  let cb: (() => void) | null = null;
  return {
    start(onFrame) {
      cb = onFrame;
      const blob = new Blob([WORKER_SRC], { type: 'application/javascript' });
      url = URL.createObjectURL(blob);
      worker = new Worker(url);
      worker.onmessage = () => cb?.();
      worker.postMessage({ cmd: 'start', interval: intervalMs });
    },
    stop() {
      worker?.postMessage({ cmd: 'stop' });
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      worker = null; url = null; cb = null;
    },
  };
}
