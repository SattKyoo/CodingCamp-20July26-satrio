# Design Document: Expense & Budget Visualizer

## Overview

The Expense & Budget Visualizer is a zero-dependency (except Chart.js CDN) single-page web application. Users record expense transactions—each with a name, amount, and category—and instantly see their running balance and a pie chart of spending by category. All data lives in the browser's Local Storage, so no server or account is needed.

The app ships as plain HTML/CSS/JS files that can be opened directly in a browser or packaged as a Manifest V3 browser extension. No build step, no bundler, no framework.

**Technology constraints (hard requirements):**
- Vanilla HTML5, CSS3, JavaScript (ES2020+)
- Single stylesheet: `css/styles.css`
- Single script: `js/app.js`
- Only external resource: Chart.js via CDN (`<script>` tag in HTML)
- Persistence: `window.localStorage`
- Targets: Chrome, Firefox, Edge, Safari (latest stable)

---

## Architecture

The application follows a **unidirectional data-flow** pattern without a framework:

```
User Action
    │
    ▼
Input / Event Handler   (js/app.js — Event layer)
    │  validates input
    ▼
State Mutation          (js/app.js — State layer)
    │  updates in-memory array
    ▼
Storage Sync            (js/app.js — Persistence layer)
    │  writes JSON to localStorage BEFORE confirming
    ▼
Render                  (js/app.js — Render layer)
    │  updates DOM: list, balance, chart
    ▼
Visual Feedback         (css/styles.css — Presentation layer)
```

All state lives in a single module-level variable (`transactions`). Every mutation path—add, delete, init—follows the same sequence: validate → mutate state → persist → render → feedback.

```mermaid
flowchart TD
    A([Page Load]) --> B[loadFromStorage]
    B --> C{Parse OK?}
    C -- Yes --> D[Hydrate transactions array]
    C -- No --> E[Show storage-error banner\nStart with empty array]
    D --> F[renderAll]
    E --> F

    F --> G([Idle — waiting for input])

    G -->|Submit form| H[validateForm]
    H -->|Invalid| I[Show inline errors\nReturn focus]
    H -->|Valid| J[createTransaction]
    J --> K[writeStorage]
    K -->|Fail| L[Show error\nRollback state]
    K -->|OK| M[renderAll\nClear form\nFocus Item_Name]

    G -->|Click delete| N[deleteTransaction]
    N --> O[writeStorage]
    O -->|Fail| P[Show error\nRollback state]
    O -->|OK| Q[renderAll]
```

### Module Boundaries (within `js/app.js`)

Because the project uses no modules system, `app.js` is structured as an IIFE with clearly named internal functions grouped by concern. The file is organised into clearly commented sections:

| Section | Responsibilities |
|---|---|
| **Constants** | Category colours, storage key, limits |
| **State** | `transactions` array (single source of truth) |
| **Persistence** | `loadFromStorage()`, `writeStorage()` |
| **Validation** | `validateForm(formData)` → `{valid, errors}` |
| **Transactions** | `createTransaction()`, `deleteTransaction(id)` |
| **Rendering** | `renderList()`, `renderBalance()`, `renderChart()`, `renderAll()` |
| **Event Binding** | `bindEvents()` wires DOM listeners |
| **Init** | `init()` called on `DOMContentLoaded` |

---

## Components and Interfaces

### HTML Structure (`index.html`)

```
<body>
  <header>
    <h1>Expense & Budget Visualizer</h1>
    <div id="balance-display">$0.00</div>           <!-- Balance_Display -->
  </header>

  <main>
    <!-- Loading indicator -->
    <div id="loading-indicator" hidden>Loading…</div>

    <!-- Global warning/error banners -->
    <div id="banner" role="alert" aria-live="polite" hidden></div>

    <!-- Input_Form -->
    <section aria-labelledby="form-heading">
      <h2 id="form-heading">Add Transaction</h2>
      <form id="transaction-form" novalidate>
        <div class="field-group">
          <label for="item-name">Item Name</label>
          <input id="item-name" type="text" name="itemName" maxlength="100"
                 autocomplete="off" required />
          <span class="field-error" id="item-name-error" aria-live="polite"></span>
        </div>
        <div class="field-group">
          <label for="amount">Amount</label>
          <input id="amount" type="number" name="amount" min="0.01" step="0.01" required />
          <span class="field-error" id="amount-error" aria-live="polite"></span>
        </div>
        <div class="field-group">
          <label for="category">Category</label>
          <select id="category" name="category" required>
            <option value="" disabled selected>Select category</option>
            <option value="Food">Food</option>
            <option value="Transport">Transport</option>
            <option value="Fun">Fun</option>
          </select>
          <span class="field-error" id="category-error" aria-live="polite"></span>
        </div>
        <button type="submit">Add Transaction</button>
      </form>
    </section>

    <!-- Transaction_List -->
    <section aria-labelledby="list-heading">
      <h2 id="list-heading">Transaction History</h2>
      <ul id="transaction-list" role="list">
        <li id="empty-placeholder">No transactions yet.</li>
      </ul>
    </section>

    <!-- Chart -->
    <section aria-labelledby="chart-heading">
      <h2 id="chart-heading">Spending by Category</h2>
      <div id="chart-container">
        <canvas id="spending-chart" aria-label="Pie chart of spending by category"
                role="img"></canvas>
        <p id="chart-placeholder" hidden>No data yet.</p>
      </div>
    </section>
  </main>
</body>
```

