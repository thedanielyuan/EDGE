// Run: node --test
// Expected numbers here come from the rules of the game (simulation, or listing
// every dice roll), not from the engine's own formulas.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./engine.js');

const HIDDEN = [1, 2, 3, 4, 5];
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-7, `${msg}: ${a} vs ${b}`);
const add = (xs) => xs.reduce((a, b) => a + b, 0);

// mulberry32
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const die = (rng) => 1 + Math.floor(rng() * 6);

const SEEN = [2, 5]; // fair is 7 + 3.5 x hidden
const roundWith = (hidden) => ({ dice: [...SEEN, ...Array(hidden).fill(1)], shown: 2 });
const fairWith = (hidden) => 7 + 3.5 * hidden;
const markAt = (hidden, down, up, pos) => E.markQuote(roundWith(hidden), fairWith(hidden) + down, fairWith(hidden) + up, pos);

function allRolls(n) {
  let out = [[]];
  for (let i = 0; i < n; i++) out = out.flatMap((r) => [1, 2, 3, 4, 5, 6].map((d) => [...r, d]));
  return out;
}

// Average profit of each side of a quote, listing every roll and applying the rules.
const exact = Object.fromEntries(HIDDEN.map((hidden) => {
  const peeked = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 }[hidden];
  const fair = fairWith(hidden);
  const rolls = allRolls(hidden).map((r) => ({ total: 7 + add(r), limit: 7 + add(r.slice(0, peeked)) + 3.5 * (hidden - peeked) }));
  const avg = (f) => add(rolls.map(f)) / rolls.length;
  // a guesser's roll says nothing about the real dice, so each trade is worth price against fair
  const ask = (a) => ({
    guessers: 2 * avg((r) => (r.total >= a ? 1 : 0)) * (a - fair),
    shark: avg((r) => (r.limit > a ? a - r.total : 0)),
    abacus: fair > a ? a - fair : 0,
  });
  const bid = (b) => ({
    guessers: 2 * avg((r) => (r.total <= b ? 1 : 0)) * (fair - b),
    shark: avg((r) => (r.limit < b ? r.total - b : 0)),
    abacus: fair < b ? fair - b : 0,
  });
  return [hidden, { ask, bid }];
}));
const worth = (s) => s.guessers + s.shark + s.abacus;

test('view: fair price is the shown sum plus 3.5 per hidden die', () => {
  const v = E.view({ dice: [6, 2, 1, 4], shown: 2 });
  assert.deepEqual(v, { seen: [6, 2], hidden: 2, seenSum: 8, total: 13, fair: 15 });
  assert.equal(E.view({ dice: [3], shown: 0 }).fair, 3.5);
});

test('totals matches a count of every roll', () => {
  for (const n of HIDDEN) {
    const count = {};
    const rolls = allRolls(n);
    for (const r of rolls) count[add(r)] = (count[add(r)] || 0) + 1;
    const got = E.totals(n);
    assert.equal(got.length, Object.keys(count).length);
    for (const [t, p] of got) near(p, count[t] / rolls.length, `${n} dice, total ${t}`);
  }
});

test('simulated profit against the final dice total agrees with markQuote', () => {
  const quotes = [
    [-2, 2], [-3.5, 3.5], [-0.5, 0.5], // centred
    [-4, 1], [-0.25, 3.25], // lopsided
    [1.5, 3], [-3, -1], // both prices on one side of fair
  ];
  const N = 30000;
  const rng = seeded(20240607);
  for (const hidden of HIDDEN) for (const [down, up] of quotes) {
    const fair = fairWith(hidden);
    const round = { dice: [...SEEN, ...Array(hidden).fill(0)], shown: 2 };
    let s = 0;
    let s2 = 0;
    for (let i = 0; i < N; i++) {
      let total = 7;
      for (let j = 0; j < hidden; j++) total += round.dice[2 + j] = die(rng);
      const p = E.settle(E.botTrades(round, fair + down, fair + up, rng), total);
      s += p;
      s2 += p * p;
    }
    const mean = s / N;
    const se = Math.sqrt((s2 / N - mean * mean) / N);
    const { value } = markAt(hidden, down, up);
    assert.ok(se < 0.1, `simulation too noisy: ${se}`);
    assert.ok(Math.abs(mean - value) <= 4.5 * se + 1e-9, `${hidden} hidden, ${down}/${up}: simulated ${mean} +- ${se}, engine ${value}`);
  }
});

