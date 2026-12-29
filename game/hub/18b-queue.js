(function () {
'use strict';
const { $, keys, FLAGS } = hub;
const POLL_MS = 2000;
let active, timer, leaving;
const note = (text) => { const e = $('queue-note'); if (e.textContent !== text) e.textContent = text; };
const showing = () => app.screen === 'queue' && !hub.graphicsLost && !hub.leaving;
HINTS.queue = [['Esc', 'Back']];

function matched({ ticket }) {
  hub.leaving = true;
  keys.clear();
  const screen = document.querySelector(`#${app.screen}`);
  screen.querySelector('h2').textContent = 'Match found';
  for (const button of screen.querySelectorAll('button')) button.disabled = true;
  screen.querySelector('[role=status]').textContent = 'Connecting to the match…';
  location.href = `index.html#match&room=${account.roomAddress(ticket)}${FLAGS.includes('debug') ? '&debug' : ''}`;
}

async function poll() {
  if (!showing() || leaving) return;
  const r = await (active = account.ask('POST', '/api/queue', {}));
  active = null;
  if (!showing()) return;
  if (r.ok && r.data.status === 'matched') return matched(r.data);
  if (leaving) return;
  if (r.ok && r.data.status === 'queued') {
    note(`${r.data.waiting} of ${r.data.needed} players`);
    timer = setTimeout(poll, POLL_MS);
  } else {
    note(`${r.data.error || 'Could not reach matchmaking.'} Leave the queue and step on the spot to try again.`);
  }
}

$('queue-cancel').onclick = async () => {
  if (!showing() || leaving) return;
  leaving = true;
  clearTimeout(timer);
  note('Leaving the queue…');
  // A POST already on its way must settle first, or it could put us back in the queue after DELETE.
  await active;
  if (!showing()) return;
  const r = await account.ask('DELETE', '/api/queue');
  if (!showing()) return;
  leaving = false;
  if (r.ok && r.data.status === 'matched') return matched(r.data);
  if (r.ok && r.data.status === 'left') return menu.enter();
  note('Could not confirm that you left. Try leaving again.');
};
addEventListener('pagehide', () => clearTimeout(timer));
hub.queue = {
  matched,
  available: () => !!(account.me && account.hubRoom && hub.others.net?.predictor?.state),
  open() {
    leaving = false;
    note('Joining the queue…');
    menu.show('queue');
    void poll();
  },
};
})();
