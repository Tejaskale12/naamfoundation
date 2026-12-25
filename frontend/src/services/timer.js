// Runs something again and again. The browser slows down normal timers when another page is in front,
// so the time is counted in a worker. Returns a function that stops it.
export function every(ms, run) {
  const worker = new Worker(new URL('./timerWorker.js', import.meta.url));
  worker.onmessage = () => {
    worker.postMessage(ms);
    run();
  };
  worker.postMessage(ms);
  return () => worker.terminate();
}
