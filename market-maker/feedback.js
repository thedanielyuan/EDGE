// Turns the marks from engine.js into plain-text feedback. No page code in here,
// so it runs both in the browser (window.Feedback) and in Node (tests).
(function (root) {
  const DIE_MEAN = 3.5;
  const EPS = 1e-9;
  const SLOW_SECONDS = 10;

  const round2 = (x) => Math.round(x * 100) / 100 || 0; // "|| 0" also turns -0 into 0
  const isZero = (x) => round2(x) === 0;

  function fmt(x) {
    return String(round2(x)).replace('-', '\u2212');
  }

  function signed(x) {
    return (round2(x) > 0 ? '+' : '') + fmt(x);
  }

  const plural = (n, one, many) => (n === 1 ? one : many);
  const hiddenDice = (n) => `${n} hidden ${plural(n, 'die', 'dice')}`;

  function look(round) {
    const seen = round.dice.slice(0, round.shown);
    const hidden = round.dice.length - round.shown;
    const seenSum = seen.reduce((a, b) => a + b, 0);
    return { seen, hidden, seenSum, fair: seenSum + DIE_MEAN * hidden };
  }

  const MISTAKES = {
    average: { name: 'Wrong die average', tip: 'Count every hidden die as 3.5, the average of 1 to 6, and do not round it to 3 or 4.' },
    noHidden: { name: 'Forgot hidden dice', tip: 'After adding the shown dice, always add 3.5 for each die you cannot see.' },
    noShown: { name: 'Shown dice not used', tip: 'Start with the numbers you can see, then use 3.5 only for the hidden dice.' },
    count: { name: 'Miscounted hidden dice', tip: 'Take the shown dice away from the total number of dice before you multiply by 3.5.' },
    twice: { name: 'Shown dice counted twice', tip: 'Once a die is shown, use its number only, and keep 3.5 for the dice still hidden.' },
    rounding: { name: 'Rounded the half', tip: 'Keep the half: with an odd number of hidden dice the fair price always ends in .5.' },
    sum: { name: 'Adding slip', tip: 'Work in two steps, shown dice first and hidden dice second, and keep any half at the end.' },
    buyHigh: { name: 'Buy price above fair', tip: 'Work out the fair price first, then check that your buy price is below it.' },
    sellLow: { name: 'Sell price below fair', tip: 'Work out the fair price first, then check that your sell price is above it.' },
    offCentre: { name: 'Prices not centred', tip: 'Pick one distance, then take it off the fair price to buy and add it to the fair price to sell.' },
    tight: { name: 'Gap too small', tip: 'Leave a bigger gap when more dice are hidden, so the guessers pay you enough to cover the shark.' },
    wide: { name: 'Gap too wide', tip: 'Bring both prices closer to the fair price so that the guessers trade with you more often.' },
    slow: { name: 'Right but slow', tip: 'Count hidden dice in pairs worth 7 each, and add 3.5 if one is left over.' },
    stale: { name: 'Slow to follow', tip: 'After each new die, work out the new fair price and move both prices by the same amount as it moved.' },
  };

  // How to get the fair price, step by step.
  function working(round) {
    const { seen, hidden, seenSum, fair } = look(round);
    const shownPart = seen.length > 1 ? `${seen.join(' + ')} = ${seenSum} shown` : `${seenSum} shown`;
    const hiddenPart = hidden === 1 ? '3.5 for the 1 hidden die' : `${hidden} hidden × 3.5 = ${fmt(DIE_MEAN * hidden)}`;
    let steps;
    if (!hidden) steps = `${shownPart}, with nothing hidden`;
    else if (!seen.length) steps = `Nothing is shown yet, so count ${hiddenPart}`;
    else steps = `${shownPart}, plus ${hiddenPart}`;
    return `${steps}. Fair price ${fmt(fair)}.`;
  }

  function quickWay(hidden) {
    if (hidden < 2) return 'One hidden die is always worth 3.5, so just add it on.';
    if (hidden === 2) return 'A quicker way: two hidden dice are always worth 7.';
    const pairs = Math.floor(hidden / 2);
    const start = `A quicker way: count hidden dice in pairs worth 7, so ${hidden} hidden dice are `;
    return start + (hidden % 2 ? `${pairs === 1 ? '7' : `${pairs} × 7`} + 3.5 = ` : `${pairs} × 7 = `) + `${fmt(DIE_MEAN * hidden)}.`;
  }

  // What the slip looks like. Always a guess, because other slips can give the same number.
  function slip(round, answer, type) {
    const { seen, hidden, seenSum, fair } = look(round);
    const n = round.dice.length;
    const is = (x) => Math.abs(answer - x) < EPS;
    const off = answer - fair;
    const a = fmt(answer);
    if (type === 'average') {
      const used = is(seenSum + 3 * hidden) ? 3 : 4;
      if (hidden === 1) return `${a} looks like you counted the hidden die as ${used}, or rounded the total, but it is worth 3.5.`;
      return `${a} looks like you counted each hidden die as ${used}, but the average is 3.5.`;
    }
    if (type === 'noHidden') {
      return `${a} looks like the shown ${plural(seen.length, 'die', 'dice')} only, without the ${hiddenDice(hidden)}.`;
    }
    if (type === 'noShown') {
      if (is(DIE_MEAN * hidden)) return `${a} looks like the hidden ${plural(hidden, 'die', 'dice')} only, without the ${seenSum} already shown.`;
      return `${a} looks like you counted all ${n} dice as 3.5, but you can already see ${plural(seen.length, 'one', String(seen.length))} of them.`;
    }
    if (type === 'twice') return `${a} looks like you added 3.5 for all ${n} dice, but the shown ones already count as their own numbers.`;
    if (type === 'count') {
      return `${a} is 3.5 too ${off > 0 ? 'high' : 'low'}, which looks like counting one hidden die too ${off > 0 ? 'many' : 'few'}.`;
    }
    const by = `${a} is ${fmt(Math.abs(off))} too ${off > 0 ? 'high' : 'low'}`;
    if (Math.abs(Math.abs(off) - 0.5) < EPS && hidden % 2) return `${by}, which looks like rounding, but a fair price can end in a half.`;
    if (Math.abs(off) <= 3) return `${by}, which looks like a small adding slip.`;
    return `${by} and does not match a common slip, so go through it one step at a time.`;
  }

  function fairFeedback(round, answer, mark, seconds) {
    if (mark.type !== 'good') return { title: MISTAKES[mark.type].name, text: `${slip(round, answer, mark.type)} ${working(round)}` };
    if (!(seconds > SLOW_SECONDS)) return { title: 'Correct', text: working(round) };
    const tenths = Math.round(seconds * 10) / 10;
    const took = tenths > SLOW_SECONDS ? `${fmt(tenths)} seconds` : `just over ${SLOW_SECONDS} seconds`;
    return { title: 'Right, but slow', text: `You took ${took}. ${quickWay(look(round).hidden)} Fair price ${fmt(mark.fair)}.` };
  }

  // True when a new die moved fair but the middle of the prices did not follow.
  function isStale(prev, fair, mid) {
    if (!prev) return false;
    const moved = fair - prev.fair;
    if (Math.abs(moved) < 1 - EPS) return false;
    const followed = (mid - prev.mid) * Math.sign(moved);
    return followed < Math.abs(moved) / 2 - EPS && Math.abs(mid - fair) >= 0.75 - EPS;
  }

  const upDown = (x) => (x > 0 ? 'up' : 'down');

  function staleSentence(prev, fair, mid) {
    const moved = fair - prev.fair;
    const mine = mid - prev.mid;
    let reply = `moved ${upDown(mine)} by ${Math.sign(mine) === Math.sign(moved) ? 'only ' : ''}${fmt(Math.abs(mine))}`;
    if (isZero(mine)) reply = 'did not move';
    return `The new die moved the fair price ${upDown(moved)} by ${fmt(Math.abs(moved))} to ${fmt(fair)}, but the middle of your prices ${reply}.`;
  }

  // Who paid you and who took it, for prices on the correct sides of fair.
  function whoPaid(mark) {
    const about = (x) => (isZero(x) ? 'almost nothing' : `about ${fmt(x)}`);
    const sharkIdle = mark.shark > -EPS;
    if (mark.pGuess < EPS && sharkIdle) return 'At these prices no bot will trade, so you make nothing.';
    if (sharkIdle) return `The shark leaves you alone, and the guessers pay you ${about(mark.guessers)} a round on average.`;
    if (mark.guessers < EPS) return `On average the shark takes ${about(-mark.shark)} a round and the guessers pay you nothing.`;
    let left = `leaves you about ${fmt(mark.value)}`;
    if (isZero(mark.value)) left = 'leaves you with almost nothing';
    else if (mark.value < 0) left = `is a loss of about ${fmt(-mark.value)}`;
    return `On average the guessers pay you ${about(mark.guessers)} a round and the shark takes ${about(-mark.shark)}, which ${left}.`;
  }

  // The same when one price is on the wrong side of fair, where every bot can gain.
  function whoGained(mark) {
    const g = mark.guessers;
    let guessers = `the guessers ${g > 0 ? 'pay you' : 'take'} about ${fmt(Math.abs(g))}`;
    if (isZero(g)) guessers = 'the guessers pay you nothing';
    const end = mark.value < 0 ? `lose about ${fmt(-mark.value)}` : `make about ${fmt(mark.value)}`;
    return `On average the shark takes about ${fmt(-mark.shark)} a round, ${guessers}, and in total you ${end}.`;
  }

  function quoteFeedback(round, bid, ask, mark, prev) {
    const { fair, lean, gap, bestGap, shaded, type } = mark;
    const { hidden } = look(round);
    const mid = (bid + ask) / 2;
    const low = lean < 0;
    // Leaning is only allowed against the position, so its direction says which way the player is lopsided.
    const leanFine = `Leaning ${low ? 'lower' : 'higher'} makes sense when you have ${low ? 'bought more than you have sold' : 'sold more than you have bought'}`;
    // Prices that overshot last time and are now on their way back have not failed to follow, and a lean is a choice.
    const lagging = !shaded && isStale(prev, fair, mid) && Math.sign(fair - mid) === Math.sign(fair - prev.fair);
    const best = `buying at ${fmt(mark.bestBid)} and selling at ${fmt(mark.bestAsk)} would make about ${fmt(mark.bestValue)} a round`;
    const better = shaded ? `Before any lean, ${best}.` : `${best[0].toUpperCase()}${best.slice(1)}.`;
    const answer = (title, ...sentences) => ({ title, text: sentences.filter(Boolean).join(' ') });

    if (type === 'buyHigh' || type === 'sellLow') {
      const high = type === 'buyHigh';
      const off = fmt(high ? bid - fair : fair - ask);
      const price = `our ${high ? 'buy' : 'sell'} price of ${fmt(high ? bid : ask)} is ${lagging ? 'now ' : ''}${off} ${high ? 'above' : 'below'} the fair price`;
      const gains = `a bot that knows the fair price gains ${off} by ${high ? 'selling to' : 'buying from'} you`;
      const title = high ? 'Buy price too high' : 'Sell price too low';
      if (lagging) return answer('Prices did not follow', staleSentence(prev, fair, mid), `Y${price}, which hands the shark about ${fmt(-mark.shark)} a round and leaves you losing about ${fmt(-mark.value)} in total.`, better);
      if (shaded) return answer(title, `${leanFine}, but y${price} of ${fmt(fair)}, so ${gains}.`, whoGained(mark), better);
      return answer(title, `Y${price} of ${fmt(fair)}, so ${gains}.`, whoGained(mark), better);
    }

    if (type === 'offCentre') {
      if (lagging) return answer('Prices did not follow', staleSentence(prev, fair, mid), whoPaid(mark), better);
      const title = low ? 'Prices too low' : 'Prices too high';
      const side = low ? 'below' : 'above';
      if (Math.abs(gap - bestGap) < EPS) {
        return answer(title, `Your gap of ${fmt(gap)} is right, but the middle of your prices is ${fmt(Math.abs(lean))} ${side} the fair price of ${fmt(fair)}.`, whoPaid(mark), better);
      }
      const [near, far] = low ? ['sell', 'buy'] : ['buy', 'sell'];
      const nearGap = gap / 2 - Math.abs(lean);
      const farGap = gap / 2 + Math.abs(lean);
      const faults = [];
      if (nearGap < bestGap / 2 - EPS) faults.push(`your ${near} price is too close to it`);
      if (farGap > bestGap / 2 + EPS) faults.push(`your ${far} price is too far from it`);
      return answer(title, `The middle of your prices is ${fmt(mid)} but the fair price is ${fmt(fair)}, so ${faults.join(' and ')}.`, whoPaid(mark), better);
    }

    if (type === 'tight' || type === 'wide') {
      // With one hidden die a leaned quote can have the best gap and still score badly.
      if (Math.abs(gap - bestGap) < EPS) {
        return answer('Leaned too far', `${leanFine}, but with only ${hiddenDice(hidden)} even a lean of ${fmt(Math.abs(lean))} costs you a lot at this gap.`, whoPaid(mark), better);
      }
      const tight = type === 'tight';
      const size = `our gap of ${fmt(gap)} is ${tight ? 'smaller' : 'wider'} than the best gap here, ${fmt(bestGap)}`;
      const effect = tight ? 'so you have less to cover what the shark takes' : 'so the guessers trade with you less often';
      const offMiddle = !shaded && !isZero(lean) ? `, and its middle is ${fmt(Math.abs(lean))} ${low ? 'below' : 'above'} the fair price` : `, ${effect}`;
      return answer(tight ? 'Gap too small' : 'Gap too wide', shaded ? `${leanFine}, but y${size}, ${effect}.` : `Y${size}${offMiddle}.`, whoPaid(mark), better);
    }

    const matchesBest = isZero(mark.bestValue - mark.value);
    const ending = matchesBest ? 'No other prices would do better on average here.' : better;
    if (lagging) return answer('Good, but slow to follow', staleSentence(prev, fair, mid), whoPaid(mark), ending);
    if (shaded) return answer('Good, with a sensible lean', `${leanFine}, and your lean of ${fmt(Math.abs(lean))} is a sensible size.`, whoPaid(mark), ending);
    const place = isZero(lean)
      ? `Your prices sit evenly around the fair price of ${fmt(fair)}, with a gap of ${fmt(gap)}.`
      : `Your gap is ${fmt(gap)}, and its middle is only ${fmt(Math.abs(lean))} ${low ? 'below' : 'above'} the fair price of ${fmt(fair)}.`;
    return answer(mark.score >= 95 ? 'Very good prices' : 'Good prices', place, whoPaid(mark), ending);
  }

  // Separates how good the prices were from how the dice fell.
  function luckNote(expected, actual) {
    if (isZero(expected) || isZero(actual) || expected > 0 === actual > 0) return '';
    if (actual < 0) return `You lost ${fmt(-actual)}, but that was bad luck, because on average your prices would make about ${fmt(expected)}.`;
    return `You made ${fmt(actual)}, but that was good luck, because on average your prices would lose about ${fmt(-expected)}.`;
  }

  const api = { fmt, signed, working, MISTAKES, fairFeedback, quoteFeedback, isStale, luckNote };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Feedback = api;
})(typeof window !== 'undefined' ? window : globalThis);
