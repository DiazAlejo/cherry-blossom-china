// Starts Playwright's own Chromium, headless, for the bake tools and the browser tests. The Chromium comes from
// Playwright's cache (npx playwright install chromium). The installed Google Chrome is never used.
import { chromium } from 'playwright';

const software = ['1', 'true'].includes(process.env.CI);
// Software drawing on the hosted runners, the computer's own graphics chip elsewhere.
const gpu = software
  ? ['--disable-gpu', '--use-gl=angle', '--use-angle=swiftshader']
  : ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];
// ubuntu-latest runners need this, or the shared memory of the page runs out and the game stops drawing.
const hostedLinux = software && process.platform === 'linux';
const args = [...gpu, ...(hostedLinux ? ['--disable-dev-shm-usage'] : [])];

// channel 'chromium' is Playwright's full Chromium in headless mode, the program the browser tests drew with before.
export const launchChromium = ({ backForwardCache = false } = {}) => chromium.launch({
  channel: 'chromium', args,
  ignoreDefaultArgs: backForwardCache ? ['--disable-back-forward-cache'] : undefined,
});
