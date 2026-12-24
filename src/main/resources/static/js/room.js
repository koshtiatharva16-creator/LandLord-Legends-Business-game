/* Lobby: shows who has joined, lets the host start, and moves everybody to the game. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const csrfToken = ($('meta[name="_csrf"]') || {}).content;
  const csrfHeader = ($('meta[name="_csrf_header"]') || {}).content;
  const MAX = 4;

  function post(url) {
    const headers = { 'Content-Type': 'application/json' };
    if (csrfToken && csrfHeader) headers[csrfHeader] = csrfToken;
    return fetch(url, { method: 'POST', headers, credentials: 'same-origin', body: '{}' });
  }
  function showError(msg) {
    const e = $('#err');
    e.textContent = msg; e.hidden = !msg;
  }

  function draw(d) {
    $('#count').textContent = d.members.length;
    $('#members').innerHTML = '';
    d.members.forEach((name, i) => {
      const li = document.createElement('li');
      const tags = [i === 0 ? 'host' : '', name === ME ? 'you' : ''].filter(Boolean).join(' · ');
      li.textContent = `${i + 1}. ${name}`;
      if (tags) { const s = document.createElement('small'); s.textContent = tags; li.appendChild(s); }
      $('#members').appendChild(li);
    });
    if (IS_HOST) {
      const ok = d.members.length >= 2;
      $('#startBtn').disabled = !ok;
      $('#hostMsg').hidden = ok;
    }
  }

  async function poll() {
    try {
      const r = await fetch(ROOM_API + CODE + '/state?v=-2', { credentials: 'same-origin' });
      if (!r.ok) { showError('Cannot reach this room any more.'); return; }
      const d = await r.json();
      showError('');
      if (d.status !== 'LOBBY') { location.href = PLAY_URL; return; }
      draw(d);
    } catch (e) { showError('Reconnecting…'); }
  }

  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t);
      t.select(); document.execCommand('copy'); t.remove();
    }
    const old = btn.textContent; btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = old; }, 1200);
  }
  $('#copyCode').addEventListener('click', e => copy(CODE, e.currentTarget));
  $('#copyLink').addEventListener('click', e => copy(location.origin + location.pathname, e.currentTarget));

  const start = $('#startBtn');
  if (start) {
    start.addEventListener('click', async () => {
      start.disabled = true;
      const r = await post(ROOM_API + CODE + '/start');
      if (r.ok) { location.href = PLAY_URL; return; }
      const d = await r.json().catch(() => ({}));
      showError(d.error || 'Could not start the game.');
      start.disabled = false;
    });
  }

  poll();
  setInterval(poll, 1000);
})();
