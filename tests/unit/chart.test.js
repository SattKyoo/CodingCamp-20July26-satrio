// tests/unit/chart.test.js — Expense & Budget Visualizer
// Property + example tests for computeCategoryTotals and chart rendering
// Feature: expense-budget-visualizer, Property 6: Chart data aggregates amounts correctly by category

(function () {
  'use strict';

  // ── helpers ──────────────────────────────────────────────────────────────

  const suite = 'chart';

  /** Accumulate test results into the global registry used by the test runner */
  function record(name, passed, detail) {
    window.__test_results__ = window.__test_results__ || [];
    window.__test_results__.push({ suite, name, passed, detail: detail || '' });
  }

  /** Run fn(); catch any thrown error and record a failure */
  function test(name, fn) {
    try {
      fn();
      record(name, true);
    } catch (e) {
      record(name, false, e.message || String(e));
    }
  }

  function assert(condition, msg) {
    if (!condition) throw new Error(msg || 'Assertion failed');
  }

  function assertClose(a, b, msg) {
    if (Math.abs(a - b) > 1e-9) throw new Error(msg || `Expected ${a} ≈ ${b}`);
  }

  // Grab the functions exposed by app.js
  const {
    computeCategoryTotals,
    CATEGORY_COLORS,
  } = window.__app_test__;

  // ── Example tests ────────────────────────────────────────────────────────

  test('computeCategoryTotals: empty array returns all-zero object', function () {
    const result = computeCategoryTotals([]);
    assert(result.Food === 0, 'Food should be 0');
    assert(result.Transport === 0, 'Transport should be 0');
    assert(result.Fun === 0, 'Fun should be 0');
  });

  test('computeCategoryTotals: sums amounts per category', function () {
    const txs = [
      { amount: 10, category: 'Food' },
      { amount: 5,  category: 'Food' },
      { amount: 20, category: 'Transport' },
      { amount: 15, category: 'Fun' },
    ];
    const result = computeCategoryTotals(txs);
    assertClose(result.Food, 15, 'Food total should be 15');
    assertClose(result.Transport, 20, 'Transport total should be 20');
    assertClose(result.Fun, 15, 'Fun total should be 15');
  });

  test('computeCategoryTotals: excludes amounts ≤ 0 (Req 4.6)', function () {
    const txs = [
      { amount: 10,  category: 'Food' },
      { amount: 0,   category: 'Food' },   // excluded
      { amount: -5,  category: 'Food' },   // excluded
      { amount: 0.01, category: 'Transport' },
    ];
    const result = computeCategoryTotals(txs);
    assertClose(result.Food, 10, 'Food should only count positive amount');
    assertClose(result.Transport, 0.01, 'Transport should count 0.01');
    assertClose(result.Fun, 0, 'Fun should be 0');
  });

  test('computeCategoryTotals: ignores unknown categories', function () {
    const txs = [
      { amount: 10, category: 'Unknown' },
      { amount: 5,  category: 'Food' },
    ];
    const result = computeCategoryTotals(txs);
    assertClose(result.Food, 5, 'Food should be 5');
    assert(!('Unknown' in result), 'Unknown category should not appear in result');
  });

  test('computeCategoryTotals: all categories present in result object', function () {
    const result = computeCategoryTotals([]);
    assert('Food' in result, 'Food key must exist');
    assert('Transport' in result, 'Transport key must exist');
    assert('Fun' in result, 'Fun key must exist');
  });

  test('CATEGORY_COLORS: all three categories have stable colour values', function () {
    assert(CATEGORY_COLORS.Food      === '#FF6384', 'Food colour mismatch');
    assert(CATEGORY_COLORS.Transport === '#36A2EB', 'Transport colour mismatch');
    assert(CATEGORY_COLORS.Fun       === '#FFCE56', 'Fun colour mismatch');
  });

  test('computeCategoryTotals: chart labels exclude zero-total categories', function () {
    // Only Food has a positive total — Transport and Fun should not appear in labels
    const txs = [{ amount: 12, category: 'Food' }];
    const totals = computeCategoryTotals(txs);
    const labels = Object.keys(totals).filter(cat => totals[cat] > 0);
    assert(labels.length === 1, 'Should have exactly 1 label');
    assert(labels[0] === 'Food', 'Label should be Food');
  });

  test('computeCategoryTotals: all three categories produce three labels', function () {
    const txs = [
      { amount: 10, category: 'Food' },
      { amount: 20, category: 'Transport' },
      { amount: 30, category: 'Fun' },
    ];
    const totals = computeCategoryTotals(txs);
    const labels = Object.keys(totals).filter(cat => totals[cat] > 0);
    assert(labels.length === 3, 'Should have 3 labels');
  });

  // ── Property-based test (fast-check) ─────────────────────────────────────
  // Validates: Requirements 4.1, 4.5, 4.6

  (function runPropertyTest() {
    if (typeof fc === 'undefined') {
      record('P6 — Chart data aggregates correctly by category', false, 'fast-check (fc) not loaded');
      return;
    }

    const VALID_CATEGORIES = ['Food', 'Transport', 'Fun'];

    const transactionArb = fc.record({
      amount:   fc.oneof(
        fc.float({ min: 0.01, max: 1e6 }),       // positive (qualifying)
        fc.constant(0),                           // zero (excluded)
        fc.float({ min: -1e6, max: -0.01 }),      // negative (excluded)
      ),
      category: fc.constantFrom(...VALID_CATEGORIES),
    });

    test('P6 — Chart data aggregates correctly by category (Validates: Requirements 4.1, 4.5, 4.6)', function () {
      fc.assert(
        fc.property(fc.array(transactionArb, { minLength: 0, maxLength: 50 }), function (txs) {
          const totals = computeCategoryTotals(txs);

          // 1. Result must have exactly the three known category keys
          const keys = Object.keys(totals).sort();
          if (keys.join(',') !== 'Food,Fun,Transport') return false;

          // 2. Each category's total must equal the manual sum of positive amounts for that category
          for (const cat of VALID_CATEGORIES) {
            const expected = txs
              .filter(tx => tx.category === cat && tx.amount > 0)
              .reduce((sum, tx) => sum + tx.amount, 0);
            if (Math.abs(totals[cat] - expected) > 1e-9) return false;
          }

          // 3. Labels (categories with total > 0) must be exactly those categories
          //    that have at least one qualifying transaction
          const labels = Object.keys(totals).filter(cat => totals[cat] > 0);
          for (const cat of VALID_CATEGORIES) {
            const hasQualifying = txs.some(tx => tx.category === cat && tx.amount > 0);
            if (hasQualifying && !labels.includes(cat)) return false;
            if (!hasQualifying && labels.includes(cat)) return false;
          }

          return true;
        }),
        { numRuns: 100 }
      );
    });
  })();

})();
