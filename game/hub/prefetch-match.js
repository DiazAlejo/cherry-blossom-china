'use strict';
function prefetchMatch() {
  const files = document.querySelector('meta[name="match-assets"]')?.content;
  if (!files) return;
  const connection = navigator.connection;
  function queue() {
    if (document.hidden || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '') || hub.leaving || hub.graphicsLost) return;
    for (const href of files.split(' ')) {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.crossOrigin = 'anonymous';
      link.href = href;
      document.head.append(link);
    }
  }
  // Keep the first playable frame and its immediate work ahead of speculative downloads.
  setTimeout(() => {
    if ('requestIdleCallback' in window) requestIdleCallback(queue);
    else queue();
  }, 1000);
}
