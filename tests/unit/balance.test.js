// tests/unit/balance.test.js — Expense & Budget Visualizer
// Property + example tests for computeBalance and formatCurrency
// Feature: expense-budget-visualizer, Property 3: Balance equals sum of all transaction amounts

(function () {
  'use strict';

  // ── helpers ──────────────────────────────────────────────────────────────

  const suite = 'balance';

  function record(name, passed, detail) {
    window.__test_results__ = window.__test_results__ || [];
    window.__test_results__.push({ suite, name, passed, detail: detail || '' });
  }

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

  const { computeBalance, formatCurrency } = window.__app_test__;

  // ── Example-based unit tests ─────────────────────────────────────────────

  test('computeBalance: empty array returns 0', function () {
    assertClose(computeBalance([]), 0, 'empty array should return 0');
  });

  test('computeBalance: sum is correct for multiple transactions', function () {
    const txs = [
      { amount: 10 },
      { amount: 5.5 },
      { amount: 20 },
    ];
    assertClose(computeBalance(txs), 35.5, 'sum should be 35.5');
  });

  test('computeBalance: single transaction returns its amount', function () {
    assertClose(computeBalance([{ amount: 42 }]), 42, 'single tx should return 42');
  });

  test('formatCurrency: 0 formats as "$0.00"', function () {
    assert(formatCurrency(0) === '$0.00', `Expected "$0.00", got "${formatCurrency(0)}"`);
  });

  test('formatCurrency: 1234.5 formats as "$1,234.50"', function () {
    assert(formatCurrency(1234.5) === '$1,234.50', `Expected "$1,234.50", got "${formatCurrency(1234.5)}"`);
  });

  test('formatCurrency: 0.01 formats as "$0.01"', function () {
    assert(formatCurrency(0.01) === '$0.01', `Expected "$0.01", got "${formatCurrency(0.01)}"`);
  });

  test('formatCurrency: 1000000 formats with commas', function () {
    const result = formatCurrency(1000000);
    assert(result.startsWith('$'), 'should start with $');
    assert(result.includes(','), 'should contain comma separators');
  });

  // ── Property-based test (fast-check) ─────────────────────────────────────
  // Validates: Requirements 3.1, 3.2, 3.4

  (function runPropertyTest() {
    if (typeof fc === 'undefined') {
      record('P3 — Balance equals sum of all transaction amounts (Validates: Requirements 3.1, 3.2, 3.4)', false, 'fast-check (fc) not loaded');
      return;
    }

    const transactionArb = fc.record({
      id:        fc.string({ minLength: 1, maxLength: 20 }),
      itemName:  fc.string({ minLength: 1, maxLength: 100 }),
      amount:    fc.float({ min: 0.01, max: 1e6, noNaN: true }),
      category:  fc.constantFrom('Food', 'Transport', 'Fun'),
      createdAt: fc.integer({ min: 0, max: 2e12 }),
    });

    test('P3 — Balance equals sum of all transaction amounts (Validates: Requirements 3.1, 3.2, 3.4)', function () {
      fc.assert(
        fc.property(fc.array(transactionArb, { minLength: 0, maxLength: 50 }), function (txs) {
          // 1. computeBalance must equal the manual reduce sum
          const expected = txs.reduce((sum, tx) => sum + tx.amount, 0);
          const balance = computeBalance(txs);
          if (Math.abs(balance - expected) > 1e-9) return false;

          // 2. formatCurrency must always start with "$"
          const formatted = formatCurrency(balance);
          if (!formatted.startsWith('$')) return false;

          // 3. formatCurrency must contain a decimal point
          if (!formatted.includes('.')) return false;

          return true;
        }),
        { numRuns: 200 }
      );
    });
  })();

})();
