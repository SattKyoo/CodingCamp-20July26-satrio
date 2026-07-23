# Implementation Plan: Expense & Budget Visualizer

## Overview

Build a zero-dependency (Chart.js CDN only) single-page expense tracker as plain HTML/CSS/JS files. The implementation follows the unidirectional data-flow IIFE pattern defined in the design, progressing from project scaffolding through core logic, persistence, rendering, and finally wiring everything together. Property-based tests using fast-check validate the eight correctness properties; example-based unit tests cover edge cases and error paths.

## Tasks

- [x] 1. Scaffold project structure and static HTML shell
  - Create `index.html` with the full semantic HTML structure from the design: `<header>` with `#balance-display`, `<main>` with `#banner`, `#transaction-form` section, `#transaction-list` section, and `#spending-chart` canvas section
  - Add Chart.js CDN `<script>` tag and link to `css/styles.css` and `js/app.js`
  - Create empty `css/styles.css` and `js/app.js` placeholder files
  - Create `tests/unit/` directory and empty test files: `validate.test.js`, `transactions.test.js`, `storage.test.js`, `balance.test.js`, `chart.test.js`
  - Create `tests/run-tests.html` browser test runner stub
  - _Requirements: 6.4, 7.2_

- [x] 2. Implement CSS layout and visual design
  - [x] 2.1 Write mobile-first base styles in `css/styles.css`
    - Define CSS custom properties for the colour palette (`--color-food`, `--color-transport`, `--color-fun`, `--color-bg`, `--color-surface`, `--color-text`, `--color-error`)
    - Style `<body>` and `<main>` as flex column for single-column layout
    - Style form fields (`input`, `select`, `button`) full-width with visible focus rings
    - Style `#transaction-list` with `overflow-y: auto` and a max-height for independent scrolling
    - Style `.field-error` spans in `--color-error` with `aria-live` visibility
    - Style `#balance-display`, `#banner`, and `#loading-indicator`
    - Chart container: `max-width: 320px`, centered
    - _Requirements: 6.1, 6.5, 6.6_
  - [x] 2.2 Add responsive desktop breakpoint (`@media (min-width: 769px)`)
    - Switch `<main>` to a two-column CSS grid (left: form + list, right: chart)
    - Set max content width to `1200px`, centered
    - Increase chart container width for desktop
    - Verify no horizontal scroll at 320px–1920px viewport range
    - _Requirements: 6.1, 6.6_

- [x] 3. Implement `js/app.js` IIFE skeleton and constants
  - Wrap entire app in an IIFE: `(function() { ... })();`
  - Define `STORAGE_KEY = "expense_visualizer_v1"` constant
  - Define `MAX_TRANSACTIONS = 10000` constant
  - Define `CATEGORY_COLORS` object: `{ Food: '#FF6384', Transport: '#36A2EB', Fun: '#FFCE56' }`
  - Define `VALID_CATEGORIES` array: `['Food', 'Transport', 'Fun']`
  - Declare module-level `let transactions = []` and `let chartInstance = null`
  - Add clearly commented section headers: Constants, State, Persistence, Validation, Transactions, Rendering, Event Binding, Init
  - _Requirements: 6.4, 7.2_

- [x] 4. Implement persistence layer
  - [x] 4.1 Implement `loadFromStorage()` in the Persistence section of `app.js`
    - Wrap `localStorage.getItem(STORAGE_KEY)` in try/catch for `SecurityError`
    - Parse JSON; if result is not an array, treat as corrupt and return `[]`
    - If array length exceeds `MAX_TRANSACTIONS`, sort by `createdAt` desc, truncate to 10,000, and show an info banner
    - Return the validated array
    - _Requirements: 5.3, 5.4, 5.6_
  - [x] 4.2 Implement `writeStorage(txs)` in the Persistence section of `app.js`
    - Wrap `localStorage.setItem(STORAGE_KEY, JSON.stringify(txs))` in try/catch
    - On failure, throw a `StorageError` so callers can roll back
    - _Requirements: 5.1, 5.2, 5.5_

- [x] 5. Implement validation logic
  - [x] 5.1 Implement `validateForm(data)` in the Validation section of `app.js`
    - Accept a plain object `{ itemName, amount, category }`
    - Return `{ valid: false, errors: { itemName: '...' } }` if `itemName` is empty/whitespace-only
    - Return `{ valid: false, errors: { itemName: '...' } }` if `itemName.trim().length > 100`
    - Return `{ valid: false, errors: { amount: '...' } }` if `amount` is not a positive finite number
    - Return `{ valid: false, errors: { category: '...' } }` if `category` is not in `VALID_CATEGORIES`
    - Return `{ valid: true, errors: {} }` when all fields pass
    - Collect all errors (not just the first) before returning
    - _Requirements: 1.4, 1.5, 1.7, 1.9_\

