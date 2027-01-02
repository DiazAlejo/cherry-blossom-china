// Intent: rounds can be recorded and replayed "to the same darts and knockouts", recording is off until the tester turns it on and is "never sent
// anywhere", and bot rounds give "the same result for the same seed". The words in quotes are the request this was built from.
// Run: node --test tests/record.test.mjs. Needs Playwright's Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from './page.mjs';
import { playRounds, range95 } from '../tools/bot-rounds.mjs';

const READY = `!!window.OTB && !document.querySelector('#play').disabled && (OTB.hold(true), true)`;

// Plays a match with a scripted player until `points` have been recorded. Steps are uneven, as pictures are, and the game is paused now and then.
const PLAY = (points) => `(() => {
  const s = rng(7); let i = 0;
  while (record.rounds.length < ${points} && i < 40000) { i++;
    if (i % 12 === 0) { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyQ', 'KeyE', 'KeyF']) app.keys[k] = s() < ({ KeyW: .7, ShiftLeft: .5, KeyF: .3 }[k] ?? .15); app.mouse = s() < .5 ? [4, 8, 16][Math.floor(s() * 3)] : 0; }
    if (s() < .4) { me.yaw += (s() - .5) * .2; me.pitch = (s() - .5) * .2; }
    if (s() < .1) game.key(['Space', 'KeyC', 'KeyX', 'KeyZ', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Mouse0', 'Mouse0', 'Mouse0', 'Mouse0'][Math.floor(s() * 12)]);
    if (s() < .01) replay.skip();
    if (i % 700 === 0) { menu.pause(); for (let k = 0; k < 20; k++) step(.016, false); menu.resume(); app.active = true; }
    step([.0166, .0167, .0333, .05, .0082][Math.floor(s() * 5)], false);
  }
  return record.rounds.length;
})()`;

