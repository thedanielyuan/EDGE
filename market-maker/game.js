{
  const E = window.Engine, F = window.Feedback, S = window.Sprites;
  const $ = (id) => document.getElementById(id);
  const { fmt, signed } = F;
  const KEY = 'market-maker-v1';
  const INFO = {
    1: ['Fair price', 'Quick mental maths'],
    2: ['Set a gap', 'Buy and sell prices'],
    3: ['Live dice', 'Update as dice appear'],
  };
  const BOTS = {
    lucky: ['Lucky', 'Imagines a random roll of the hidden dice and trades on it.'],
    hunch: ['Hunch', 'Does the same as Lucky, with a different roll in mind.'],
    abacus: ['Abacus', 'Knows the fair price exactly and punishes a price on the wrong side of it.'],
    shark: ['Shark', 'Has peeked at half of the hidden dice, rounded up. Trades only when your price is wrong for what it saw.'],
  };
  const PASS = { 1: 80, 2: 70, 3: 70 }; // percent; 70 is also where a quote starts to count as good

  let store = { best: {}, mistakes: {} };
  try { 
    const old = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const k of ['best', 'mistakes', 'run']) if (old[k] && typeof old[k] === 'object') store[k] = old[k];
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

  // Everything about the run in progress. Plain data, so it can survive a page update.
  let g;
  let shownAt = 0;
  let answeredAt = -1e9;

  const round = () => g.rounds[g.i];
  const seconds = (s) => `${fmt(Math.round(s * 10) / 10)}s`;
  const isLastQuote = (r) => r.shown === r.dice.length - 1;
  const settlesNow = () => g.level === 2 || (g.level === 3 && isLastQuote(round()));

  function start(level, rounds) {
    g = { level, rounds: rounds || E.makeRounds(level), practice: !!rounds, i: 0, phase: 'quote', log: [], trades: [], prev: null, money: 0, expected: 0 };
    show();
  }

  function submit() {
    const read = (id) => {
      const raw = $(id).value.trim().replace(',', '.').replace('\u2212', '-');
      const x = /^[-+]?(\d+\.?\d{0,2}|\.\d{1,2})$/.test(raw) ? Number(raw) : NaN;
      return Math.abs(x) <= 1000 ? x : NaN;
    };
    const fail = (msg, id) => { $('error').textContent = msg; $(id).focus(); $(id).select(); };
    const r = round();
    if (g.level === 1) {
      const answer = read('fair');
      if (Number.isNaN(answer)) return fail('Type a number such as 10.5, up to 1000 and with 2 decimals at most.', 'fair');
      const secs = (performance.now() - shownAt) / 1000;
      const mark = E.markFair(r, answer);
      const ok = mark.type === 'good';
      // The first round includes time spent reading the page, so it is never slow.
      const slow = ok && secs > 10 && g.log.length > 0;
      record({ said: fmt(answer), secs, score: ok ? 100 : 0, mistakes: ok ? (slow ? ['slow'] : []) : [mark.type], miss: !ok, ...F.fairFeedback(r, answer, mark, slow || !ok ? secs : 0) });
    } else {
      const bid = read('bid'), ask = read('sell');
      if (Number.isNaN(bid)) return fail('Type a buy price up to 1000, with 2 decimals at most.', 'bid');
      if (Number.isNaN(ask)) return fail('Type a sell price up to 1000, with 2 decimals at most.', 'sell');
      if (bid >= ask) return fail('Your buy price must be below your sell price.', 'bid');
      const pos = E.position(g.trades);
      const mark = E.markQuote(r, bid, ask, pos);
      const trades = E.botTrades(r, bid, ask);
      const mid = (bid + ask) / 2;
      const stale = !mark.shaded && F.isStale(g.prev, mark.fair, mid) && Math.sign(mark.fair - mid) === Math.sign(mark.fair - g.prev.fair);
      const fb = F.quoteFeedback(r, bid, ask, mark, g.prev);
      g.trades = g.level === 3 ? g.trades.concat(trades) : trades;
      g.expected = (g.level === 3 ? g.expected : 0) + E.settle(trades, mark.fair);
      g.prev = g.level === 3 ? { fair: mark.fair, mid } : null;
      const entry = { said: `${fmt(bid)} / ${fmt(ask)}`, bid, ask, score: mark.score, mark, bots: trades, miss: mark.type !== 'good', mistakes: [], ...fb };
      if (stale) entry.mistakes = ['stale'];
      else if (entry.miss) entry.mistakes = [mark.type];
      if (settlesNow()) {
        entry.settled = E.settle(g.trades, E.view(r).total);
        entry.pos = E.position(g.trades);
        entry.count = g.trades.filter((t) => t.side).length;
        entry.edge = g.expected;
        g.money += entry.settled;
      }
      record(entry);
    }
    g.phase = 'feedback';
    answeredAt = performance.now();
    show();
  }

  function record(entry) {
    g.log.push({ ...entry, round: round() });
    for (const m of entry.mistakes) store.mistakes[m] = (Number(store.mistakes[m]) || 0) + 1;
    save();
  }

  function next() {
    // A double tap or held Enter must not skip the feedback.
    if (g.phase === 'feedback' && performance.now() - answeredAt < 400) return;
    if (g.phase === 'done') return start(g.practice || g.level === 3 || average() < PASS[g.level] ? g.level : g.level + 1);
    if (g.i + 1 < g.rounds.length) {
      if (settlesNow()) { g.trades = []; g.expected = 0; g.prev = null; }
      g.i++;
      g.phase = 'quote';
    } else {
      g.phase = 'done';
      if (!g.practice) store.best[g.level] = Math.max(Number(store.best[g.level]) || 0, average());
      save();
    }
    show();
  }

  const average = () => Math.round(g.log.reduce((a, e) => a + e.score, 0) / g.log.length);

  // ---------- drawing ----------
  function show() {
    const r = round(), v = E.view(r), quoting = g.phase === 'quote';
    const entry = quoting ? null : g.log[g.log.length - 1];
    const reveal = !quoting && settlesNow();

    $('levels').innerHTML = [1, 2, 3].map((l) => {
      const best = Number(store.best[l]);
      const note = best >= 0 ? `Best ${best}%${best >= PASS[l] ? ', passed' : ''}` : INFO[l][1];
      return `<button type="button" id="level-${l}" data-level="${l}" aria-current="${l === g.level}">${l}. ${INFO[l][0]}<small>${note}</small></button>`;
    }).join('');

    $('dice').innerHTML = r.dice.map((d, i) => {
      const seen = i < r.shown || reveal;
      const fresh = seen && (i >= r.shown || (quoting && g.level === 3 && i === r.shown - 1));
      return `<span role="img" aria-label="${seen ? `die showing ${d}` : 'hidden die'}"${fresh ? ' class="new"' : ''}>${S.die(seen ? d : null)}</span>`;
    }).join('');
    $('contract').textContent = reveal
      ? `The dice total ${v.total}.`
      : `${v.seen.length} shown, ${v.hidden} hidden. The contract pays the total of all ${r.dice.length === 1 ? 'the dice, just this one' : r.dice.length + ' dice'}.`;

    const acts = entry && entry.bots && g.phase === 'feedback' ? entry.bots : [];
    $('bots').innerHTML = Object.keys(BOTS).map((id, i) => {
      const t = acts.find((x) => x.id === id);
      const say = t ? `<div class="say ${t.side || ''}" style="animation-delay:${i * 0.15}s">${t.side === 'buys' ? `I buy at ${fmt(t.price)}` : t.side === 'sells' ? `I sell at ${fmt(t.price)}` : 'No trade'}</div>` : '';
      return `<div class="bot">${say}${S.bot(id)}</div>`;
    }).join('');

    $('status').innerHTML = statusLine(v);
    $('form').hidden = !quoting;
    $('error').textContent = '';
    $('next').hidden = quoting;
    if (quoting) drawForm(r);
    else drawResult(entry);
    drawReview();
    store.run = g;
    save();

    if (quoting) {
      if (g.log.length && $('table').getBoundingClientRect().top < 0) $('table').scrollIntoView();
      shownAt = performance.now();
      $(g.level === 1 ? 'fair' : 'bid').focus({ preventScroll: true });
    } else {
      $('next').focus({ preventScroll: true });
      $('result').querySelector('h3').scrollIntoView({ block: 'nearest' });
    }
  }

  function statusLine(v) {
    const bits = [];
    if (g.level === 3) {
      bits.push(`Game <b>${Math.floor(g.i / 5) + 1}</b> of 2`, `Quote <b>${(g.i % 5) + 1}</b> of 5`);
      if (g.phase === 'quote' || !settlesNow()) {
        const pos = E.position(g.trades);
        bits.push(`You hold <b>${pos === 0 ? 'nothing' : pos > 0 ? `${pos} bought` : `${-pos} sold`}</b>`);
      }
    } else bits.push(`Round <b>${g.i + 1}</b> of ${g.rounds.length}`);
    if (g.level > 1) bits.push(`Money <b>${signed(g.money)}</b>`);
    if (g.log.length) bits.push(`Score <b>${average()}%</b>`);
    if (g.practice) bits.push('Practising your mistakes');
    return bits.map((b) => `<span>${b}</span>`).join('');
  }

  function drawForm(r) {
    const field = (id, name, cls) => `<label class="${cls}" for="${id}">${name}<input id="${id}" type="text" inputmode="decimal" enterkeyhint="go"></label>`;
    $('ask').textContent = g.level === 1 ? 'What is the fair price?'
      : g.level === 3 && r.shown ? `A ${r.dice[r.shown - 1]} was rolled. Set your new prices.`
      : 'Work out the fair price, then buy below it and sell above it.';
    $('fields').innerHTML = g.level === 1
      ? `${field('fair', 'Fair price', '')}<button class="go">Check</button>`
      : `${field('bid', 'Buy price', 'buy')}${field('sell', 'Sell price', 'sell')}<button class="go">Show the bots</button>`;
    $('result').innerHTML = '';
    $('result').className = '';
  }

  function drawResult(e) {
    if (g.phase === 'done') return drawSummary();
    $('result').className = e.miss || e.mistakes.length ? 'bad' : '';
    $('result').innerHTML = `<h3>${e.title}</h3><p>${e.text}</p>${e.mark ? rangeChart(e) + `<p>${F.working(e.round)}</p>` + moneyLine(e) : ''}`;
    const last = g.i + 1 === g.rounds.length;
    $('next').textContent = last ? 'See how you did' : g.level === 3 ? (settlesNow() ? 'Start game 2' : 'Show the next die') : 'Next round';
  }

  function moneyLine(e) {
    if (e.settled === undefined) {
      const n = e.bots.filter((t) => t.side).length;
      return n ? '' : '<p class="money">No bot traded this time.</p>';
    }
    if (!e.count) return '<p class="money">No bot traded, so you made nothing.</p>';
    const which = g.level === 3 ? 'this game' : 'this round';
    // Edge is measured on the trades that really happened, against the fair price at the time.
    const luck = F.luckNote(e.mark.value, e.settled);
    const note = g.level === 2 ? luck
      : Math.abs(e.edge) > 0.005 && e.edge > 0 !== e.settled > 0 && e.settled !== 0
        ? `Measured against the fair price at the time, your trades were worth ${signed(e.edge)}, so the dice decided the rest.` : '';
    return `<p class="money">The dice came to ${E.view(e.round).total}, so you ${e.settled < 0 ? 'lost' : 'made'} ${fmt(Math.abs(e.settled))} ${which}. ${note}</p>`;
  }

  function rangeChart({ bid, ask, mark }) {
    const reach = Math.max(...[bid, ask, mark.bestBid, mark.bestAsk].map((x) => Math.abs(x - mark.fair))) * 1.1;
    const at = (x) => 50 + (50 * (x - mark.fair)) / reach;
    const row = (name, lo, hi, cls) => `<div class="row ${cls}"><b>${name}</b><div class="track"><div class="bar" style="left:${at(lo)}%;width:${at(hi) - at(lo)}%"></div></div></div>`;
    return `<div class="range" role="img" aria-label="Your prices ${fmt(bid)} to ${fmt(ask)}, best prices ${fmt(mark.bestBid)} to ${fmt(mark.bestAsk)}, fair price ${fmt(mark.fair)}">
      ${row(`You`, bid, ask, '')}${row('Best', mark.bestBid, mark.bestAsk, 'best')}
      <div class="fair">Fair ${fmt(mark.fair)}</div>
      <div>You ${fmt(bid)} to ${fmt(ask)}. Best ${fmt(mark.bestBid)} to ${fmt(mark.bestAsk)}.</div></div>`;
  }

  function drawSummary() {
    const misses = g.log.filter((e) => e.miss), flagged = g.log.filter((e) => e.miss || e.mistakes.length).length, score = average(), passed = score >= PASS[g.level];
    const figure = (n, label) => `<div><b>${n}</b>${label}</div>`;
    const figures = [figure(`${score}%`, g.level === 1 ? 'answers right' : 'price quality')];
    if (g.level === 1) figures.push(figure(seconds(g.log.reduce((a, e) => a + e.secs, 0) / g.log.length), 'average time'));
    else figures.push(figure(signed(g.money), 'money made'));
    figures.push(figure(flagged, flagged === 1 ? 'thing to fix' : 'things to fix'));
    const text = g.practice ? 'Those were the rounds you got wrong last time.'
      : passed ? (g.level < 3 ? `You passed level ${g.level}. Level ${g.level + 1} is ready.` : 'You passed the hardest level.')
      : `You need ${PASS[g.level]}% to pass. ${flagged ? 'Each mistake is listed below with how to fix it.' : 'No single big mistake, but your prices were some way off the best ones.'}`;
    $('result').className = '';
    $('result').innerHTML = `<h3>${g.practice ? 'Practice done' : `Level ${g.level} finished`}</h3><div class="big">${figures.join('')}</div><p>${text}</p>${
      misses.length && g.level < 3 ? '<button type="button" id="retry" class="quiet">Practise the rounds you got wrong</button><br>' : ''}`;
    $('next').textContent = g.practice || g.level === 3 || !passed ? `Play level ${g.level} again` : `Go to level ${g.level + 1}`;
  }

  function drawReview() {
    const rows = Object.entries(store.mistakes).map(([k, n]) => [k, Number(n) || 0]).filter(([k, n]) => F.MISTAKES[k] && n > 0).sort((a, b) => b[1] - a[1]);
    $('habit').textContent = rows.length ? `Fix this first. ${F.MISTAKES[rows[0][0]].tip}` : 'None yet. Mistakes from every run are counted here, so you can see your habits.';
    $('tally').innerHTML = rows.map(([k, n]) => `<div class="t"><div>${F.MISTAKES[k].name}</div><i style="width:${(100 * n) / rows[0][1]}%"></i><span>${n}</span></div>`).join('');
    $('clear').hidden = !rows.length;
    $('log').innerHTML = g.log.length ? g.log.map((e, i) => `<details${e.miss || e.mistakes.length ? ' class="miss"' : ''}><summary><span>${i + 1}</span><span>${e.title}</span><span>${e.said}</span></summary><p>${e.text}${e.mark ? ' ' + F.working(e.round) : ''}</p></details>`).join('')
      : '<p style="padding:0">Your rounds appear here as you play. Open one to see what happened.</p>';
  }

  // ---------- events ----------
  $('form').addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
  $('next').addEventListener('click', next);
  $('levels').addEventListener('click', (ev) => { const b = ev.target.closest('[data-level]'); const l = b && Number(b.dataset.level); if (b && (l !== g.level || g.phase === 'done')) start(l); });
  $('result').addEventListener('click', (ev) => { if (ev.target.id === 'retry') start(g.level, g.log.filter((e) => e.miss).map((e) => e.round)); });
  $('clear').addEventListener('click', () => { store.mistakes = {}; save(); drawReview(); $(g.phase === 'quote' ? (g.level === 1 ? 'fair' : 'bid') : 'next').focus(); });
  document.addEventListener('keydown', (ev) => { if (ev.repeat && ev.key === 'Enter') ev.preventDefault(); });
  $('cast').innerHTML = Object.entries(BOTS).map(([id, [name, what]]) => `<div>${S.bot(id)}<b>${name}</b>${what}</div>`).join('');

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => g);
  const boot = (old) => {
    try { g = old && old.rounds ? old : store.run; show(); } catch { start(1); }
  };
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