- [x] 6. Implement transaction operations and utility functions
  - [x] 6.1 Implement `generateId()`, `createTransaction()`, and `deleteTransaction()` in the Transactions section of `app.js`
    - `generateId()`: use `crypto.randomUUID()` with `Date.now().toString(36)` fallback
    - `createTransaction(itemName, amount, category)`: build a `Transaction` object `{ id, itemName: itemName.trim(), amount: parseFloat(amount), category, createdAt: Date.now() }`, use rollback strategy (copy array, push, try `writeStorage`, catch → rollback + banner), then call `renderAll()`
    - `deleteTransaction(id)`: filter array, try `writeStorage`, catch → rollback + banner, then call `renderAll()`
    - _Requirements: 1.3, 2.5, 5.1, 5.2, 5.5_
  - [x] 6.2 Implement `computeBalance()` and `formatCurrency()` utility functions
    - `computeBalance(txs)`: return `txs.reduce((sum, t) => sum + t.amount, 0)`
    - `formatCurrency(amount)`: use `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })` to produce `"$1,234.56"` format
    - _Requirements: 3.1, 3.4_


- [x] 7. Checkpoint — Core logic verified
  - Ensure all tests pass for storage, validation, transaction operations, and balance computation. Ask the user if questions arise.

- [x] 8. Implement rendering functions
  - [x] 8.1 Implement `renderList(transactions)` in the Rendering section of `app.js`
    - Sort transactions by `createdAt` descending before rendering
    - For an empty array, show `#empty-placeholder` `<li>` and hide others
    - For each transaction, create a `<li>` element containing: `itemName`, `formatCurrency(amount)`, `category`, and a `<button class="delete-btn" data-id="...">Delete</button>`
    - Replace the current `<ul>` contents
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6_
  - [x] 8.4 Implement `renderBalance(transactions)` in the Rendering section of `app.js`
    - Compute balance with `computeBalance`, format with `formatCurrency`
    - Write result to `#balance-display` text content
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [x] 8.5 Implement `renderChart(transactions)` in the Rendering section of `app.js`
    - Implement `computeCategoryTotals(txs)`: sum amounts per category, excluding amounts ≤ 0
    - Filter to categories with total > 0 for chart labels/data
    - If `window.Chart` is undefined, show a warning banner and return early (graceful degradation)
    - If no qualifying transactions, destroy existing chart instance and show `#chart-placeholder`
    - Otherwise, build Chart.js config with `type: 'pie'`, using `CATEGORY_COLORS`, and create/update `chartInstance` on `#spending-chart`
    - _Requirements: 4.1, 4.2, 4.3, 4.4,
  - [x] 8.8 Implement `renderAll()` helper
    - Call `renderList(transactions)`, `renderBalance(transactions)`, `renderChart(transactions)` in sequence
    - _Requirements: 3.2, 3.3, 4.3_

- [x] 9. Implement event binding and app initialisation
  - [x] 9.1 Implement `bindEvents()` in the Event Binding section of `app.js`
    - Attach `submit` listener on `#transaction-form` that reads field values, calls `validateForm`, displays inline errors via `.field-error` spans if invalid (and returns focus to the first invalid field), or calls `createTransaction` and clears the form on success
    - Attach delegated `click` listener on `#transaction-list` that matches `.delete-btn[data-id]` and calls `deleteTransaction(id)`
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.9, 2.5_
  - [x] 9.2 Implement `init()` and wire `DOMContentLoaded` in the Init section of `app.js`
    - Show `#loading-indicator` on start
    - Call `loadFromStorage()`, assign result to `transactions`, show storage warning banner if needed
    - Call `bindEvents()`
    - Call `renderAll()`
    - Hide `#loading-indicator`; show loading indicator if startup exceeds 500ms (use `setTimeout` sentinel)
    - Detect `window.Chart === undefined` after a short delay and show graceful degradation banner
    - _Requirements: 5.3, 5.4, 6.2, 6.7, 7.5_

- [x] 10. Checkpoint — Full integration verified
  - Ensure all property tests and unit tests pass, the page loads without console errors, and adding/deleting transactions updates the list, balance, and chart. Ask the user if questions arise.

- [x] 11. Complete `tests/run-tests.html` browser test runner
  - Wire up fast-check and all test files via `<script>` tags in `run-tests.html` so tests can run directly in the browser without Node
  - Import fast-check from CDN (`https://cdn.jsdelivr.net/npm/fast-check`)
  - Display pass/fail results in a readable HTML table
  - _Requirements: 7.2_

- [x] 12. Final checkpoint — All tests pass
  - Ensure all tests pass (both Node and browser runner), verify no console errors across all interactive flows. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints (tasks 7, 10, 12) ensure incremental validation
- Property tests validate the 8 universal correctness properties from the design
- Unit tests cover specific edge cases and error paths
- The no-build-step constraint means tests run via `node --experimental-vm-modules` or directly in `run-tests.html`
- fast-check should be loaded from CDN in the browser runner; for Node, use `npm install fast-check` (or `npx`)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["3"] },
    { "id": 1, "tasks": ["4.1", "4.2", "5.1", "6.2"] },
    { "id": 2, "tasks": ["4.3", "4.4", "5.2", "5.3", "6.1", "6.5"] },
    { "id": 3, "tasks": ["6.3", "6.4", "6.6", "8.1", "8.4"] },
    { "id": 4, "tasks": ["2.1", "8.2", "8.3", "8.5"] },
    { "id": 5, "tasks": ["2.2", "8.6", "8.7", "8.8"] },
    { "id": 6, "tasks": ["9.1"] },
    { "id": 7, "tasks": ["9.2"] },
    { "id": 8, "tasks": ["11"] }
  ]
}
```
