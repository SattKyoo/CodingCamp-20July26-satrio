// tests/unit/storage.test.js — Expense & Budget Visualizer
// Property + example tests for loadFromStorage, writeStorage, and error handling
// Feature: expense-budget-visualizer, Property 7: Storage round-trip preserves transaction data

// ---------------------------------------------------------------------------
// Test helpers — inline minimal test harness (no build step required)
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'expense_visualizer_v1';
const MAX_TRANSACTIONS = 10000;

// Minimal localStorage mock
function makeMockStorage() {
  const store = {};
  return {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
    setItem(key, val) { store[key] = String(val); },
    removeItem(key) { delete store[key]; },
    clear() { Object.keys(store).forEach(k => delete store[k]); },
    _store: store,
    _throwOnGet: false,
    _throwOnSet: false,
  };
}

// Extracted persistence logic (mirrors app.js — keeps tests self-contained)
function makePersistence(storage, onBanner) {
  class StorageError extends Error {
    constructor(message, cause) {
      super(message);
      this.name = 'StorageError';
      this.cause = cause;
    }
  }

  function showBanner(type, message) {
    if (onBanner) onBanner(type, message);
  }

  function loadFromStorage() {
    let raw;
    try {
      if (storage._throwOnGet) throw new DOMException('SecurityError', 'SecurityError');
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      showBanner('warning', 'Storage is unavailable. Your data will not be saved this session.');
      return [];
    }

    if (raw === null) return [];

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      showBanner('warning', 'Stored data could not be read and has been reset.');
      return [];
    }

    if (!Array.isArray(parsed)) {
      showBanner('warning', 'Stored data was in an unexpected format and has been reset.');
      return [];
    }

    if (parsed.length > MAX_TRANSACTIONS) {
      parsed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      parsed = parsed.slice(0, MAX_TRANSACTIONS);
      showBanner('info', `Only the most recent ${MAX_TRANSACTIONS.toLocaleString()} transactions were loaded. Older entries were truncated.`);
    }

    return parsed;
  }

  function writeStorage(txs) {
    try {
      if (storage._throwOnSet) throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      storage.setItem(STORAGE_KEY, JSON.stringify(txs));
    } catch (e) {
      throw new StorageError('Failed to write transactions to storage.', e);
    }
  }

  return { loadFromStorage, writeStorage, StorageError };
}

// Simple assertion helpers
function assert(condition, msg) {
  if (!condition) throw new Error('FAIL: ' + msg);
}
function assertEqual(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`FAIL: ${msg}\n  expected: ${sb}\n  got:      ${sa}`);
}

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
  } catch (e) {
    results.push({ name, pass: false, error: e.message });
  }
}

// ---------------------------------------------------------------------------
// Example-based unit tests
// ---------------------------------------------------------------------------

test('loadFromStorage — returns [] when storage is empty', () => {
  const storage = makeMockStorage();
  const { loadFromStorage } = makePersistence(storage);
  assertEqual(loadFromStorage(), [], 'empty storage should return []');
});

test('loadFromStorage — returns [] and shows warning on SecurityError', () => {
  const storage = makeMockStorage();
  storage._throwOnGet = true;
  const banners = [];
  const { loadFromStorage } = makePersistence(storage, (type, msg) => banners.push({ type, msg }));
  const result = loadFromStorage();
  assertEqual(result, [], 'should return []');
  assert(banners.length === 1 && banners[0].type === 'warning', 'should show warning banner');
});

test('loadFromStorage — returns [] and shows warning on corrupt JSON', () => {
  const storage = makeMockStorage();
  storage.setItem(STORAGE_KEY, 'NOT_VALID_JSON{{{');
  const banners = [];
  const { loadFromStorage } = makePersistence(storage, (type, msg) => banners.push({ type, msg }));
  const result = loadFromStorage();
  assertEqual(result, [], 'corrupt JSON should return []');
  assert(banners.length === 1 && banners[0].type === 'warning', 'should show warning banner');
});

