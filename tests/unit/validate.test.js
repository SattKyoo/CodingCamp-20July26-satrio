// tests/unit/validate.test.js — Expense & Budget Visualizer
// Property + example tests for validateForm
// Feature: expense-budget-visualizer, Property 2: Validator rejects all invalid inputs

(function () {
  'use strict';

  // ── helpers ──────────────────────────────────────────────────────────────

  const suite = 'validate';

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

  const { validateForm } = window.__app_test__;

  // ── Example-based unit tests ─────────────────────────────────────────────

  test('validateForm: valid input returns {valid:true, errors:{}}', function () {
    const result = validateForm({ itemName: 'Lunch', amount: 10, category: 'Food' });
    assert(result.valid === true, 'should be valid');
    assert(Object.keys(result.errors).length === 0, 'errors should be empty');
  });

  test('validateForm: whitespace-only name is rejected', function () {
    const result = validateForm({ itemName: '   ', amount: 10, category: 'Food' });
    assert(result.valid === false, 'should be invalid');
    assert(result.errors.itemName, 'itemName error expected');
  });

  test('validateForm: 100-character name is accepted', function () {
    const name100 = 'A'.repeat(100);
    const result = validateForm({ itemName: name100, amount: 10, category: 'Food' });
    assert(result.valid === true, 'should be valid for 100 chars');
    assert(!result.errors.itemName, 'no itemName error expected');
  });

  test('validateForm: 101-character name is rejected', function () {
    const name101 = 'A'.repeat(101);
    const result = validateForm({ itemName: name101, amount: 10, category: 'Food' });
    assert(result.valid === false, 'should be invalid for 101 chars');
    assert(result.errors.itemName, 'itemName error expected');
  });

  test('validateForm: amount=0 is rejected', function () {
    const result = validateForm({ itemName: 'Coffee', amount: 0, category: 'Food' });
    assert(result.valid === false, 'should be invalid for amount 0');
    assert(result.errors.amount, 'amount error expected');
  });

  test('validateForm: amount=0.01 is accepted', function () {
    const result = validateForm({ itemName: 'Coffee', amount: 0.01, category: 'Food' });
    assert(result.valid === true, 'should be valid for amount 0.01');
    assert(!result.errors.amount, 'no amount error expected');
  });

  test('validateForm: negative amount is rejected', function () {
    const result = validateForm({ itemName: 'Coffee', amount: -5, category: 'Food' });
    assert(result.valid === false, 'should be invalid for negative amount');
    assert(result.errors.amount, 'amount error expected');
  });

  test('validateForm: NaN amount is rejected', function () {
    const result = validateForm({ itemName: 'Coffee', amount: NaN, category: 'Food' });
    assert(result.valid === false, 'should be invalid for NaN amount');
    assert(result.errors.amount, 'amount error expected');
  });

  test('validateForm: category "Food" is accepted', function () {
    const result = validateForm({ itemName: 'Pizza', amount: 12, category: 'Food' });
    assert(result.valid === true, 'should be valid for Food');
    assert(!result.errors.category, 'no category error expected');
  });

  test('validateForm: category "food" (lowercase) is rejected', function () {
    const result = validateForm({ itemName: 'Pizza', amount: 12, category: 'food' });
    assert(result.valid === false, 'should be invalid for lowercase category');
    assert(result.errors.category, 'category error expected');
  });

  test('validateForm: empty string category is rejected', function () {
    const result = validateForm({ itemName: 'Pizza', amount: 12, category: '' });
    assert(result.valid === false, 'should be invalid for empty category');
    assert(result.errors.category, 'category error expected');
  });

  test('validateForm: all fields invalid returns three errors', function () {
    const result = validateForm({ itemName: '', amount: -1, category: 'bad' });
    assert(result.valid === false, 'should be invalid');
    assert(result.errors.itemName, 'itemName error expected');
    assert(result.errors.amount, 'amount error expected');
    assert(result.errors.category, 'category error expected');
  });

  // ── Property-based test (fast-check) ─────────────────────────────────────
  // Validates: Requirements 1.4, 1.5, 1.7, 1.9

  (function runPropertyTest() {
    if (typeof fc === 'undefined') {
      record('P2 — Validator rejects all invalid inputs (Validates: Requirements 1.4, 1.5, 1.7, 1.9)', false, 'fast-check (fc) not loaded');
      return;
    }

    // Generators for invalid field values
    const invalidNameArb = fc.oneof(
      fc.constant(''),                              // empty string
      fc.constant('   '),                           // whitespace only
      fc.string({ minLength: 101, maxLength: 200 }), // too long (trimmed length still > 100)
      fc.constant(null),
      fc.constant(undefined),
      fc.integer(),                                  // non-string
    );

    const invalidAmountArb = fc.oneof(
      fc.constant(0),
      fc.float({ min: -1e6, max: -0.001 }),         // negative
      fc.constant(NaN),
      fc.constant(Infinity),
      fc.constant(-Infinity),
      fc.constant(null),
      fc.constant('abc'),                            // non-number string
    );

    const invalidCategoryArb = fc.oneof(
      fc.constant(''),
      fc.constant('food'),     // wrong case
      fc.constant('FOOD'),
      fc.constant('Other'),
      fc.constant(null),
      fc.constant(undefined),
      fc.string({ minLength: 1, maxLength: 20 }).filter(
        s => !['Food', 'Transport', 'Fun'].includes(s)
      ),
    );

    // At least one field is invalid — use oneof to pick which field(s) are bad
    const someInvalidArb = fc.oneof(
      // Only name is invalid (amount and category are valid)
      fc.record({
        itemName: invalidNameArb,
        amount:   fc.float({ min: 0.01, max: 1e6 }),
        category: fc.constantFrom('Food', 'Transport', 'Fun'),
      }),
      // Only amount is invalid
      fc.record({
        itemName: fc.string({ minLength: 1, maxLength: 100 }).map(s => s.trim().length > 0 ? s.trim() : 'x'),
        amount:   invalidAmountArb,
        category: fc.constantFrom('Food', 'Transport', 'Fun'),
      }),
      // Only category is invalid
      fc.record({
        itemName: fc.string({ minLength: 1, maxLength: 100 }).map(s => s.trim().length > 0 ? s.trim() : 'x'),
        amount:   fc.float({ min: 0.01, max: 1e6 }),
        category: invalidCategoryArb,
      }),
      // All fields invalid
      fc.record({
        itemName: invalidNameArb,
        amount:   invalidAmountArb,
        category: invalidCategoryArb,
      }),
    );

    test('P2 — Validator rejects all invalid inputs (Validates: Requirements 1.4, 1.5, 1.7, 1.9)', function () {
      fc.assert(
        fc.property(someInvalidArb, function (data) {
          const result = validateForm(data);
          // Must be invalid with at least one error
          if (result.valid !== false) return false;
          if (Object.keys(result.errors).length === 0) return false;
          return true;
        }),
        { numRuns: 200 }
      );
    });
  })();

})();
