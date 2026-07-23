// tests/unit/transactions.test.js — Expense & Budget Visualizer
// Property + example tests for renderList
// Feature: expense-budget-visualizer, Property 4: Transaction list renders in reverse chronological order
// Feature: expense-budget-visualizer, Property 8: Transaction rendering includes all required fields

(function () {
  'use strict';

  // ── helpers ──────────────────────────────────────────────────────────────

  const suite = 'transactions';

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

  const { renderList, formatCurrency } = window.__app_test__;

  // ── DOM fixture helpers ───────────────────────────────────────────────────

  /**
   * Create a temporary #transaction-list and #balance-display in the DOM.
   * Returns a cleanup function that removes them.
   */
  function setupDom() {
    const ul = document.createElement('ul');
    ul.id = 'transaction-list';
    document.body.appendChild(ul);

    const balanceEl = document.createElement('div');
    balanceEl.id = 'balance-display';
    document.body.appendChild(balanceEl);

    return function cleanup() {
      ul.parentNode && ul.parentNode.removeChild(ul);
      balanceEl.parentNode && balanceEl.parentNode.removeChild(balanceEl);
    };
  }

  // ── Example-based unit tests ─────────────────────────────────────────────

  test('renderList: empty array shows "No transactions yet." placeholder', function () {
    const cleanup = setupDom();
    try {
      renderList([]);
      const ul = document.getElementById('transaction-list');
      const placeholder = ul.querySelector('#empty-placeholder');
      assert(placeholder !== null, 'placeholder li should exist');
      assert(placeholder.textContent === 'No transactions yet.', 'placeholder text mismatch');
    } finally {
      cleanup();
    }
  });

  test('renderList: renders itemName, formatted amount, category, and delete button', function () {
    const cleanup = setupDom();
    try {
      const tx = {
        id: 'test-id-1',
        itemName: 'Coffee',
        amount: 3.5,
        category: 'Food',
        createdAt: 1000,
      };
      renderList([tx]);
      const ul = document.getElementById('transaction-list');

      const nameSpan = ul.querySelector('.tx-name');
      assert(nameSpan !== null, 'tx-name span should exist');
      assert(nameSpan.textContent === 'Coffee', 'itemName mismatch');

      const amountSpan = ul.querySelector('.tx-amount');
      assert(amountSpan !== null, 'tx-amount span should exist');
      assert(amountSpan.textContent === formatCurrency(3.5), 'amount mismatch');

      const categorySpan = ul.querySelector('.tx-category');
      assert(categorySpan !== null, 'tx-category span should exist');
      assert(categorySpan.textContent === 'Food', 'category mismatch');

      const deleteBtn = ul.querySelector('.delete-btn');
      assert(deleteBtn !== null, 'delete button should exist');
      assert(deleteBtn.dataset.id === 'test-id-1', 'delete button data-id mismatch');
    } finally {
      cleanup();
    }
  });

  test('renderList: sorts by createdAt descending', function () {
    const cleanup = setupDom();
    try {
      const txs = [
        { id: 'a', itemName: 'First',  amount: 1, category: 'Food',      createdAt: 100 },
        { id: 'b', itemName: 'Second', amount: 2, category: 'Transport', createdAt: 300 },
        { id: 'c', itemName: 'Third',  amount: 3, category: 'Fun',       createdAt: 200 },
      ];
      renderList(txs);
      const ul = document.getElementById('transaction-list');
      const items = ul.querySelectorAll('li');
      assert(items.length === 3, 'should have 3 list items');
      // Expected order: b (300), c (200), a (100)
      assert(items[0].dataset.id === 'b', '1st item should be b (createdAt 300)');
      assert(items[1].dataset.id === 'c', '2nd item should be c (createdAt 200)');
      assert(items[2].dataset.id === 'a', '3rd item should be a (createdAt 100)');
    } finally {
      cleanup();
    }
  });

  test('renderList: single transaction renders without placeholder', function () {
    const cleanup = setupDom();
    try {
      renderList([{ id: 'x', itemName: 'Bus', amount: 2.5, category: 'Transport', createdAt: 500 }]);
      const ul = document.getElementById('transaction-list');
      assert(ul.querySelector('#empty-placeholder') === null, 'placeholder should not exist for non-empty list');
      assert(ul.querySelectorAll('li').length === 1, 'should have exactly 1 li');
    } finally {
      cleanup();
    }
  });

  // ── Property-based tests (fast-check) ────────────────────────────────────
  // Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.6

  (function runPropertyTests() {
    if (typeof fc === 'undefined') {
      record('P4 — Transaction list renders in reverse chronological order (Validates: Requirements 2.1, 2.6)', false, 'fast-check (fc) not loaded');
      record('P8 — Transaction rendering includes all required fields (Validates: Requirements 2.2, 2.3, 2.4)', false, 'fast-check (fc) not loaded');
      return;
    }

    // Generator for a valid transaction with unique-enough createdAt via index offsets
    const txArb = fc.record({
      id:        fc.string({ minLength: 1, maxLength: 20 }),
      itemName:  fc.string({ minLength: 1, maxLength: 100 }).map(s => s.trim().length > 0 ? s.trim() : 'Item'),
      amount:    fc.float({ min: 0.01, max: 1e6, noNaN: true }),
      category:  fc.constantFrom('Food', 'Transport', 'Fun'),
      createdAt: fc.integer({ min: 0, max: 2e12 }),
    });

    // ── P4: reverse chronological order ─────────────────────────────────────
    test('P4 — Transaction list renders in reverse chronological order (Validates: Requirements 2.1, 2.6)', function () {
      fc.assert(
        fc.property(
          // Generate array of transactions with DISTINCT createdAt values
          fc.array(txArb, { minLength: 2, maxLength: 20 }).chain(function (txs) {
            // Assign distinct createdAt values
            const shuffled = txs.map(function (tx, i) {
              return Object.assign({}, tx, { createdAt: (i + 1) * 1000 });
            });
            return fc.constant(shuffled);
          }),
          function (txs) {
            const cleanup = setupDom();
            try {
              renderList(txs);
              const ul = document.getElementById('transaction-list');
              const items = Array.from(ul.querySelectorAll('li'));

              if (items.length === 0) return false;

              // Collect the createdAt of rendered items via data-id
              const renderedCreatedAts = items.map(function (li) {
                const id = li.dataset.id;
                const tx = txs.find(function (t) { return t.id === id; });
                return tx ? tx.createdAt : -1;
              });

              // Must be strictly non-increasing (descending)
              for (let i = 0; i < renderedCreatedAts.length - 1; i++) {
                if (renderedCreatedAts[i] < renderedCreatedAts[i + 1]) return false;
              }

              // The first item must have the maximum createdAt
              const maxCreatedAt = Math.max.apply(null, txs.map(function (t) { return t.createdAt; }));
              if (renderedCreatedAts[0] !== maxCreatedAt) return false;

              return true;
            } finally {
              cleanup();
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    // ── P8: all required fields present in rendered li ───────────────────────
    test('P8 — Transaction rendering includes all required fields (Validates: Requirements 2.2, 2.3, 2.4)', function () {
      fc.assert(
        fc.property(txArb, function (tx) {
          const cleanup = setupDom();
          try {
            renderList([tx]);
            const ul = document.getElementById('transaction-list');
            const li = ul.querySelector('li[data-id]');

            // li must exist
            if (!li) return false;

            // itemName
            const nameSpan = li.querySelector('.tx-name');
            if (!nameSpan || nameSpan.textContent !== tx.itemName) return false;

            // formatted amount
            const amountSpan = li.querySelector('.tx-amount');
            if (!amountSpan || amountSpan.textContent !== formatCurrency(tx.amount)) return false;

            // category
            const categorySpan = li.querySelector('.tx-category');
            if (!categorySpan || categorySpan.textContent !== tx.category) return false;

            // delete button with matching data-id
            const deleteBtn = li.querySelector('.delete-btn[data-id]');
            if (!deleteBtn || deleteBtn.dataset.id !== tx.id) return false;

            return true;
          } finally {
            cleanup();
          }
        }),
        { numRuns: 100 }
      );
    });

  })();

})();