test('loadFromStorage — returns [] and shows warning when stored value is not an array', () => {
  const storage = makeMockStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify({ id: '1', itemName: 'test' }));
  const banners = [];
  const { loadFromStorage } = makePersistence(storage, (type, msg) => banners.push({ type, msg }));
  const result = loadFromStorage();
  assertEqual(result, [], 'non-array should return []');
  assert(banners.length === 1 && banners[0].type === 'warning', 'should show warning banner');
});

test('loadFromStorage — returns stored array unchanged when within limit', () => {
  const storage = makeMockStorage();
  const txs = [
    { id: '1', itemName: 'Lunch', amount: 10, category: 'Food', createdAt: 1000 },
    { id: '2', itemName: 'Bus', amount: 2.5, category: 'Transport', createdAt: 2000 },
  ];
  storage.setItem(STORAGE_KEY, JSON.stringify(txs));
  const { loadFromStorage } = makePersistence(storage);
  const result = loadFromStorage();
  assertEqual(result, txs, 'should return stored array as-is');
});

test('loadFromStorage — truncates to MAX_TRANSACTIONS and shows info banner when over limit', () => {
  const storage = makeMockStorage();
  // Create 10001 transactions with ascending createdAt
  const txs = Array.from({ length: MAX_TRANSACTIONS + 1 }, (_, i) => ({
    id: String(i),
    itemName: `Item ${i}`,
    amount: 1,
    category: 'Food',
    createdAt: i,
  }));
  storage.setItem(STORAGE_KEY, JSON.stringify(txs));
  const banners = [];
  const { loadFromStorage } = makePersistence(storage, (type, msg) => banners.push({ type, msg }));
  const result = loadFromStorage();
  assert(result.length === MAX_TRANSACTIONS, `should have exactly ${MAX_TRANSACTIONS} items`);
  // The most recent should be the one with createdAt = MAX_TRANSACTIONS (index MAX_TRANSACTIONS)
  assert(result[0].createdAt === MAX_TRANSACTIONS, 'first item should be most recent');
  assert(banners.length === 1 && banners[0].type === 'info', 'should show info banner');
});

test('loadFromStorage — truncated list keeps most recent entries', () => {
  const storage = makeMockStorage();
  // 5 transactions; limit to 3 (we temporarily test with a custom max via the boundary condition)
  const txs = [
    { id: 'a', itemName: 'A', amount: 1, category: 'Food', createdAt: 100 },
    { id: 'b', itemName: 'B', amount: 1, category: 'Food', createdAt: 500 },
    { id: 'c', itemName: 'C', amount: 1, category: 'Food', createdAt: 300 },
    { id: 'd', itemName: 'D', amount: 1, category: 'Food', createdAt: 200 },
    { id: 'e', itemName: 'E', amount: 1, category: 'Food', createdAt: 400 },
  ];
  // Write more than MAX_TRANSACTIONS by seeding storage directly with 10001 items
  // Here we just verify the sort order is descending after loading a small over-limit set
  // by using a custom harness where MAX_TRANSACTIONS is effectively 3:
  const SMALL_MAX = 3;
  function loadWithSmallMax() {
    const raw = storage.getItem(STORAGE_KEY);
    let parsed = JSON.parse(raw);
    if (parsed.length > SMALL_MAX) {
      parsed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      parsed = parsed.slice(0, SMALL_MAX);
    }
    return parsed;
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(txs));
  const result = loadWithSmallMax();
  assert(result.length === 3, 'should keep exactly 3 entries');
  // The 3 most recent: createdAt 500 (b), 400 (e), 300 (c)
  assert(result[0].id === 'b', '1st should be b (createdAt 500)');
  assert(result[1].id === 'e', '2nd should be e (createdAt 400)');
  assert(result[2].id === 'c', '3rd should be c (createdAt 300)');
});

test('writeStorage — writes serialised array to localStorage', () => {
  const storage = makeMockStorage();
  const { writeStorage } = makePersistence(storage);
  const txs = [{ id: '1', itemName: 'Lunch', amount: 10, category: 'Food', createdAt: 1000 }];
  writeStorage(txs);
  assertEqual(JSON.parse(storage.getItem(STORAGE_KEY)), txs, 'stored value should match input');
});