test('markQuote value and breakdown match a listing of every roll', () => {
  for (const hidden of HIDDEN) for (const [down, up] of [[-2, 2], [-1.25, 4], [-6, 0.5], [0, 0.25], [1, 2], [-4, -2.5], [-40, 40]]) {
    const a = exact[hidden].ask(fairWith(hidden) + up);
    const b = exact[hidden].bid(fairWith(hidden) + down);
    const m = markAt(hidden, down, up);
    near(m.value, worth(a) + worth(b), `value ${hidden} ${down}/${up}`);
    near(m.guessers, a.guessers + b.guessers, `guessers ${hidden} ${down}/${up}`);
    near(m.shark, a.shark + b.shark, `shark ${hidden} ${down}/${up}`);
  }
});

test('no bid/ask on a 0.25 grid beats bestHalfGap', () => {
  for (const hidden of HIDDEN) {
    const fair = fairWith(hidden);
    const best = E.bestHalfGap(hidden);
    const reach = 2.5 * hidden + 1;
    const offsets = [];
    for (let x = -reach; x <= reach; x += 0.25) offsets.push(x);
    const asks = offsets.map((x) => worth(exact[hidden].ask(fair + x)));
    const bids = offsets.map((x) => worth(exact[hidden].bid(fair + x)));
    let top = -Infinity;
    for (let i = 0; i < offsets.length; i++) for (let j = i + 1; j < offsets.length; j++) top = Math.max(top, bids[i] + asks[j]);
    near(2 * best.value, top, `best value, ${hidden} hidden`);
    assert.ok(best.value > 0 && best.g > 0);
    const m = markAt(hidden, -best.g, best.g);
    assert.equal(m.score, 100);
    assert.equal(m.type, 'good');
    near(m.bestBid, fair - best.g, 'bestBid');
    near(m.bestAsk, fair + best.g, 'bestAsk');
  }
});

test('settle and position: a bot that buys leaves you short', () => {
  const buys = [{ side: 'buys', price: 12 }];
  const sells = [{ side: 'sells', price: 9 }];
  assert.equal(E.settle(buys, 10), 2);
  assert.equal(E.settle(buys, 15), -3);
  assert.equal(E.settle(sells, 10), 1);
  assert.equal(E.settle(sells, 5), -4);
  assert.equal(E.position(buys), -1);
  assert.equal(E.position(sells), 1);
  const both = [...buys, ...sells, { side: null, price: null }];
  assert.equal(E.position(both), 0);
  for (const total of [2, 10, 30]) assert.equal(E.settle(both, total), 3); // bought 9, sold 12
  assert.equal(E.settle([], 10), 0);
});

