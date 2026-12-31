// Rules, bots and marking for the market making game. No page code in here,
// so it runs both in the browser (window.Engine) and in Node (tests).
(function (root) {
  const DIE_MEAN = 3.5;
  const EPS = 1e-9;

  const LEVELS = {
    // [number of dice, number shown]
    1: [[1, 0], [2, 0], [3, 1], [4, 1], [4, 2], [5, 2], [6, 3], [6, 2], [8, 4], [10, 5]],
    2: [[2, 1], [3, 2], [3, 1], [4, 2], [4, 1], [5, 2], [5, 1], [6, 2]],
    // two games of five dice, a new quote after each die
    3: [0, 1, 2, 3, 4, 0, 1, 2, 3, 4].map((shown) => [5, shown]),
  };

  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const roll = (rng) => 1 + Math.floor(rng() * 6);
  const rollMany = (n, rng) => Array.from({ length: n }, () => roll(rng));

  function makeRounds(level, rng = Math.random) {
    level = Number(level);
    let dice;
    return LEVELS[level].map(([n, shown]) => {
      if (level !== 3 || shown === 0) dice = rollMany(n, rng);
      return { dice: dice.slice(), shown };
    });
  }

  function view(round) {
    const seen = round.dice.slice(0, round.shown);
    const hidden = round.dice.length - round.shown;
    return { seen, hidden, seenSum: sum(seen), total: sum(round.dice), fair: sum(seen) + DIE_MEAN * hidden };
  }

  // Chance of each total for n dice: [[total, probability], ...]
  function totals(n) {
    let dist = new Map([[0, 1]]);
    for (let i = 0; i < n; i++) {
      const next = new Map();
      for (const [t, p] of dist) for (let d = 1; d <= 6; d++) next.set(t + d, (next.get(t + d) || 0) + p / 6);
      dist = next;
    }
    return [...dist];
  }

  const peekCount = (hidden) => Math.ceil(hidden / 2);

  // Average profit of a quote against all four bots, measured against fair price.
  // By symmetry a sell price g above fair behaves like a buy price g below it.
  function sideValue(g, hidden) {
    const k = peekCount(hidden);
    const pGuess = sum(totals(hidden).filter(([t]) => t - DIE_MEAN * hidden >= g - EPS).map(([, p]) => p));
    const shark = -sum(totals(k).map(([t, p]) => p * Math.max(0, t - DIE_MEAN * k - g)));
    const abacus = -Math.max(0, -g);
    const guessers = 2 * pGuess * g;
    return { guessers, shark, abacus, pGuess, value: guessers + shark + abacus };
  }

  const bestCache = {};
  function bestHalfGap(hidden) {
    if (!bestCache[hidden]) {
      let best = null;
      // Every bot's limit sits on a multiple of 0.5 from fair, so a 0.5 grid is enough.
      for (let g = 0; g <= 2.5 * hidden; g += 0.5) {
        const value = sideValue(g, hidden).value;
        if (!best || value > best.value + EPS) best = { g, value };
      }
      bestCache[hidden] = best;
    }
    return bestCache[hidden];
  }

  // What the bots do with a quote. A bot that buys leaves you one short.
  function botTrades(round, bid, ask, rng = Math.random) {
    const { hidden, seenSum, fair } = view(round);
    const hiddenDice = round.dice.slice(round.shown);
    for (let i = hiddenDice.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [hiddenDice[i], hiddenDice[j]] = [hiddenDice[j], hiddenDice[i]];
    }
    const k = peekCount(hidden);
    const guess = () => seenSum + sum(rollMany(hidden, rng));
    const bots = [
      { id: 'lucky', limit: guess(), keen: true },
      { id: 'hunch', limit: guess(), keen: true },
      { id: 'abacus', limit: fair },
      { id: 'shark', limit: seenSum + sum(hiddenDice.slice(0, k)) + DIE_MEAN * (hidden - k) },
    ];
    return bots.map(({ id, limit, keen }) => {
      const slack = keen ? EPS : -EPS; // guessers trade at their own price, the other two need a profit
      let side = null;
      if (ask <= limit + slack) side = 'buys';
      // with a badly placed quote both can hold only if bid >= ask, which is not allowed
      else if (bid >= limit - slack) side = 'sells';
      return { id, limit, side, price: side === 'buys' ? ask : side === 'sells' ? bid : null };
    });
  }

  function settle(trades, value) {
    return sum(trades.map((t) => (t.side === 'buys' ? t.price - value : t.side === 'sells' ? value - t.price : 0)));
  }

  function position(trades) {
    return sum(trades.map((t) => (t.side === 'buys' ? -1 : t.side === 'sells' ? 1 : 0)));
  }

  // Marks a quote. `pos` is the position held before quoting (level 3).
  function markQuote(round, bid, ask, pos = 0) {
    const { hidden, fair } = view(round);
    const up = sideValue(ask - fair, hidden);
    const down = sideValue(fair - bid, hidden);
    const best = bestHalfGap(hidden);
    const value = up.value + down.value;
    const bestValue = 2 * best.value;
    const score = Math.round(100 * Math.min(1, Math.max(0, value / bestValue)));
    const lean = (bid + ask) / 2 - fair;
    const gap = ask - bid;
    const bestGap = 2 * best.g;
    // Leaning up to 1 point against your position is a real technique, not an error.
    const shaded = pos !== 0 && Math.abs(lean) > EPS && Math.sign(lean) === -Math.sign(pos) && Math.abs(lean) <= 1 + EPS;
    let type;
    if (bid > fair + EPS) type = 'buyHigh';
    else if (ask < fair - EPS) type = 'sellLow';
    else if (score >= (shaded ? 60 : 70)) type = 'good';
    else {
      const askOff = ask - fair - best.g;
      const bidOff = fair - bid - best.g;
      if (askOff * bidOff < -EPS) type = 'offCentre'; // one side too close, the other too far
      else type = askOff + bidOff < 0 ? 'tight' : 'wide';
    }
    return {
      type, score, fair, lean, gap, bestGap, shaded, value, bestValue,
      bestBid: fair - best.g, bestAsk: fair + best.g,
      guessers: up.guessers + down.guessers, shark: up.shark + down.shark, abacus: up.abacus + down.abacus,
      pGuess: Math.min(1, up.pGuess + down.pGuess),
    };
  }

  // Marks a level 1 answer and says which slip gives that number.
  function markFair(round, answer) {
    const { hidden: h, seenSum: s, fair } = view(round);
    const n = round.dice.length;
    const is = (x) => Math.abs(answer - x) < EPS;
    if (is(fair)) return { type: 'good', fair };
    let type = 'sum';
    if (h % 2 && Math.abs(answer - fair) <= 0.5 + EPS) type = 'rounding';
    else if (is(s + 3 * h) || is(s + 4 * h)) type = 'average';
    else if (s && is(s)) type = 'noHidden';
    else if (s && (is(DIE_MEAN * h) || is(DIE_MEAN * n))) type = 'noShown';
    else if (s && is(s + DIE_MEAN * n)) type = 'twice';
    else if (is(fair + DIE_MEAN) || is(fair - DIE_MEAN)) type = 'count';
    return { type, fair };
  }

  const api = { LEVELS, DIE_MEAN, makeRounds, view, totals, peekCount, sideValue, bestHalfGap, botTrades, settle, position, markQuote, markFair };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
