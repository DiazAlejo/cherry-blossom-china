import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPage } from './page.mjs';

// Intent: tell a hub player when graphics stop, and let them reload into a working hub.
test('shows why the hub stopped drawing and reloads from the recovery button', async (t) => {
  const hub = await openPage('hub.html', { draws: false });
  t.after(() => hub.close());
  const { page, value, until } = hub;
  const ready = `window.HUB && document.querySelector('#veil').classList.contains('gone')`;
  const enter = page.getByRole('button', { name: 'Enter the hub' });
  const reload = page.getByRole('button', { name: 'Reload the hub' });
  await hub.open();
  await until(ready);
  assert.equal(await enter.isVisible(), true);
  assert.equal(await reload.isVisible(), false);

  await value(`HUB.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()`);
  await reload.waitFor();
  assert.equal(await value(`HUB.renderer.getContext().isContextLost()`), true);
  const status = page.getByRole('status').filter({ hasText: 'The hub’s graphics stopped.' });
  assert.equal(await status.isVisible(), true);
  assert.equal(await reload.evaluate((button) => document.activeElement === button), true);

  await Promise.all([
    page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame() }),
    reload.click(),
  ]);
  await until(ready);
  assert.equal(await value(`performance.getEntriesByType('navigation')[0].type`), 'reload');
  assert.equal(await value(`HUB.renderer.getContext().isContextLost()`), false);
  assert.equal(await enter.isVisible(), true);
  assert.equal(await reload.isVisible(), false);
  assert.deepEqual(hub.errors, []);
});