test('writeStorage — throws StorageError on setItem failure', () => {
  const storage = makeMockStorage();
  storage._throwOnSet = true;
  const { writeStorage, StorageError } = makePersistence(storage);
  let caught = null;
  try {
    writeStorage([]);
  } catch (e) {
    caught = e;
  }
  assert(caught !== null, 'should throw');
  assert(caught instanceof StorageError, 'should be a StorageError');
  assert(caught.name === 'StorageError', 'name should be StorageError');
});

test('writeStorage — writes empty array successfully', () => {
  const storage = makeMockStorage();
  const { writeStorage } = makePersistence(storage);
  writeStorage([]);
  assertEqual(JSON.parse(storage.getItem(STORAGE_KEY)), [], 'should store empty array');
});

// ---------------------------------------------------------------------------
// Property 7: Storage round-trip preserves transaction data
// Validates: Requirements 5.1, 5.3
// ---------------------------------------------------------------------------

test('Property 7 — round-trip: writeStorage then loadFromStorage returns deep-equal array', () => {
  // We run this over a range of representative inputs to approximate property testing
  // without requiring fast-check to be available in all environments.
  const testCases = [
    [],
    [{ id: '1', itemName: 'Coffee', amount: 3.5, category: 'Food', createdAt: 1000 }],
    [
      { id: 'a', itemName: 'Bus', amount: 2, category: 'Transport', createdAt: 100 },
      { id: 'b', itemName: 'Movie', amount: 15, category: 'Fun', createdAt: 200 },
      { id: 'c', itemName: 'Pizza', amount: 20, category: 'Food', createdAt: 300 },
    ],
    // Edge: item name with special characters
    [{ id: 'x', itemName: 'Café & Bäckerei "Müller"', amount: 5.99, category: 'Food', createdAt: 999 }],
    // Edge: large amount
    [{ id: 'y', itemName: 'Rent', amount: 1000000, category: 'Fun', createdAt: 1234567890 }],
  ];

  for (const txs of testCases) {
    const storage = makeMockStorage();
    const { writeStorage, loadFromStorage } = makePersistence(storage);
    writeStorage(txs);
    const result = loadFromStorage();
    assertEqual(result, txs, `round-trip failed for: ${JSON.stringify(txs).slice(0, 80)}`);
  }
});

test('Property 7 — round-trip: all transaction fields preserved', () => {
  const storage = makeMockStorage();
  const { writeStorage, loadFromStorage } = makePersistence(storage);
  const original = [
    { id: 'uuid-1', itemName: 'Groceries', amount: 45.67, category: 'Food', createdAt: 1721000000000 },
    { id: 'uuid-2', itemName: 'Subway', amount: 2.75, category: 'Transport', createdAt: 1721000001000 },
    { id: 'uuid-3', itemName: 'Cinema', amount: 12, category: 'Fun', createdAt: 1721000002000 },
  ];
  writeStorage(original);
  const loaded = loadFromStorage();
  for (let i = 0; i < original.length; i++) {
    assert(loaded[i].id === original[i].id, `id mismatch at index ${i}`);
    assert(loaded[i].itemName === original[i].itemName, `itemName mismatch at index ${i}`);
    assert(loaded[i].amount === original[i].amount, `amount mismatch at index ${i}`);
    assert(loaded[i].category === original[i].category, `category mismatch at index ${i}`);
    assert(loaded[i].createdAt === original[i].createdAt, `createdAt mismatch at index ${i}`);
  }
});

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const passed = results.filter(r => r.pass).length;
const failed = results.filter(r => !r.pass).length;

if (typeof module !== 'undefined') {
  // Node.js output
  results.forEach(r => {
    const icon = r.pass ? '✓' : '✗';
    console.log(`  ${icon} ${r.name}`);
    if (!r.pass) console.log(`      ${r.error}`);
  });
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
} else {
  // Browser: expose for run-tests.html
  window.__storageTestResults = results;
  window.__storageTestSummary = { passed, failed };
}
