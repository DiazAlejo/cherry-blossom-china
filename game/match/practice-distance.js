'use strict';
// A completed match leaves only a band on this browser, never its tally or a range score.
const PracticeDistance = (() => {
  const key = 'park-practice-distance';
  const bands = { near: 'Near', middle: 'Middle', far: 'Far' };
  const band = (metres) => metres < 12 ? 'near' : metres < 20 ? 'middle' : 'far';
  return {
    bands, band,
    tally: () => ({ near: 0, middle: 0, far: 0 }),
    finish(tally) {
      let worst = null, gap = 0;
      for (const [id, n] of Object.entries(tally)) if (n > gap) { worst = id; gap = n; }
      try { if (worst) localStorage.setItem(key, worst); else localStorage.removeItem(key); } catch { /* storage may be disabled */ }
    },
    read() {
      try { const id = localStorage.getItem(key); return Object.hasOwn(bands, id) ? id : null; } catch { return null; }
    },
  };
})();
