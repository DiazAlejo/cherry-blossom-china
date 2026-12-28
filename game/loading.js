'use strict';
const loadingScreen = document.getElementById('veil');
const loadingText = loadingScreen.querySelector('[role=status]');
function showLoading(text) { loadingText.textContent = text; }
function loadingStep(text) {
  showLoading(text);
  if (document.hidden) return;
  // Let the new label paint before synchronous scene work, but don't wait on a suspended frame callback.
  return new Promise(resolve => {
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(done); });
    const timer = setTimeout(done, 100);
    function done() { clearTimeout(timer); cancelAnimationFrame(frame); resolve(); }
  });
}
function finishLoading() {
  loadingScreen.classList.add('gone');
  loadingScreen.setAttribute('aria-hidden', 'true');
  performance.mark('game-ready');
}
