(function () {
'use strict';
const { $ } = hub;
const API = '/api/hub/private', POLL_MS = 1000;
const groups = [...document.querySelectorAll('#private [data-bots]')];
const ready = $('private-ready');
let home, pad, party, active, timer, leaving, returning;
HINTS.private = [['↑↓', 'Select'], ['← →', 'Change bots'], ['Enter', 'Confirm'], ['Esc', 'Step off']];
const showing = () => app.screen === 'private' && !hub.graphicsLost && !hub.leaving;
const note = text => { if ($('private-note').textContent !== text) $('private-note').textContent = text; };
const teamOf = spot => Math.floor(spot / NetShared.TEAM_SIZE);

groups.forEach((group, team) => [...group.querySelectorAll('button')].forEach((b, count) => {
  b.onclick = () => void update({ kind: 'bots', team, count });
}));

function render() {
  $('private-teams').hidden = !party;
  $('keys').children[1].hidden = !party;
  ready.hidden = !party;
  const mine = party?.roster.find(p => p.pad === pad);
  const winner = party?.winnerTeam;
  $('private-title').textContent = winner === undefined && !returning ? 'Private game' : 'Next match';
  const exit = winner === teamOf(pad) || returning ? 'Leave court' : 'Step off';
  $('private-cancel').textContent = exit;
  $('keys').lastElementChild.lastChild.nodeValue = exit;
  ready.disabled = !mine;
  if (!party) return;
  const label = mine?.ready ? 'Mark not ready' : 'Ready up';
  if (ready.textContent !== label) ready.textContent = label;
  groups.forEach((group, team) => {
    const players = party.roster.filter(p => teamOf(p.pad) === team).sort((a, b) => a.pad - b.pad);
    const names = players.map(p => `${p.pad === pad ? 'You' : p.name}${p.ready ? ' — Ready' : ''}`);
    const bots = party.bots[team];
    if (team === winner && bots) names.push(`${bots} ${bots === 1 ? 'bot' : 'bots'}`);
    if (!names.length) names.push('No players');
    const list = $(`private-roster-${team}`);
    if (list.children.length !== names.length || names.some((name, i) => list.children[i]?.textContent !== name)) {
      list.replaceChildren(...names.map(name => { const row = document.createElement('li'); row.textContent = name; return row; }));
    }
    $(`private-side-${team}`).textContent = winner === undefined ? (team === 0 ? 'Left' : 'Right') : (team === winner ? 'Stays on' : 'Next');
    group.hidden = team === winner;
    const buttons = group.querySelectorAll('button');
    buttons.forEach((b, count) => {
      b.disabled = count > NetShared.TEAM_SIZE - players.length;
      b.setAttribute('aria-pressed', count === bots);
    });
  });
  if (!$('private').contains(document.activeElement)) ready.focus({ preventScroll: true });
  note(winner !== undefined && !party.roster.some(p => teamOf(p.pad) !== winner) ? 'Waiting for a team on the Next side.' : party.filling ? 'Waiting for an opponent. A bot will fill in if no one joins.' :
    mine?.ready ? 'Waiting for everyone to ready up.' : 'Pick bots if you want them. Everyone must ready up.');
}

async function update(action = { kind: 'look' }) {
  if (!showing() || leaving) return;
  if (active) {
    if (action.kind === 'look') return;
    await active;
    if (active || !showing() || leaving) return;
  }
  clearTimeout(timer);
  const send = () => account.ask('POST', API, { hub: home, pad, ...action });
  const r = await (active = (async () => {
    const first = await send();
    if (first.ok && first.data.status === 'checking' && action.kind !== 'look' && showing() && !leaving) {
      return send();
    }
    return first;
  })());
  active = null;
  if (!showing()) return;
  if (r.ok && r.data.status === 'matched') return hub.queue.matched(r.data);
  if (leaving) return;
  if (r.ok && r.data.status === 'waiting') {
    party = r.data;
    render();
  } else if (r.ok && r.data.status === 'checking') {
    if (action.kind !== 'look') note('Could not confirm your choice. Try again.');
  } else {
    if (party) { party = null; render(); }
    note(r.ok ? ({
      'off-spot': returning ? 'Your court place is no longer available.' : 'Waiting for your spot. Step off and try another spot if it does not open.',
      held: `The winners stay on. Step onto a green spot on the ${r.data.nextTeam === 0 ? 'left' : 'right'} to play Next.`,
      taken: 'Someone is on this spot. Step off to choose another.',
      busy: 'A private game is already running. Wait here or join the public queue.',
      opening: 'Opening the match…',
    })[r.data.status] : 'Could not reach the private game. Trying again…');
  }
  timer = setTimeout(update, POLL_MS);
}

async function leave(next) {
  if (!showing() || leaving) return;
  leaving = true;
  clearTimeout(timer);
  await active; // A ready request may already have started the game.
  if (!showing()) return;
  const r = await account.ask('DELETE', API, { hub: home });
  if (!showing()) return;
  leaving = false;
  if (r.ok && r.data.status === 'matched') return hub.queue.matched(r.data);
  if (r.ok && r.data.status === 'opening') {
    note('Opening the match…');
    timer = setTimeout(() => leave(next), POLL_MS);
    return;
  }
  if (next === 'offline' || (next === 'queue' && !hub.queue.available())) return returning ? menu.enter() : hub.openSpot(pad);
  if (next === 'queue') return hub.queue.open(); // A public queue request also drops any waiting claim.
  menu.enter(); // Leaving the pad or losing the connection also expires a waiting claim.
}

ready.onclick = () => {
  if (party) void update({ kind: 'ready', lineup: party.lineup, ready: !party.roster.find(p => p.pad === pad)?.ready });
};
$('private-public').onclick = () => void leave('queue');
$('private-cancel').onclick = () => void leave('walk');
addEventListener('pagehide', () => clearTimeout(timer));
hub.privateGame = {
  disconnected() { void leave('offline'); },
  resume() {
    if (account.courtPad === undefined || (app.screen && app.screen !== 'title') || !hub.queue.available()) return;
    const spot = account.courtPad;
    account.courtPad = undefined;
    this.open(spot, true);
  },
  open(spot, fromResult = false) {
    home = account.hubRoom;
    pad = spot;
    party = null;
    leaving = false;
    returning = fromResult;
    note(returning ? 'Returning to your court…' : 'Taking your spot…');
    ready.hidden = true;
    menu.show('private');
    render();
    void update();
  },
};
})();