test('bots follow their own trading rules', () => {
  const rng = seeded(7);
  const seenSides = new Set();
  for (const hidden of HIDDEN) for (let i = 0; i < 1500; i++) {
    const dice = [...SEEN, ...Array.from({ length: hidden }, () => die(rng))];
    const before = dice.slice();
    const fair = fairWith(hidden);
    const bid = fair + Math.round(rng() * 12 - 8) / 2;
    const ask = bid + 0.5 + Math.floor(rng() * 8) / 2;
    const trades = E.botTrades({ dice, shown: 2 }, bid, ask, rng);
    assert.deepEqual(dice, before, 'the round is not changed');
    assert.deepEqual(trades.map((t) => t.id), ['lucky', 'hunch', 'abacus', 'shark']);
    for (const t of trades) {
      const guesser = t.id === 'lucky' || t.id === 'hunch';
      const buys = guesser ? ask <= t.limit : ask < t.limit;
      const sells = guesser ? bid >= t.limit : bid > t.limit;
      assert.equal(t.side, buys ? 'buys' : sells ? 'sells' : null);
      assert.equal(t.price, buys ? ask : sells ? bid : null);
      seenSides.add(t.id + t.side);
    }
    assert.equal(trades[2].limit, fair);
    for (const t of trades.slice(0, 2)) assert.ok(Number.isInteger(t.limit) && t.limit >= 7 + hidden && t.limit <= 7 + 6 * hidden);
    // the shark's value must come from real hidden dice, half of them rounded up
    const peeked = Math.floor((hidden + 1) / 2);
    let sums = [[0, 0]];
    for (const d of dice.slice(2)) sums = sums.flatMap(([n, s]) => [[n, s], [n + 1, s + d]]);
    const possible = sums.filter(([n]) => n === peeked).map(([, s]) => 7 + s + 3.5 * (hidden - peeked));
    assert.ok(possible.includes(trades[3].limit), `shark limit ${trades[3].limit} from ${dice}`);
  }
  assert.equal(seenSides.size, 12, 'every bot buys, sells and passes at some point');
});

test('ties: guessers trade at their own price, abacus and shark do not', () => {
  // rng 0.5 rolls a 4 every time
  const round = { dice: [4], shown: 0 };
  assert.deepEqual(E.botTrades(round, 1, 4, () => 0.5).map((t) => t.side), ['buys', 'buys', null, null]);
  assert.deepEqual(E.botTrades(round, 4, 6, () => 0.5).map((t) => t.side), ['sells', 'sells', 'sells', null]);
  assert.deepEqual(E.botTrades(round, 3, 3.5, () => 0.5).map((t) => t.side), ['buys', 'buys', null, 'buys']);
});

test('rounds have valid dice, and 1 to 5 hidden', () => {
  const rng = seeded(3);
  for (const level of [1, 2, 3]) for (let i = 0; i < 50; i++) for (const r of E.makeRounds(level, rng)) {
    assert.ok(r.dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6));
    const { hidden } = E.view(r);
    assert.ok(hidden >= 1 && hidden <= 5);
  }
});