### CSS Layout (`css/styles.css`)

```
Mobile-first base (≤768px):
  - Single column flex column on <body> / <main>
  - Full-width form fields and list
  - Chart container: max-width 320px, centered

Desktop (>768px — via @media min-width: 769px):
  - Two-column grid on <main>:
    Left column: form + transaction list
    Right column: chart
  - Max content width: 1200px, centered

Colour palette:
  --color-food:      #FF6384
  --color-transport: #36A2EB
  --color-fun:       #FFCE56
  --color-bg:        #f9fafb
  --color-surface:   #ffffff
  --color-text:      #111827   (contrast ≥ 4.5:1 on bg)
  --color-error:     #dc2626
```

### JavaScript Public-ish Interface (internal functions in `app.js`)

```js
// Persistence
loadFromStorage(): Transaction[]     // reads + parses localStorage; returns array
writeStorage(transactions): void     // serialises + writes; throws StorageError on fail

// Validation
validateForm(data: FormData): ValidationResult
// ValidationResult: { valid: boolean, errors: { itemName?, amount?, category? } }

// Core operations
createTransaction(itemName, amount, category): Transaction
// Transaction: { id: string, itemName: string, amount: number, category: string, createdAt: number }
deleteTransaction(id: string): void

// Rendering
renderList(transactions: Transaction[]): void
renderBalance(transactions: Transaction[]): void
renderChart(transactions: Transaction[]): void
renderAll(): void   // calls all three above

// Utilities
computeBalance(transactions: Transaction[]): number
computeCategoryTotals(transactions: Transaction[]): { Food: number, Transport: number, Fun: number }
formatCurrency(amount: number): string   // → "$1,234.56"
generateId(): string                     // crypto.randomUUID() with Date.now() fallback
```

---

## Data Models

### Transaction Object

```js
{
  id:         string,   // UUID v4 (crypto.randomUUID) or Date.now().toString(36) fallback
  itemName:   string,   // 1–100 characters, trimmed
  amount:     number,   // positive finite float, stored as-is (display rounds to 2dp)
  category:   "Food" | "Transport" | "Fun",
  createdAt:  number    // Unix timestamp ms (Date.now()) — used for reverse-chrono ordering
}
```

### Storage Format

Key: `"expense_visualizer_v1"` (versioned to allow future migrations)

Value: JSON-serialised array of Transaction objects

```json
[
  {
    "id": "a1b2c3d4",
    "itemName": "Lunch",
    "amount": 12.50,
    "category": "Food",
    "createdAt": 1721000000000
  }
]
```

**Constraints enforced at load time:**
- The parsed value must be an array; otherwise treated as corrupt (empty collection + warning).
- Array is truncated to the 10,000 most-recent entries (sorted by `createdAt` desc) when length exceeds 10,000.
- Items with non-positive amounts are silently excluded from chart calculations (but remain in the list).

### Category Colour Map (constants)

```js
const CATEGORY_COLORS = {
  Food:      '#FF6384',
  Transport: '#36A2EB',
  Fun:       '#FFCE56',
};
```

These constants are defined once and referenced by both the chart configuration and the CSS custom properties to guarantee consistency across page loads.

### ValidationResult

```js
{
  valid: boolean,
  errors: {
    itemName?: string,   // human-readable error message if invalid
    amount?:   string,
    category?: string,
  }
}
```

### Chart Data (passed to Chart.js)

