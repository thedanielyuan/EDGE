/* Inline SVG artwork: window.Sprites = { bot(id), die(value) }. */
(function () {
  'use strict';

  var INK = '#2a0714', YELLOW = '#ffd84d', PINK = '#ffb3c1', WHITE = '#ffffff', SKY = '#6cc7ff';
  // [base, shadow plane, light edge]
  var TONE = {
    yellow: [YELLOW, '#e8a526', '#fff0a8'],
    pink: [PINK, '#ea7f98', '#ffdfe5'],
    rose: ['#f0708f', '#c9466b', '#ffa3b7'],
    blush: ['#ffe3e0', '#f5b9bd', '#ffffff'],
    white: ['#f4effa', '#bfb3d1', '#ffffff'],
    sky: [SKY, '#3692d6', '#b8e6ff'],
    navy: ['#3a4a8f', '#26306a', '#6d80cc']
  };
  var LINE = 3.5;
  var uid = 0;

  function svg(size, body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size +
      '" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  // A lit solid: light edge top left, shadow plane bottom right, ink outline.
  // The clip id comes from a counter, so repeated sprites never share one.
  function solid(d, tone, depth, edge) {
    var t = TONE[tone], id = 'sprite-clip-' + (++uid), clip = ' clip-path="url(#' + id + ')"';
    var s = depth === undefined ? 7 : depth, e = edge === undefined ? 2.6 : edge;
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' +
      '<g' + clip + '><path d="' + d + '" fill="' + t[2] + '"/>' +
      '<g transform="translate(' + e + ' ' + e + ')"><g' + clip + '>' +
      '<path d="' + d + '" fill="' + t[1] + '"/>' +
      '<path d="' + d + '" fill="' + t[0] + '" transform="translate(' + (-s - e) + ' ' + (-s * 0.7 - e) + ')"/>' +
      '</g></g></g>' + line(d);
  }
  function fill(d, color) { return '<path d="' + d + '" fill="' + color + '"/>'; }
  function line(d, color, width) {
    return '<path d="' + d + '" fill="none" stroke="' + (color || INK) + '" stroke-width="' + (width || LINE) +
      '" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  function inked(d, color, width) { return fill(d, color) + line(d, INK, width); }
  function dot(x, y, r, color) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + color + '"/>'; }
  function circle(x, y, r) {
    return 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 1 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 1 ' + -2 * r + ' 0Z';
  }
  function box(x, y, w, h, r) {
    var c = 'a' + r + ' ' + r + ' 0 0 1 ';
    return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + c + r + ' ' + r + 'v' + (h - 2 * r) + c + -r + ' ' + r +
      'h' + -(w - 2 * r) + c + -r + ' ' + -r + 'v' + -(h - 2 * r) + c + r + ' ' + -r + 'Z';
  }
  function star(x, y, r) {
    var d = '';
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.55 : r;
      d += (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1);
    }
    return d + 'Z';
  }

  function lucky() {
    return solid('M10 140V112Q10 94 30 94H90Q110 94 110 112V140Z', 'rose') +
      // party shirt
      dot(24, 107, 4, YELLOW) + dot(36, 116, 3, WHITE) + dot(96, 107, 4, YELLOW) + dot(84, 116, 3, WHITE) +
      inked('M44 93L60 113L76 93Z', WHITE) +
      solid(box(17, 57, 14, 20, 5), 'sky', 3) + solid(box(89, 57, 14, 20, 5), 'sky', 3) +
      solid(box(25, 36, 70, 60, 18), 'yellow') +
      // open grin
      inked('M42 77H78Q76 92 60 92Q44 92 42 77Z', INK) + fill('M45 78.5H75L74 82.5H46Z', WHITE) +
      fill('M51 89Q60 82 69 89Q60 93.500 51 89Z', PINK) +
      // star glasses
      line('M55 60H65') +
      inked(star(42, 61, 16.5), WHITE) + inked(star(78, 61, 16.5), WHITE) +
      fill(star(42, 61, 11), '#f0708f') + fill(star(78, 61, 11), '#f0708f') +
      line('M37.500 62L41.500 56.500', WHITE, 2.6) + line('M73.500 62L77.500 56.500', WHITE, 2.6) +
      // bucket hat, tipped back
      solid('M37 14Q38 7 46 7H74Q82 7 83 14L87 34H33Z', 'sky') +
      fill('M34.500 27H85.500L87 34H33Z', INK) +
      solid('M32 33Q60 27 88 33L104 47Q60 37 16 47Z', 'sky', 4) +
      inked(box(66, 12, 14, 14, 3.5), WHITE, 2.6) + dot(70, 16, 1.7, INK) + dot(73, 19, 1.7, INK) + dot(76, 22, 1.7, INK);
  }

  function hunch() {
    return solid('M12 140V116Q16 96 40 92H80Q104 96 108 116V140Z', 'pink') +
      solid('M30 95Q60 82 90 95L82 106Q60 98 38 106Z', 'yellow', 3) +
      // face
      solid('M31 46H89V68Q89 94 60 94Q31 94 31 68Z', 'blush') +
      fill(circle(39, 75, 4.5), '#ff9fb0') + fill(circle(81, 75, 4.5), '#ff9fb0') +
      line('M38 64Q46 72 54 64') + line('M66 64Q74 72 82 64') +
      line('M39 68L36 71M46 69.500V73M81 68L84 71M74 69.500V73', INK, 2.4) +
      line('M54 80Q60 84.500 67 79') +
      // hoop earrings
      line(circle(27, 77, 6), INK, 7) + line(circle(27, 77, 6), YELLOW, 3) +
      line(circle(93, 77, 6), INK, 7) + line(circle(93, 77, 6), YELLOW, 3) +
      // feather, then turban wraps
      solid('M66 26Q66 4 88 2Q94 14 78 28Z', 'white', 4) + line('M72 25Q76 14 84 8', INK, 2.2) +
      solid('M22 50Q10 18 60 16Q110 18 98 50Q92 60 84 56Q60 42 36 56Q28 60 22 50Z', 'pink') +
      line('M58 18Q34 24 27 53M60 18Q86 24 93 53M41 23Q28 28 21 40M79 23Q92 28 99 40', INK, 2.6) +
      solid('M60 27L70 39L60 53L50 39Z', 'yellow', 4) + fill('M59 31L54 38.500L57 40Z', WHITE) +
      // crystal ball
      solid(circle(60, 108, 17), 'sky', 5) +
      line('M50 110Q55 101 61 107T71 106', WHITE, 3) + fill(star(65, 115, 4.5), WHITE) + dot(52, 101, 2.6, WHITE);
  }

  function abacus() {
    var s = solid('M10 140V95H110V140Z', 'white') +
      solid(box(47, 84, 26, 13, 1), 'sky', 3) +
      solid(box(13, 36, 12, 24, 1), 'yellow', 3) + solid(box(95, 36, 12, 24, 1), 'yellow', 3) +
      solid(box(22, 10, 76, 77, 4), 'white');
    // visor with stern eyes
    s += inked(box(30, 18, 60, 26, 2), INK, 2) +
      fill('M36 26L53 31V39H36Z', SKY) + fill('M84 26L67 31V39H84Z', SKY) +
      fill('M46 31V36H51V31Z', INK) + fill('M69 31V36H74V31Z', INK);
    // bead frame
    s += inked(box(30, 50, 60, 30, 2), '#5b1a3a', 3) + line('M32 58H88M32 72H88', WHITE, 2.4);
    [[38, 58, PINK], [47, 58, PINK], [73, 58, PINK], [82, 58, PINK],
      [38, 72, YELLOW], [64, 72, YELLOW], [73, 72, YELLOW], [82, 72, YELLOW]].forEach(function (b) {
      s += inked(box(b[0] - 3.5, b[1] - 5.5, 7, 11, 3), b[2], 2);
    });
    // chest keypad
    [[20, YELLOW], [36, SKY], [52, SKY], [68, SKY], [84, PINK]].forEach(function (k) {
      s += inked(box(k[0], 103, 12, 11, 2), k[1], 2.6);
    });
    return s + line('M87 107H93M87 110.500H93', INK, 1.8) + line('M23 108.500H29M26 105.500V111.500', INK, 1.8);
  }

  function shark() {
    return solid('M70 34Q74 10 100 3Q92 22 97 46Z', 'sky', 6) +
      solid('M8 140V114Q12 100 36 94H92Q112 100 114 114V140Z', 'navy') +
      // shirt, tie, lapels
      inked('M44 92H88L68 124Z', WHITE) +
      solid('M61 98H73L76 124H58Z', 'yellow', 3) + inked('M59 94H75L71 103H63Z', YELLOW, 3) +
      solid('M42 91L62 124H48L30 106Z', 'navy', 3) + solid('M90 91L74 124H88L103 106Z', 'navy', 3) +
      // head: long snout to the left
      solid('M8 50Q34 22 66 22Q102 24 102 62Q102 82 92 97Q68 104 45 97Q36 90 32 78Q14 68 8 50Z', 'sky') +
      // pale jaw
      fill('M14 56Q36 66 62 62Q84 60 86 50Q90 80 74 98Q58 100 46 95.500Q38 88 34 77Q20 69 14 56Z', '#f4effa') +
      fill('M86 50Q90 80 74 98Q66 99.500 60 99Q78 82 80 58Q85 55 86 50Z', '#bfb3d1') +
      // sly grin
      inked('M25 65Q52 76 82 56Q78 80 54 83Q38 83 25 65Z', INK, 3) +
      fill('M29 67.500L34 74L38 70L43 77L48 71L54 77.500L58 70L65 74L68 66.500L75 68L79 59.500Q53 74.500 29 67.500Z', WHITE) +
      line('M79 53Q84 52 86 57') +
      // eye: heavy lid, looking sideways
      inked(circle(58, 45, 9.5), WHITE, 3) + dot(53.5, 47, 4.5, INK) + dot(52, 45.5, 1.4, WHITE) +
      inked('M47.500 42Q54 32 66 37Q69 41 68.500 46Z', '#3692d6', 3) +
      line('M44 36L66 32', INK, 4) +
      line('M22 47L27 45') +
      line('M88 66Q91 73 87 81M94.500 65Q97 73 93 82', INK, 2.8);
  }

  var BOTS = { lucky: lucky, hunch: hunch, abacus: abacus, shark: shark };

  var PIPS = {
    1: [[1, 1]],
    2: [[0, 0], [2, 2]],
    3: [[0, 0], [1, 1], [2, 2]],
    4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]]
  };

  function die(value) {
    var pips = PIPS[value];
    var body = solid(box(4, 4, 56, 56, 14), pips ? 'white' : 'pink', 6, 2.4);
    if (!pips) {
      return svg(64, body + line('M21.500 24Q22 14.500 31 14.500Q40.500 14.500 40.500 23Q40.500 28.500 35 31Q31 33 31 37.500', INK, 7) +
        dot(31, 47.5, 4.2, INK));
    }
    pips.forEach(function (p) {
      body += dot(17 + p[0] * 13.5, 17 + p[1] * 13.5, value === 1 ? 8 : 5.4, INK);
    });
    return svg(64, body);
  }

  window.Sprites = {
    bot: function (id) {
      return Object.prototype.hasOwnProperty.call(BOTS, id) ? svg(120, BOTS[id]()) : '';
    },
    die: die
  };
})();