test('a recorded match round plays again to the same darts and knockouts, from any step', async () => {
  const page = await openPage('index.html', { draws: false });
  try {
    await page.open(); await page.until(READY);
    await page.value(`menu.play(); app.active = true; for (let i = 0; i < 120; i++) step(1 / 60, false); record.rounds.length`);
    assert.equal(await page.value('record.on || !!recorder.round'), false, 'a match recorded itself with the setting never touched');

    await page.value(`menu.pause(); document.querySelector('[data-s=record]').click(); 0`);
    // a player may aim or lean with a mouse's side buttons
    await page.value(`setBind('aim', 1, 'Mouse3'); setBind('leanLeft', 1, 'Mouse4'); menu.resume(); app.active = true; for (let i = 0; i < 30; i++) step(1 / 60, false); 0`);
    assert.equal(await page.value(`record.writing() || !document.querySelector('#recmark').hidden`), false, 'a point already under way was recorded, which cannot be played again');
    await page.value(`game.newPoint(); step(1 / 60, false); step(1 / 60, false); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })); 0`);
    assert.equal(await page.value(`document.querySelector('#recmark').hidden`), false, 'no mark while a round is being written');
    assert.equal(await page.value(PLAY(2)), 2);
    const sent = await page.value(`performance.getEntriesByType('resource').filter((r) => ['fetch', 'xmlhttprequest', 'beacon'].includes(r.initiatorType) && !/models\\.bin|\\.wasm/.test(r.name)).map((r) => r.name)`);
    assert.deepEqual(sent, [], 'recording asked the network for something');
    assert.equal(await page.value(`Object.values({ ...localStorage }).some((v) => v.includes('"log"'))`), false, 'a round was stored without the tester saving it');

    // the file the tester saves is the whole recording
    await page.value(`{ const make = URL.createObjectURL; URL.createObjectURL = (blob) => { blob.text().then((text) => { window.saved = text; }); return make.call(URL, blob); };
      document.querySelector('#recsave').click(); URL.createObjectURL = make; } 0`);
    await page.until('!!window.saved');
    const file = JSON.parse(await page.value('window.saved'));
    assert.equal(file.rounds.length, 2);
    // the second point is played from the other ends, and replaying it below must start there
    assert.deepEqual(file.rounds.map((r) => r.start.game.round), [1, 2]);
    const keys = file.rounds[0].inputs.filter(([, what]) => what === 'key').map(([, , code]) => code);
    assert.ok(keys.includes('KeyC') && !keys.includes('KeyP'), 'a key the game does not use was kept');
    for (const button of [8, 16]) assert.ok(file.rounds[1].inputs.some(([, what, , mouse]) => what === 'hold' && mouse === button), `held button ${button} was not kept`);
    assert.equal(await page.value(`record.writing() || !document.querySelector('#recmark').hidden`), false, 'the mark stays after saving ended the round');

    // a file can come from anyone: a damaged or crafted one is refused, and the one the game wrote is not
    const spoiled = (change) => { const copy = structuredClone(file); change(copy.rounds[1]); return copy; };
    const refused = await page.value(`${JSON.stringify([
      spoiled((r) => { delete r.log; }),
      spoiled((r) => { r.start.gun.state[0].spare = '<img src=x onerror=alert(1)>'; }),
      spoiled((r) => { r.field = 'dallas&room=ws://elsewhere'; }),
    ])}.map((o) => record.read(JSON.stringify(o)))`);
    assert.deepEqual(refused, Array(3).fill('That file is not a recording from this game.'));
    assert.equal(await page.value(`(() => { const own = record.read(window.saved); record.opened = null; record.draw(); return own; })()`), '');
    // the second point starts from what the first left: boots mid-stride, a used blaster, a score
    const round = file.rounds[1], darts = round.log.filter((e) => e.what === 'dart').length, outs = round.log.filter((e) => e.what === 'out').length;
    assert.ok(darts > 0 && outs > 0, `${darts} darts and ${outs} knockouts are too few to compare`);

    await page.value(`window.open = (url) => { let left; const round = sessionStorage.getItem('watch-round'); setTimeout(() => { left = sessionStorage.getItem('watch-round'); if (left === null) { sessionStorage.setItem('watch-round', round); location.href = url; location.reload(); } }); }; menu.settings('record'); setTimeout(() => document.querySelectorAll('#reclist button')[1].click(), 50); 0`);
    await page.until('!!window.OTB && watchRound.on && watchRound.checked');
    assert.equal(await page.value(`sessionStorage.getItem('watch-round')`), null, 'the watched round stayed in the browser');
    assert.deepEqual(await page.value('watchRound.go(watchRound.round.steps.length), watchRound.log'), round.log);
    const middle = round.steps.length >> 1;
    for (const n of [middle, middle - 1, middle + 1, 1]) assert.deepEqual(await page.value(`watchRound.go(${n}), watchRound.log`), round.log.filter((e) => e.n <= n), `the picture after step ${n}`);
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

test('the firing range records where you stood, what you pressed and where each dart went, once it is turned on', async () => {
  const page = await openPage('hub.html', { draws: false });
  try {
    await page.open('#debug&views'); await page.until('!!window.HUB');
    // the test takes the drawing loop over, so the computer's speed does not change what happens
    await page.value('window.requestAnimationFrame = (f) => { window.picture = f; return 0; }, 0'); await page.until('!!window.picture');
    await page.value("window.now = performance.now(), HUB.show('walk'), 0");
    const shoot = `(() => { const { me, MAP } = HUB, play = (s) => { for (let i = 0; i < s * 60; i++) picture(now += 1000 / 60); }, press = (code) => dispatchEvent(new KeyboardEvent('keydown', { code }));
      Object.assign(me, { x: (MAP.range.x0 + MAP.range.x1) / 2, z: 14.7, y: 0.12, yaw: 0, pitch: 0 }); play(0.1);
      press('KeyG'); play(1); press('Enter'); play(1); press('KeyG'); play(0.5); return record.rounds; })()`;
    assert.deepEqual(await page.value(shoot), []);
    await page.value('settings.record = true, 0');
    const [round, more] = await page.value(shoot);
    assert.equal(more, undefined);
    assert.equal(round.log.filter((e) => e.what === 'dart').length, 1);
    assert.equal(round.log.filter((e) => e.what === 'landed').length, 1);
    assert.ok(round.inputs.some(([, what, code]) => what === 'key' && code === 'Enter'));
    assert.ok(Math.abs(round.steps[0][3] - 14.7) < 0.1, `the first step is at z ${round.steps[0][3]}`);
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
});

test('bot rounds are the same for the same seed, whatever ran before, and another side can go first', async () => {
  const how = { foxes: 'std', herons: 'std', level: 1 };
  const [after, alone] = await Promise.all([playRounds('shipment', { ...how, from: 2, rounds: 2, orders: [0, 1] }), playRounds('shipment', { ...how, from: 3, rounds: 1, orders: [1, 0] })]);
  assert.ok(alone[0].log.some((e) => e.what === 'dart'));
  assert.deepEqual(after[2], alone[1]);
  assert.deepEqual(after[3], alone[0]);
  assert.notDeepEqual(alone[0].log, alone[1].log);
});

test('a win share comes with its 95% range', () => {
  // Wilson's interval for 50 of 100, as printed in statistics tables
  assert.deepEqual(range95(50, 100).map((v) => Number(v.toFixed(3))), [0.404, 0.596]);
});