```js
{
  labels: string[],         // only categories with amount > 0
  datasets: [{
    data:            number[],   // sum of amounts per label
    backgroundColor: string[],   // from CATEGORY_COLORS, same order as labels
    borderWidth:     1,
  }]
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Valid transaction addition grows the list

*For any* valid transaction input (non-empty item name of ≤100 characters, positive finite amount, valid category), calling `createTransaction` and then `renderList` should result in the transaction list containing exactly one more item than before, and the new item should be findable by its id.

**Validates: Requirements 1.3**

---

### Property 2: Validator rejects all invalid inputs

*For any* form submission where at least one of the following holds — item name is empty/whitespace-only, item name exceeds 100 characters, amount is non-positive or non-numeric, category is not one of the three valid values — `validateForm` should return `{ valid: false }` with at least one error message, and no transaction should be created.

**Validates: Requirements 1.4, 1.5, 1.7, 1.9**

---

### Property 3: Balance equals sum of all transaction amounts

*For any* list of transactions (including an empty list), `computeBalance` should return a value equal to the arithmetic sum of all transaction `amount` fields, and `formatCurrency` applied to that sum should produce a string beginning with `"$"` and containing exactly two digits after the decimal separator.

**Validates: Requirements 3.1, 3.4**

---

### Property 4: Transaction list renders in reverse chronological order

*For any* non-empty list of transactions with distinct `createdAt` timestamps, the order of items rendered in the DOM (or returned by `renderList`) should be the reverse of the `createdAt` ascending order — i.e., the transaction with the largest `createdAt` appears first.

**Validates: Requirements 2.1**

---

### Property 5: Deletion removes transaction from state and storage

*For any* transaction present in the current `transactions` array, calling `deleteTransaction(id)` followed by `writeStorage` should result in the array no longer containing an item with that id, and the JSON in `localStorage` should likewise contain no object with that id.

**Validates: Requirements 2.5, 5.2**

---

### Property 6: Chart data aggregates amounts correctly by category

*For any* list of transactions (with amounts that may vary across categories), `computeCategoryTotals` should return an object where each category's value equals the exact sum of `amount` fields for transactions belonging to that category with a positive amount, and zero for categories with no qualifying transactions. Chart labels should include exactly the categories whose total is greater than zero.

**Validates: Requirements 4.1, 4.5, 4.6**

---

### Property 7: Storage round-trip preserves transaction data

*For any* array of transaction objects, serialising it with `writeStorage` and then reading it back with `loadFromStorage` should return an array deeply equal to the original (same ids, itemNames, amounts, categories, and createdAt values), assuming no intervening writes.

**Validates: Requirements 5.1, 5.3**

---

### Property 8: Transaction rendering includes all required fields

*For any* transaction object, the HTML fragment generated for that transaction should contain a substring matching the `itemName`, a substring matching the `amount` formatted to two decimal places, a substring matching the `category`, and a delete button element.

**Validates: Requirements 2.2, 2.4**

---

## Error Handling

### Storage Errors

| Scenario | Detection | Response |
|---|---|---|
| `localStorage` unavailable (private mode, quota exceeded) | Wrap access in try/catch; catch `SecurityError` or `QuotaExceededError` | Non-blocking warning banner; app continues with in-memory state only |
| JSON parse error on init | `JSON.parse` throws | Non-blocking warning banner; start with empty array |
| Write failure during add/delete | try/catch around `setItem` | Roll back in-memory state mutation; show error banner; leave UI unchanged |
| > 10,000 transactions loaded | Check array length after parse | Truncate to 10,000 newest; show non-blocking info banner |

### Validation Errors

All validation runs synchronously before any state mutation. Errors are displayed as inline `<span class="field-error">` messages adjacent to their respective fields, using `aria-live="polite"` so screen readers announce them. The form submit button does not disable during validation — errors are shown and focus returns to the first invalid field.

### Chart.js Load Failure

If the Chart.js CDN `<script>` fails to load (detected via `window.Chart === undefined` inside `init()`), the chart section is replaced with a non-blocking warning and the rest of the app continues functioning normally.

### Rollback Strategy

State mutations follow a copy-then-commit pattern:

```js
// Example: add transaction with rollback
const previous = [...transactions];
transactions.push(newTx);
try {
  writeStorage(transactions);
} catch (e) {
  transactions = previous;   // rollback
  showBanner('error', 'Could not save transaction. Please try again.');
  return;
}
renderAll();
```

---

## Testing Strategy

### Approach

PBT IS applicable to this feature. The core logic — validation, balance computation, category aggregation, storage serialisation, and list rendering — consists of pure or near-pure functions whose correctness can be stated as universal properties. The testing strategy uses a dual approach:

- **Property-based tests** for all logic that varies meaningfully with input.
- **Example-based unit tests** for specific scenarios, edge cases, and error conditions.
- **Manual / cross-browser smoke tests** for layout, performance, accessibility, and extension loading.

### Property-Based Testing Library

Use **[fast-check](https://github.com/dubzzz/fast-check)** (JavaScript). It runs in Node.js without a build step via `npx` and supports arbitraries for strings, numbers, arrays, and custom generators.

Each property test is configured with a minimum of **100 iterations** (`numRuns: 100`).

Tag format for each test:
```
// Feature: expense-budget-visualizer, Property N: <property_text>
```

### Property Tests (from Correctness Properties above)

| Property | Test Description | Generator |
|---|---|---|
| P1 — Valid addition grows list | `fc.record({ itemName: fc.string({minLength:1,maxLength:100}).filter(s=>s.trim()!==''), amount: fc.float({min:0.01,max:1e6}), category: fc.constantFrom('Food','Transport','Fun') })` → assert list length increases by 1 | fast-check record arbitrary |
| P2 — Validator rejects invalid inputs | `fc.oneof(emptyNameArb, longNameArb, badAmountArb, badCategoryArb)` → assert `validateForm` returns `valid: false` with ≥1 error | Union arbitrary |
| P3 — Balance equals sum | `fc.array(transactionArb)` → assert `computeBalance(txs) === txs.reduce((s,t)=>s+t.amount,0)` and `formatCurrency` starts with `"$"` and has 2 dp | Array of transaction arbitrary |
| P4 — Reverse chrono order | `fc.array(transactionArb, {minLength:2})` with distinct createdAt → assert rendered order matches sort by createdAt desc | Array with distinct timestamps |
| P5 — Deletion removes from state and storage | `fc.array(transactionArb, {minLength:1})` → pick random index, delete, assert not in array or storage JSON | Array + index arbitrary |
| P6 — Chart data aggregates correctly | `fc.array(transactionArb)` → assert `computeCategoryTotals` matches manual reduce per category | Array of transaction arbitrary |
| P7 — Storage round-trip | `fc.array(transactionArb)` → `writeStorage` then `loadFromStorage` → assert deep equal | Array of transaction arbitrary |
| P8 — Rendering includes all fields | `transactionArb` → assert rendered HTML contains itemName, formatted amount, category, delete button | Single transaction arbitrary |

### Unit / Example Tests

- Empty state: balance shows `"$0.00"`, list shows `"No transactions yet."`, chart shows placeholder.
- Storage unavailable: mock `localStorage` to throw, verify warning banner and app loads with empty state.
- Write failure on add: mock `setItem` to throw, verify error message and list is unchanged.
- Write failure on delete: same pattern.
- >10,000 transactions in storage: seed mock storage with 10,001 items, verify 10,000 loaded and banner shown.
- Chart.js CDN failure: mock `window.Chart` as undefined, verify graceful degradation.
- All categories present: verify chart has 3 slices with correct colours.
- Single category: verify chart has 1 slice.
- Amount formatting: `formatCurrency(1234.5)` → `"$1,234.50"`, `formatCurrency(0)` → `"$0.00"`.
- Category colour consistency: verify `CATEGORY_COLORS` values are stable across two separate calls to `init()`.

### Manual / Smoke Tests

- Cross-browser: open app in Chrome, Firefox, Edge, Safari — verify no console errors, all interactions work.
- Responsive layout: resize viewport through 320px–1920px, verify single-column at ≤768px, no horizontal scroll.
- Load time: measure time from navigation start to interactive on simulated broadband (≥10 Mbps).
- Loading indicator: throttle network in DevTools, verify spinner visible for >500ms loads.
- Extension loading: load as unpacked extension in Chrome and Edge, verify no Manifest V3 validation errors.
- Accessibility: run axe DevTools against the page, verify no critical/serious violations.
- Keyboard navigation: Tab through all interactive elements, verify logical order and visible focus ring.

### Test File Structure (no build step)

```
tests/
  unit/
    validate.test.js          -- property + example tests for validateForm
    transactions.test.js      -- property + example tests for create/delete/render
    storage.test.js           -- property + example tests for round-trip, error handling
    balance.test.js           -- property + example tests for computeBalance + formatCurrency
    chart.test.js             -- property + example tests for computeCategoryTotals
  run-tests.html              -- browser-based test runner (no Node required)
```

Tests can be run either via Node (`node --experimental-vm-modules tests/...`) or by opening `run-tests.html` directly in a browser, preserving the zero-build-step constraint.
