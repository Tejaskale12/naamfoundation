// Browsers slow down the timers of a tab in the background. A worker's timer is not slowed down,
// so the driver's page keeps sending the position and every page stays up to date.
self.onmessage = ({ data: ms }) => setTimeout(() => self.postMessage('now'), ms);
