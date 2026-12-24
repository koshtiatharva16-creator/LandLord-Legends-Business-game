/* Landlord Legends: all game rules run in the browser.
   Spring Boot + Thymeleaf supply the board (TILES) and player names (NAMES). */
(() => {
  'use strict';

  // ---------- settings ----------
  const START_CASH = 15000, SALARY = 2000, JAIL_FINE = 500;
  const INTEREST = 0.10, LOAN_LIMIT = 10000, MAX_HOUSES = 4, JAIL_POS = 7;
  const RENT_MULT = [1, 3, 6, 10, 15];
  const COLORS = ['#e63946', '#2f7de1', '#2a9d4f', '#f4b400'];
  const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const N = TILES.length;

  // ---------- helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const fmt = n => (n < 0 ? '-' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rnd = n => Math.floor(Math.random() * n);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- state ----------
  const BOT_SEATS = typeof BOTS !== 'undefined' && Array.isArray(BOTS) ? BOTS : [];
  let botLevel = typeof LEVEL !== 'undefined' && LEVEL ? LEVEL : 'normal';
  const players = NAMES.map((name, i) => ({
    id: i, name, color: COLORS[i], pos: 0, cash: START_CASH, loan: 0,
    jailed: false, jailTurns: 0, bankrupt: false, isBot: BOT_SEATS.includes(i)
  }));
  const owner = {};   // tile index -> player id
  const houses = {};  // tile index -> number of houses
  const S = { turn: 0, rolled: false, busy: false, extra: false, doubles: 0, pendingBuy: null, debt: null, over: false, winText: '' };
  const ROOM_MODE = typeof ROOM !== 'undefined' && ROOM !== null;
  const mySeat = ROOM_MODE ? ROOM.seat : -1;
  const isMyTurn = () => !ROOM_MODE || S.turn === mySeat;
  const ROOM_URL = ROOM_MODE ? ROOM_API + ROOM.code + '/' : '';
  // ---------- saving, stats and online rooms (talks to Spring Boot) ----------
  const csrfToken = ($('meta[name="_csrf"]') || {}).content;
  const csrfHeader = ($('meta[name="_csrf_header"]') || {}).content;
  const logLines = [];
  let lastDice = null;
  let saveTimer = null, statsSubmitted = false;

  function postJson(url, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (csrfToken && csrfHeader) headers[csrfHeader] = csrfToken;
    return fetch(url, { method: 'POST', headers, credentials: 'same-origin', body: JSON.stringify(body) });
  }

  // Everything another browser needs to show exactly the same game.
  function snapshotObj() {
    return { players, owner, houses, S: { ...S, busy: false }, logs: logLines, status: $('#status').textContent, dice: lastDice, level: botLevel };
  }
  const snapshot = () => JSON.stringify(snapshotObj());

  function applyState(saved) {
    players.splice(0, players.length, ...saved.players);
    Object.keys(owner).forEach(k => delete owner[k]);
    Object.assign(owner, saved.owner || {});
    Object.keys(houses).forEach(k => delete houses[k]);
    Object.assign(houses, saved.houses || {});
    Object.assign(S, saved.S, { busy: false });
    if (Array.isArray(saved.logs)) { logLines.splice(0, logLines.length, ...saved.logs); drawLog(); }
    if (saved.status) $('#status').textContent = saved.status;
    if (saved.level) botLevel = saved.level;
    if (Array.isArray(saved.dice)) { lastDice = saved.dice; setDice(saved.dice[0], saved.dice[1]); }
  }

  function showWin(text) {
    $('#winText').textContent = text;
    const d = $('#winDialog');
    if (!d.open) d.showModal();
  }

  // ----- single-screen game: autosave to your account -----
  function scheduleSave() {
    if (S.over || statsSubmitted) return;
    clearTimeout(saveTimer);
    const label = $('#saveStatus');
    if (label) label.textContent = 'Saving…';
    saveTimer = setTimeout(async () => {
      if (S.busy) { scheduleSave(); return; }   // wait until the move is fully finished
      try {
        const r = await postJson(API + 'save', { state: snapshot() });
        if (!r.ok) throw new Error('save failed');
        if (label) label.textContent = 'Progress saved';
      } catch (e) {
        if (label) label.textContent = 'Save unavailable';
      }
    }, 650);
  }

  // Only used for "Continue saved game" (/play?resume=true). A new game never loads old data.
  async function restoreSavedGame() {
    try {
      const r = await fetch(API + 'load', { credentials: 'same-origin' });
      if (!r.ok) return false;
      const data = await r.json();
      if (!data.saved || !data.state) return false;
      const saved = JSON.parse(data.state);
      if (!Array.isArray(saved.players) || saved.players.length < 2 || !saved.S) return false;
      applyState(saved);
      log('Your saved game has been restored.');
      return true;
    } catch (e) { return false; }
  }

  async function submitGameResult(won) {
    if (statsSubmitted) return;
    statsSubmitted = true;
    clearTimeout(saveTimer);
    try {
      const r = await postJson(API + 'finish', { result: won ? 'win' : 'loss' });
      if (!r.ok) throw new Error('finish failed');
    } catch (e) { statsSubmitted = false; }
  }

  // ----- online room: the player whose turn it is sends the new state, everyone else polls -----
  let roomVersion = -1, synced = false, syncedTurn = -1, forceApply = false;
  let pushing = false, polling = false, hostInitDone = false, lastSeenSnap = '', pushTimer = null;
  const roomLabel = t => { const l = $('#saveStatus'); if (l) l.textContent = t; };

  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushRoomState, 300);
  }

  async function pushRoomState() {
    if (!ROOM_MODE || pushing || !synced) return;
    if (S.busy) { schedulePush(); return; }          // never send a half-finished move
    if (syncedTurn !== mySeat) return;                // only the player whose turn it was may send
    const obj = snapshotObj(), snap = JSON.stringify(obj);
    if (snap === lastSeenSnap) return;
    pushing = true;
    try {
      const r = await postJson(ROOM_URL + 'state', { version: roomVersion, state: obj });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        roomVersion = d.version; lastSeenSnap = snap; syncedTurn = obj.S.turn;
        roomLabel('Room ' + ROOM.code + ' · Live');
      } else if (r.status === 409) {
        roomVersion = -1; forceApply = true; roomLabel('Re-syncing…');
      } else {
        roomLabel(d.error || 'Could not sync');
      }
    } catch (e) {
      roomLabel('Reconnecting…'); schedulePush();
    } finally { pushing = false; }
  }

  async function pollRoom() {
    if (polling) return;
    polling = true;
    try {
      const r = await fetch(ROOM_URL + 'state?v=' + roomVersion, { credentials: 'same-origin' });
      if (!r.ok) { roomLabel(r.status === 403 || r.status === 404 ? 'Room not available' : 'Reconnecting…'); return; }
      const d = await r.json();
      roomLabel('Room ' + ROOM.code + ' · Live');
      if (d.state && d.version > roomVersion) {
        // Do not overwrite moves I made that are not sent yet (only possible while it is my turn).
        const unsentMoves = syncedTurn === mySeat && snapshot() !== lastSeenSnap;
        if (!pushing && !S.busy && (forceApply || !unsentMoves)) {
          applyState(d.state);
          roomVersion = d.version; forceApply = false; synced = true; syncedTurn = S.turn;
          lastSeenSnap = snapshot();
          render();
          if (S.over) showWin(S.winText || 'Game over.');
        }
      } else if (!d.state && d.version === 0) {
        roomVersion = 0; synced = true;
        if (mySeat === 0) {                           // the host creates the very first state
          syncedTurn = 0;
          if (!hostInitDone) {
            hostInitDone = true;
            log('Game started. Everyone begins with ' + fmt(START_CASH) + '.');
            say(`${cur().name}, roll the dice.`);
            render();
          } else { schedulePush(); }
        } else {
          say('Waiting for the host to set up the game…');
        }
      }
    } catch (e) {
      roomLabel('Reconnecting…');
    } finally { polling = false; }
  }

  function startRoomSync() {
    roomLabel('Room ' + ROOM.code + ' · connecting…');
    pollRoom();
    setInterval(pollRoom, 1000);
  }

  async function finishRoom(winnerSeat) {
    clearTimeout(pushTimer);
    while (pushing) await sleep(50);
    await pushRoomState();
    try { await postJson(ROOM_URL + 'finish', { winnerSeat }); } catch (e) { /* stats are best effort */ }
  }

  const cur = () => players[S.turn];
  const alive = () => players.filter(p => !p.bankrupt);
  const h = i => houses[i] || 0;
  const groupOf = g => TILES.filter(t => t.type === 'PROPERTY' && t.group === g);
  const ownsGroup = (pid, g) => groupOf(g).every(t => owner[t.index] === pid);
  const railCount = pid => TILES.filter(t => t.type === 'RAILWAY' && owner[t.index] === pid).length;
  const ownedBy = pid => TILES.filter(t => owner[t.index] === pid);

  function rentFor(t) {
    const o = owner[t.index];
    if (t.type === 'RAILWAY') return t.rent * 2 ** (railCount(o) - 1);
    let r = t.rent * RENT_MULT[h(t.index)];
    if (h(t.index) === 0 && ownsGroup(o, t.group)) r *= 2;
    return r;
  }

  function drawLog() {
    const ul = $('#log');
    ul.innerHTML = '';
    logLines.forEach(m => { const li = document.createElement('li'); li.textContent = m; ul.appendChild(li); });
  }
  function log(msg) {
    logLines.unshift(msg);
    if (logLines.length > 60) logLines.pop();
    drawLog();
  }
  const say = msg => { $('#status').textContent = msg; };
  const setDice = (a, b) => { lastDice = [a, b]; $('#die1').textContent = FACES[a]; $('#die2').textContent = FACES[b]; };

  // ---------- rendering ----------
  function renderBoard() {
    document.querySelectorAll('.tokens').forEach(e => { e.innerHTML = ''; });
    alive().forEach(p => {
      const s = document.createElement('span');
      s.className = 'token';
      s.style.setProperty('--c', p.color);
      s.textContent = p.name[0].toUpperCase();
      s.title = p.name;
      $('#t' + p.pos + ' .tokens').appendChild(s);
    });
    TILES.forEach(t => {
      if (t.type !== 'PROPERTY' && t.type !== 'RAILWAY') return;
      const el = $('#t' + t.index);
      const o = owner[t.index];
      el.style.setProperty('--owner', o === undefined ? 'transparent' : players[o].color);
      const hs = $('.houses', el);
      hs.innerHTML = '';
      for (let i = 0; i < h(t.index); i++) {
        const im = document.createElement('img');
        im.src = IMG + 'house.svg';
        im.alt = 'house';
        hs.appendChild(im);
      }
    });
  }

  function renderPlayers() {
    $('#players').innerHTML = players.map(p => `
      <li class="pcard${p.id === S.turn && !p.bankrupt ? ' active' : ''}${p.bankrupt ? ' out' : ''}" style="--c:${p.color}">
        <div>
          <strong>${esc(p.name)}</strong>${p.isBot ? ' <em>(CPU)</em>' : ''}${p.jailed ? ' <em>(in jail)</em>' : ''}${p.bankrupt ? ' <em>(bankrupt)</em>' : ''}
          <div class="nums"><span>Cash ${fmt(p.cash)}</span><span>Loan ${fmt(p.loan)}</span><span>${ownedBy(p.id).length} properties</span><span>Worth ${fmt(netWorth(p))}</span></div>
        </div>
      </li>`).join('');
  }

  function renderControls() {
    const p = cur();
    const free = !S.busy && !S.over && isMyTurn() && !p.isBot;
    const chip = $('#turnChip');
    chip.textContent = p.isBot ? `${p.name} (CPU) is playing` : ROOM_MODE && isMyTurn() ? 'Your turn' : `${p.name}'s turn`;
    chip.style.setProperty('--c', p.color);

    $('#rollBtn').disabled = !(free && !S.rolled && !S.debt);

    const bt = S.pendingBuy !== null ? TILES[S.pendingBuy] : null;
    $('#buyBtn').hidden = !bt;
    if (bt) {
      $('#buyBtn').textContent = `Buy ${bt.name} for ${fmt(bt.price)}`;
      $('#buyBtn').disabled = !(free && p.cash >= bt.price);
      $('#buyBtn').title = p.cash >= bt.price ? '' : 'Not enough cash. Take a loan from the bank first.';
    }

    $('#debtBtn').hidden = !S.debt;
    if (S.debt) {
      $('#debtBtn').textContent = `Pay ${fmt(S.debt.amount)}`;
      $('#debtBtn').disabled = !(free && p.cash >= S.debt.amount);
    }
    $('#bankruptBtn').hidden = !S.debt;
    $('#bankruptBtn').disabled = !free;

    $('#jailBtn').hidden = !(p.jailed && !S.rolled);
    $('#jailBtn').disabled = !(free && p.cash >= JAIL_FINE);

    $('#endBtn').disabled = !(free && S.rolled && !S.debt);
    $('#endGameBtn').hidden = ROOM_MODE;
    $('#endGameBtn').disabled = !free;
    $('#bankBtn').disabled = !free;
    $('#propsBtn').disabled = !free;
  }

  function render() { renderBoard(); renderPlayers(); renderControls(); if (ROOM_MODE) schedulePush(); else scheduleSave(); botKick(); }

  // ---------- money ----------
  function charge(p, amount, toId, reason) {
    if (p.cash >= amount) {
      p.cash -= amount;
      if (toId !== null) players[toId].cash += amount;
      log(`${p.name} paid ${fmt(amount)} for ${reason}${toId !== null ? ' to ' + players[toId].name : ''}.`);
      say(`${p.name} paid ${fmt(amount)} for ${reason}.`);
    } else {
      S.debt = { amount, toId, reason };
      log(`${p.name} owes ${fmt(amount)} for ${reason}.`);
      say(`${p.name} owes ${fmt(amount)} for ${reason} but has ${fmt(p.cash)}. Borrow from the bank or sell something, then pay. Or declare bankruptcy.`);
    }
  }

  function payDebt() {
    const p = cur(), d = S.debt;
    if (!d || p.cash < d.amount) return;
    p.cash -= d.amount;
    if (d.toId !== null) players[d.toId].cash += d.amount;
    log(`${p.name} paid ${fmt(d.amount)} for ${d.reason}.`);
    S.debt = null;
    say('Debt paid.');
    maybeExtra();
    render();
  }

  function passStart(p) {
    p.cash += SALARY;
    log(`${p.name} passed START and collected ${fmt(SALARY)}.`);
    if (p.loan > 0) {
      const interest = Math.round(p.loan * INTEREST);
      p.loan += interest;
      log(`The bank added ${fmt(interest)} interest to ${p.name}'s loan. It is now ${fmt(p.loan)}.`);
    }
  }

  // ---------- movement and landing ----------
  async function move(p, steps) {
    for (let i = 0; i < steps; i++) {
      p.pos = (p.pos + 1) % N;
      if (p.pos === 0) passStart(p);
      renderBoard();
      renderPlayers();
      await sleep(170);
    }
  }

  function sendToJail(p) {
    p.pos = JAIL_POS; p.jailed = true; p.jailTurns = 0;
    S.extra = false; S.rolled = true; S.pendingBuy = null;
    log(`${p.name} goes to jail.`);
    say(`${p.name} goes to jail. End your turn.`);
  }

  async function landOn(p) {
    const t = TILES[p.pos];
    switch (t.type) {
      case 'PROPERTY':
      case 'RAILWAY': {
        const o = owner[t.index];
        if (o === undefined) {
          S.pendingBuy = t.index;
          say(`${t.name} is for sale at ${fmt(t.price)}.${p.cash < t.price ? ' You need a loan to afford it.' : ''}`);
        } else if (o === p.id) {
          say(`You own ${t.name}. Welcome home.`);
        } else {
          charge(p, rentFor(t), o, `rent at ${t.name}`);
        }
        break;
      }
      case 'TAX': charge(p, t.price, null, t.name.toLowerCase()); break;
      case 'CHANCE': await drawChance(p); break;
      case 'GOTOJAIL': sendToJail(p); break;
      case 'JAIL': say('Just visiting the jail.'); break;
      case 'PARKING': say('Vishram. Have a cup of chai.'); break;
      default: say('Back at START.');
    }
  }

  const gain = (p, a) => { p.cash += a; };
  const CHANCE = [
    ['Diwali bonus from the company. Collect ₹1,000.', async p => gain(p, 1000)],
    ['You won a lottery prize. Collect ₹3,000.', async p => gain(p, 3000)],
    ['Bank dividend. Collect ₹1,500.', async p => gain(p, 1500)],
    ['Doctor’s fee. Pay ₹800 to the bank.', async p => charge(p, 800, null, 'the doctor’s fee')],
    ['Traffic challan. Pay ₹500 to the bank.', async p => charge(p, 500, null, 'a traffic challan')],
    ['Advance to START and collect ₹2,000.', async p => { p.pos = 0; passStart(p); }],
    ['Go back three steps.', async p => { p.pos = (p.pos - 3 + N) % N; renderBoard(); await sleep(300); await landOn(p); }],
    ['Go directly to jail.', async p => sendToJail(p)],
    ['It is your birthday. Collect ₹300 from every player.', async p => {
      alive().forEach(o => { if (o !== p) { const a = Math.min(300, o.cash); o.cash -= a; p.cash += a; } });
    }],
    ['Repair your houses. Pay ₹200 per house.', async p => {
      const n = ownedBy(p.id).reduce((s, t) => s + h(t.index), 0);
      if (n) charge(p, n * 200, null, 'house repairs'); else log(`${p.name} has no houses to repair.`);
    }]
  ];

  async function drawChance(p) {
    const [text, effect] = CHANCE[rnd(CHANCE.length)];
    log(`Chance: ${text}`);
    say(`Chance: ${text}`);
    await sleep(400);
    await effect(p);
  }

  // ---------- turn flow ----------
  function maybeExtra() {
    const p = cur();
    if (S.extra && !S.debt && !p.jailed && !p.bankrupt) {
      S.rolled = false; S.extra = false;
      $('#status').textContent += ' Doubles! Roll again.';
    }
  }

  async function roll() {
    const p = cur();
    if (S.busy || S.rolled || S.debt || S.over) return;
    S.busy = true; S.pendingBuy = null;
    renderControls();
    let a = 0, b = 0;
    for (let i = 0; i < 9; i++) { a = rnd(6); b = rnd(6); setDice(a, b); await sleep(70); }
    const dbl = a === b, steps = a + b + 2;
    log(`${p.name} rolled ${a + 1} and ${b + 1}.`);
    S.rolled = true; S.extra = false;

    if (p.jailed) {
      if (dbl) {
        p.jailed = false; p.jailTurns = 0;
        log(`${p.name} rolled doubles and is out of jail.`);
      } else {
        p.jailTurns++;
        if (p.jailTurns >= 3) {
          p.jailed = false; p.jailTurns = 0;
          log(`${p.name} served three turns and pays the jail fine.`);
          charge(p, JAIL_FINE, null, 'the jail fine');
        } else {
          say(`${p.name} stays in jail (turn ${p.jailTurns} of 3).`);
          S.busy = false; render();
          return;
        }
      }
    } else if (dbl) {
      S.doubles++;
      if (S.doubles >= 3) {
        log(`${p.name} rolled three doubles in a row.`);
        sendToJail(p);
        S.busy = false; render();
        return;
      }
      S.extra = true;
    }

    await move(p, steps);
    await landOn(p);
    maybeExtra();
    S.busy = false;
    render();
  }

  function endTurn() {
    let i = S.turn;
    do { i = (i + 1) % players.length; } while (players[i].bankrupt);
    S.turn = i; S.rolled = false; S.extra = false; S.doubles = 0; S.pendingBuy = null; S.debt = null;
    const p = cur();
    say(p.jailed ? `${p.name} is in jail. Roll doubles or pay ${fmt(JAIL_FINE)} to get out.` : `${p.name}, roll the dice.`);
    render();
  }

  function buy() {
    const p = cur();
    if (S.pendingBuy === null) return;
    const t = TILES[S.pendingBuy];
    if (p.cash < t.price) return;
    p.cash -= t.price;
    owner[t.index] = p.id;
    S.pendingBuy = null;
    log(`${p.name} bought ${t.name} for ${fmt(t.price)}.`);
    say(`${p.name} now owns ${t.name}.`);
    render();
  }

  function payJailFine() {
    const p = cur();
    if (!p.jailed || p.cash < JAIL_FINE) return;
    p.cash -= JAIL_FINE; p.jailed = false; p.jailTurns = 0;
    log(`${p.name} paid ${fmt(JAIL_FINE)} and left jail.`);
    say(`${p.name} is free. Roll the dice.`);
    render();
  }

  function declareBankrupt(auto = false) {
    const p = cur();
    if (!auto && !confirm(`${p.name}, really declare bankruptcy? You lose everything and leave the game.`)) return;
    const to = S.debt ? S.debt.toId : null;
    if (to !== null) players[to].cash += Math.max(0, p.cash);
    ownedBy(p.id).forEach(t => {
      houses[t.index] = 0;
      if (to !== null) owner[t.index] = to; else delete owner[t.index];
    });
    p.bankrupt = true; p.cash = 0; p.loan = 0; S.debt = null;
    log(`${p.name} is bankrupt and out of the game.`);
    if (alive().length === 1 || alive().every(x => x.isBot)) {
      const w = alive().sort((a, b) => netWorth(b) - netWorth(a))[0];
      S.over = true;
      S.winText = `${w.name} wins with ${fmt(w.cash)} in cash and ${ownedBy(w.id).length} properties.`;
      render();
      showWin(S.winText);
      if (ROOM_MODE) finishRoom(w.id); else submitGameResult(w.id === 0);
      return;
    }
    endTurn();
  }

  // ---------- bank dialog ----------
  function renderBank() {
    const p = cur(), room = Math.max(0, LOAN_LIMIT - p.loan);
    const borrow = [1000, 2500, 5000].map(a =>
      `<button class="btn" data-act="borrow" data-amt="${a}" ${a > room ? 'disabled' : ''}>${fmt(a)}</button>`).join('');
    const repay = [1000, 2500].map(a =>
      `<button class="btn" data-act="repay" data-amt="${a}" ${a > p.loan || a > p.cash ? 'disabled' : ''}>${fmt(a)}</button>`).join('');
    const all = Math.min(p.loan, p.cash);
    $('#bankBody').innerHTML = `
      <p><b>${esc(p.name)}</b>: cash ${fmt(p.cash)}, loan ${fmt(p.loan)}, credit left ${fmt(room)}</p>
      <p class="note">The bank adds ${INTEREST * 100}% interest to your loan every time you pass START. Repay early to pay less.</p>
      <h3>Borrow</h3><div class="row">${borrow}</div>
      <h3>Repay</h3><div class="row">${repay}
        <button class="btn" data-act="repay" data-amt="all" ${all <= 0 ? 'disabled' : ''}>Repay ${fmt(all)}</button></div>`;
  }

  $('#bankBody').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const p = cur();
    if (b.dataset.act === 'borrow') {
      const a = Number(b.dataset.amt);
      if (p.loan + a > LOAN_LIMIT) return;
      p.cash += a; p.loan += a;
      log(`${p.name} borrowed ${fmt(a)} from the bank.`);
    } else {
      const a = b.dataset.amt === 'all' ? Math.min(p.loan, p.cash) : Number(b.dataset.amt);
      if (a <= 0 || a > p.loan || a > p.cash) return;
      p.cash -= a; p.loan -= a;
      log(`${p.name} repaid ${fmt(a)} of the loan.`);
    }
    renderBank(); render();
  });

  // ---------- properties dialog ----------
  const groupHouses = t => groupOf(t.group).map(x => h(x.index));

  function renderProps() {
    const p = cur(), mine = ownedBy(p.id);
    if (!mine.length) {
      $('#propsBody').innerHTML = '<p>You do not own anything yet. Land on a city and buy it.</p>';
      return;
    }
    $('#propsBody').innerHTML = `<p class="note">Own every city of one colour to build. Build evenly. Selling to the bank pays 70% of the price.</p>` +
      mine.map(t => {
        const isCity = t.type === 'PROPERTY';
        const canBuild = isCity && ownsGroup(p.id, t.group) && h(t.index) < MAX_HOUSES &&
          h(t.index) === Math.min(...groupHouses(t)) && p.cash >= t.houseCost;
        const canSellHouse = isCity && h(t.index) > 0 && h(t.index) === Math.max(...groupHouses(t));
        const canSell = h(t.index) === 0;
        return `<div class="prow">
          <span class="sw" style="background:${t.color}"></span>
          <div><b>${esc(t.name)}</b><small>${isCity ? 'Houses ' + h(t.index) + ' of ' + MAX_HOUSES + ', ' : ''}rent ${fmt(rentFor(t))}</small></div>
          <div class="row">
            ${isCity ? `<button class="btn" data-act="build" data-i="${t.index}" ${canBuild ? '' : 'disabled'}>Build ${fmt(t.houseCost)}</button>
            <button class="btn" data-act="sellhouse" data-i="${t.index}" ${canSellHouse ? '' : 'disabled'}>Sell house</button>` : ''}
            <button class="btn" data-act="sell" data-i="${t.index}" ${canSell ? '' : 'disabled'}>Sell ${fmt(Math.round(t.price * 0.7))}</button>
          </div></div>`;
      }).join('');
  }

  $('#propsBody').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const p = cur(), t = TILES[Number(b.dataset.i)];
    if (b.dataset.act === 'build') {
      p.cash -= t.houseCost; houses[t.index] = h(t.index) + 1;
      log(`${p.name} built a house on ${t.name}. Rent is now ${fmt(rentFor(t))}.`);
    } else if (b.dataset.act === 'sellhouse') {
      p.cash += t.houseCost / 2; houses[t.index] = h(t.index) - 1;
      log(`${p.name} sold a house on ${t.name} for ${fmt(t.houseCost / 2)}.`);
    } else if (b.dataset.act === 'sell') {
      const v = Math.round(t.price * 0.7);
      p.cash += v; delete owner[t.index];
      log(`${p.name} sold ${t.name} to the bank for ${fmt(v)}.`);
    }
    renderProps(); render();
  });

  // ---------- computer players ----------
  const BOT_DELAY = typeof BOT_SPEED !== 'undefined' ? BOT_SPEED : 850;
  const PROFILES = {
    easy:   { buyChance: 0.5, reserve: 200,  build: false, buildReserve: 0,    borrow: null,     repayMargin: 4000 },
    normal: { buyChance: 1,   reserve: 1500, build: true,  buildReserve: 2500, borrow: 'sets',   repayMargin: 3000, maxLoanToBuild: 3000 },
    hard:   { buyChance: 1,   reserve: 800,  build: true,  buildReserve: 1500, borrow: 'always', repayMargin: 2000, maxLoanToBuild: 5000 }
  };
  let botRunning = false;
  const netWorth = p => p.cash - p.loan + ownedBy(p.id).reduce((s, t) => s + t.price + h(t.index) * t.houseCost, 0);

  function botKick() { if (!ROOM_MODE && !S.over && cur().isBot) botLoop(); }

  async function botLoop() {
    if (botRunning) return;
    botRunning = true;
    try {
      while (!S.over && cur().isBot && !cur().bankrupt) {
        await sleep(BOT_DELAY);
        if (S.over) break;
        try {
          await botStep();
        } catch (e) {                       // never let a bug freeze the game
          console.error('computer player error', e);
          S.busy = false;
          if (S.debt) declareBankrupt(true); else { S.rolled = true; endTurn(); }
        }
      }
    } finally { botRunning = false; }
  }

  async function botStep() {
    const p = cur(), prof = PROFILES[botLevel] || PROFILES.normal;
    if (S.busy || S.over || !p.isBot) return;
    if (S.debt) { botPayDebt(p); return; }
    if (!S.rolled) {
      if (p.jailed && p.cash >= JAIL_FINE * 4) payJailFine();
      await roll();
      return;
    }
    if (S.pendingBuy !== null) { botDecideBuy(p, prof); return; }
    botManage(p, prof);
    endTurn();
  }

  function botDecideBuy(p, prof) {
    const t = TILES[S.pendingBuy];
    const set = t.type === 'PROPERTY' ? groupOf(t.group) : TILES.filter(x => x.type === 'RAILWAY');
    const mine = set.filter(x => owner[x.index] === p.id).length;
    const completes = mine === set.length - 1;               // this purchase finishes a colour set
    let ok = false;
    if (completes || mine > 0 || Math.random() < prof.buyChance) {
      const keep = completes ? 0 : prof.reserve;              // cash to keep in hand afterwards
      if (p.cash - t.price >= keep) {
        ok = true;
      } else if (prof.borrow && (completes || prof.borrow === 'always')) {
        const a = Math.min(LOAN_LIMIT - p.loan, Math.ceil((t.price + keep - p.cash) / 500) * 500);
        if (a > 0 && p.cash + a >= t.price && p.loan + a <= 6000) {
          p.cash += a; p.loan += a;
          log(`${p.name} borrowed ${fmt(a)} from the bank.`);
          ok = true;
        }
      }
    }
    if (ok) { buy(); return; }
    log(`${p.name} passes on ${t.name}.`);
    say(`${p.name} passes on ${t.name}.`);
    S.pendingBuy = null;
    render();
  }

  function botManage(p, prof) {
    if (p.loan > 0) {                                          // repay the bank when cash is comfortable
      const a = Math.min(p.loan, Math.floor((p.cash - prof.repayMargin) / 500) * 500);
      if (a >= 500) { p.cash -= a; p.loan -= a; log(`${p.name} repaid ${fmt(a)} of the loan.`); }
    }
    if (!prof.build || p.loan > prof.maxLoanToBuild) return;   // do not build while deep in debt
    for (let built = 0; built < 3; built++) {                  // build evenly, keep some cash safe
      const t = ownedBy(p.id)
        .filter(x => x.type === 'PROPERTY' && ownsGroup(p.id, x.group) && h(x.index) < MAX_HOUSES &&
                     h(x.index) === Math.min(...groupHouses(x)) && p.cash - x.houseCost >= prof.buildReserve)
        .sort((a, b) => b.price - a.price)[0];
      if (!t) break;
      p.cash -= t.houseCost; houses[t.index] = h(t.index) + 1;
      log(`${p.name} built a house on ${t.name}. Rent there is now ${fmt(rentFor(t))}.`);
    }
  }

  function botPayDebt(p) {
    if (p.cash < S.debt.amount) botRaiseCash(p, S.debt.amount - p.cash);
    if (p.cash >= S.debt.amount) payDebt();
    else { log(`${p.name} cannot pay and goes bankrupt.`); declareBankrupt(true); }
  }

  // loan first, then houses, then whole properties
  function botRaiseCash(p, need) {
    const room = LOAN_LIMIT - p.loan;
    if (room > 0) {
      const a = Math.min(room, Math.ceil(need / 500) * 500);
      p.cash += a; p.loan += a; need -= a;
      log(`${p.name} borrowed ${fmt(a)} from the bank to pay a debt.`);
    }
    while (need > 0) {
      const t = ownedBy(p.id)
        .filter(x => x.type === 'PROPERTY' && h(x.index) > 0 && h(x.index) === Math.max(...groupHouses(x)))
        .sort((a, b) => b.houseCost - a.houseCost)[0];
      if (!t) break;
      houses[t.index] = h(t.index) - 1; p.cash += t.houseCost / 2; need -= t.houseCost / 2;
      log(`${p.name} sold a house on ${t.name}.`);
    }
    while (need > 0) {
      const t = ownedBy(p.id).filter(x => h(x.index) === 0).sort((a, b) => a.price - b.price)[0];
      if (!t) break;
      const v = Math.round(t.price * 0.7);
      delete owner[t.index]; p.cash += v; need -= v;
      log(`${p.name} sold ${t.name} to the bank for ${fmt(v)}.`);
    }
  }

  // Ends a one-screen or computer game early: the richest player wins.
  function endGameNow(auto = false) {
    if (S.over || ROOM_MODE) return;
    if (!auto && !confirm('End the game now? The player with the highest net worth wins (cash + properties + houses - loan).')) return;
    const w = alive().sort((a, b) => netWorth(b) - netWorth(a))[0];
    S.over = true; S.pendingBuy = null; S.debt = null;
    S.winText = `${w.name} wins with a net worth of ${fmt(netWorth(w))}.`;
    log(`The game was ended early. ${S.winText}`);
    render();
    showWin(S.winText);
    submitGameResult(w.id === 0);
  }

  // ---------- wiring ----------
  $('#rollBtn').addEventListener('click', roll);
  $('#buyBtn').addEventListener('click', buy);
  $('#debtBtn').addEventListener('click', payDebt);
  $('#bankruptBtn').addEventListener('click', () => declareBankrupt());
  $('#jailBtn').addEventListener('click', payJailFine);
  $('#endBtn').addEventListener('click', endTurn);
  $('#endGameBtn').addEventListener('click', () => endGameNow());
  $('#bankBtn').addEventListener('click', () => { renderBank(); $('#bankDialog').showModal(); });
  $('#propsBtn').addEventListener('click', () => { renderProps(); $('#propsDialog').showModal(); });

  (async () => {
    if (ROOM_MODE) { say('Connecting to the room…'); render(); startRoomSync(); return; }
    const restored = RESUME ? await restoreSavedGame() : false;
    if (!restored) log('Game started. Everyone begins with ' + fmt(START_CASH) + '.');
    say(`${cur().name}, ${S.rolled ? 'continue your turn.' : 'roll the dice.'}`);
    render();
  })();
})();