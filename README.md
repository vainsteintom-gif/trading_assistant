# trading_assistant

This repository contains a user script for the TradingView Pre-Trade calculator that extends the base tool with a scenario-driven checklist.

## User script: `TV Pre-Trade Calc — Step 1 SAFE (+ realR_avg + Checklist)`

The script replicates the original calculator logic (manual Entry/TP/SL inputs, maker/taker fees, risk sizing, etc.) and additionally:

- Calculates the average real R (realR_avg) using the assumed win rate.
- Opens a modal checklist whenever all scenario inputs are filled out and valid.
- Stores checklist completion state per scenario in `localStorage`.

### Checklist data source

The checklist is read from the first available source:

1. `localStorage["checklists_and_protocols"]` – expected to be an array, string (newline separated), or object containing checklist items.
2. `window.__CHECKLISTS_AND_PROTOCOLS__` – same format as above.
3. Internal fallback list defined in the script (`CHECKLIST_FALLBACK`).

Populate `localStorage["checklists_and_protocols"]` before loading the script to use your own list. Example snippet for the browser console:

```js
localStorage.setItem(
  'checklists_and_protocols',
  JSON.stringify([
    'Подтвердить направление сделки',
    'Проверить ключевые уровни и контекст',
    'Убедиться в совпадении условий с чеклистом'
  ])
);
```

### Installation

1. Install a userscript manager (Tampermonkey, Violentmonkey, etc.).
2. Add the contents of `userscripts/tv-pretrade-step1-safe.js` as a new script.
3. Reload TradingView (`tradingview.com`) – the overlay will mount automatically on page load.
4. Fill in Entry/TP/SL and other inputs; once the setup is valid, the checklist modal opens automatically.

### Controls

- Drag the calculator via the header (`☰` icon).
- Toggle visibility with `Alt + P`.
- Close the checklist modal by clicking `×`, the backdrop, or pressing `Esc` (browser default).
- Reset checklist marks for the current scenario via the `Сбросить отметки` button.

## Development

The repository currently stores plain JavaScript. No build tooling is required.