test('level 3 is two games of five rounds, each game keeping its dice', () => {
  const rng = seeded(11);
  let changed = 0;
  for (let i = 0; i < 20; i++) {
    const rounds = E.makeRounds(3, rng);
    assert.deepEqual(rounds.map((r) => r.shown), [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
    for (let j = 0; j < 10; j++) assert.deepEqual(rounds[j].dice, rounds[j < 5 ? 0 : 5].dice);
    if (String(rounds[0].dice) !== String(rounds[5].dice)) changed++;
  }
  assert.ok(changed >= 19, 'the second game gets fresh dice');
});

test('markQuote: every type is reachable with a clear example', () => {
  for (const hidden of HIDDEN) {
    const { g } = E.bestHalfGap(hidden);
    assert.equal(markAt(hidden, 0.5, 6).type, 'buyHigh');
    assert.equal(markAt(hidden, -6, -0.5).type, 'sellLow');
    assert.equal(markAt(hidden, -0.25, 0.25).type, 'tight');
    assert.equal(markAt(hidden, -20, 20).type, 'wide');
    assert.equal(markAt(hidden, -2 * g, 0).type, 'offCentre');
    assert.equal(markAt(hidden, 0, 2 * g).type, 'offCentre');
  }
});

test('markQuote: scores stay in 0..100 and mirror-image quotes match', () => {
  for (const hidden of HIDDEN) for (let down = -8; down <= 3; down += 0.5) for (let up = down + 0.5; up <= 8; up += 0.5) {
    const m = markAt(hidden, down, up);
    const mirror = markAt(hidden, -up, -down);
    assert.ok(Number.isInteger(m.score) && m.score >= 0 && m.score <= 100);
    assert.ok(m.pGuess >= 0 && m.pGuess <= 1);
    assert.equal(m.score, mirror.score);
    near(m.lean, -mirror.lean, 'lean');
    if (m.type === 'good') assert.ok(m.score >= 70 && down <= 0 && up >= 0);
  }
});

test('markQuote: only a small lean against your position counts as shading', () => {
  // lean -0.5: right when long, wrong when short, off the table when flat
  assert.equal(markAt(3, -3, 2, 2).shaded, true);
  assert.equal(markAt(3, -3, 2, -2).shaded, false);
  assert.equal(markAt(3, -3, 2, 0).shaded, false);
  assert.equal(markAt(3, -2, 3, -2).shaded, true);
  assert.equal(markAt(3, -4, 1, 2).shaded, false, 'lean of 1.5 is too much');
  assert.equal(markAt(3, -2.5, 2.5, 2).shaded, false);
  // shading lowers the bar for good from 70 to 60 (4 hidden, -5.5/3.5 scores 62)
  assert.equal(markAt(4, -5.5, 3.5, 0).type === 'good', false);
  assert.equal(markAt(4, -5.5, 3.5, 2).type, 'good');
});

const eachWeakQuote = (check) => {
  for (const hidden of HIDDEN) for (const pos of [-2, 0, 2]) {
    for (let down = -3.5 * hidden; down <= 0; down += 0.5) for (let up = 0; up <= 3.5 * hidden; up += 0.5) {
      if (down === up) continue;
      const m = markAt(hidden, down, up, pos);
      if (m.type !== 'good') check(m, hidden, down, up, `${hidden} hidden, ${down}/${up} from fair, position ${pos}, score ${m.score}`);
    }
  }
};

test('markQuote: never says tight or wide when the gap is exactly the best gap', () => {
  const wrong = [];
  eachWeakQuote((m, hidden, down, up, label) => {
    if ((m.type === 'tight' || m.type === 'wide') && Math.abs(m.gap - m.bestGap) < 1e-9) wrong.push(`${label}: ${m.type}`);
  });
  assert.deepEqual(wrong, []);
});

test('markQuote: never blames centring when both prices are too close to fair', () => {
  const wrong = [];
  eachWeakQuote((m, hidden, down, up, label) => {
    const { g } = E.bestHalfGap(hidden);
    if (m.type === 'offCentre' && -down < g && up < g) wrong.push(label);
  });
  assert.deepEqual(wrong, []);
});

test('markQuote: never blames centring when both prices are too far from fair', () => {
  const wrong = [];
  eachWeakQuote((m, hidden, down, up, label) => {
    const { g } = E.bestHalfGap(hidden);
    if (m.type === 'offCentre' && -down > g && up > g) wrong.push(label);
  });
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} quotes`);
});

test('markFair: names each slip', () => {
  const round = { dice: [6, 4, 1, 1, 1], shown: 2 }; // shown 10, three hidden, fair 20.5
  const cases = {
    20.5: 'good', 19: 'average', 22: 'average', 10: 'noHidden', 10.5: 'noShown', 17.5: 'noShown', 17: 'count', 24: 'count', 21.5: 'sum', 0: 'sum',
  };
  for (const [answer, type] of Object.entries(cases)) assert.deepEqual(E.markFair(round, Number(answer)), { type, fair: 20.5 }, answer);
});

test('markFair: with nothing shown it never talks about shown dice', () => {
  for (const n of [1, 2]) for (let a = 0; a <= 15; a += 0.5) {
    const { type } = E.markFair({ dice: Array(n).fill(6), shown: 0 }, a);
    assert.equal(type === 'good', a === 3.5 * n);
    assert.ok(type !== 'noShown' && type !== 'noHidden');
  }
});

test('markFair: only the exact fair price is right, for every level 1 round', () => {
  for (const r of E.makeRounds(1, seeded(5))) {
    const fair = add(r.dice.slice(0, r.shown)) + 3.5 * (r.dice.length - r.shown);
    for (let a = 0; a <= 60; a += 0.5) assert.equal(E.markFair(r, a).type === 'good', a === fair);
  }
});
