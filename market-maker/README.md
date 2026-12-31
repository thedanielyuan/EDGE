# Market making practice

A browser game for practising quotes on the total of some dice. Open `index.html`; there is no build step.

| Level | What you do | What you practise |
| --- | --- | --- |
| 1 | Type the fair price | Quick mental maths |
| 2 | Set a buy and a sell price | Choosing a sensible gap |
| 3 | Requote as dice are shown one by one | Updating with new information |

- `engine.js`: dice, bots and marking. A quote is scored by its exact average profit against the four bots, as a share of the best possible quote's.
- `feedback.js`: turns marks into explanations.
- `sprites.js`: bot and dice drawings.
- `game.js`, `style.css`: the page.

Scores and mistake counts are kept in the browser's local storage. Run the tests with `node --test`.
