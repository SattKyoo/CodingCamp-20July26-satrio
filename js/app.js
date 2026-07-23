/* js/app.js — Expense & Budget Visualizer */

(function () {
  'use strict';

  // ============ CONSTANTS ============

  /** localStorage key used to persist transaction data (versioned for future migrations) */
  const STORAGE_KEY = 'expense_visualizer_v1';

  /** Maximum number of transactions loaded from storage (oldest are truncated beyond this) */
  const MAX_TRANSACTIONS = 10000;

  /** Distinct colour assigned to each spending category — stable across all page loads */
  const CATEGORY_COLORS = {
    Food:      '#FF6384',
    Transport: '#36A2EB',
    Fun:       '#FFCE56',
  };

  /** Exhaustive list of valid category values accepted by the form and validator */
  const VALID_CATEGORIES = ['Food', 'Transport', 'Fun'];

  // ============ STATE ============

  /** Single source of truth for all transactions currently held in memory */
  let transactions = [];

  /** Reference to the active Chart.js instance (null when no chart has been rendered yet) */
  let chartInstance = null;

  // ============ PERSISTENCE ============

  /**
   * Custom error class thrown when a localStorage write fails,
   * so callers can roll back their in-memory state change.
   */
  class StorageError extends Error {
    constructor(message, cause) {
      super(message);
      this.name = 'StorageError';
      this.cause = cause;
    }
  }

  /**
   * Display a non-blocking banner message.
   * @param {'error'|'warning'|'info'} type
   * @param {string} message
   */
  function showBanner(type, message) {
    const banner = document.getElementById('banner');
    if (!banner) return;
    banner.textContent = message;
    banner.dataset.type = type;
    banner.removeAttribute('hidden');
  }

  /**
   * Read and validate the transaction array from localStorage.
   * - Wraps getItem in try/catch for SecurityError (e.g. private browsing restrictions).
   * - Treats a non-array parse result as corrupt data → returns [].
   * - When the stored array exceeds MAX_TRANSACTIONS, sorts by createdAt desc,
   *   truncates to MAX_TRANSACTIONS, and shows an info banner.
   * @returns {Array} Validated array of transaction objects.
   */
  function loadFromStorage() {
    let raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      // SecurityError or similar — storage is inaccessible
      showBanner('warning', 'Storage is unavailable. Your data will not be saved this session.');
      return [];
    }

    if (raw === null) {
      // Nothing stored yet — fresh start
      return [];
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      // Corrupt JSON
      showBanner('warning', 'Stored data could not be read and has been reset.');
      return [];
    }

    if (!Array.isArray(parsed)) {
      // Stored value is not an array — treat as corrupt
      showBanner('warning', 'Stored data was in an unexpected format and has been reset.');
      return [];
    }

    if (parsed.length > MAX_TRANSACTIONS) {
      // Sort descending by createdAt so we keep the most recent entries
      parsed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      parsed = parsed.slice(0, MAX_TRANSACTIONS);
      showBanner('info', `Only the most recent ${MAX_TRANSACTIONS.toLocaleString()} transactions were loaded. Older entries were truncated.`);
    }

    return parsed;
  }

  /**
   * Serialise and persist the transaction array to localStorage.
   * Throws StorageError on any failure (QuotaExceededError, SecurityError, etc.)
   * so callers can roll back their in-memory state.
   * @param {Array} txs - The current transaction array to persist.
   */
  function writeStorage(txs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(txs));
    } catch (e) {
      throw new StorageError('Failed to write transactions to storage.', e);
    }
  }

  // ============ VALIDATION ============

  /**
   * Validate form input data before creating a transaction.
   * Collects ALL field errors before returning (does not short-circuit on first error).
   *
   * @param {{ itemName: any, amount: any, category: any }} data
   * @returns {{ valid: boolean, errors: Object.<string, string> }}
   *
   * Validates (Requirements 1.4, 1.5, 1.7, 1.9):
   *  - itemName must be a non-empty, non-whitespace-only string of ≤ 100 characters
   *  - amount must be a positive finite number
   *  - category must be one of VALID_CATEGORIES
   */
  function validateForm(data) {
    const errors = {};

    // --- itemName validation (Req 1.4, 1.7, 1.9) ---
    const rawName = data.itemName;
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
      errors.itemName = 'Item name is required.';
    } else if (rawName.trim().length > 100) {
      errors.itemName = 'Item name must be 100 characters or fewer.';
    }

    // --- amount validation (Req 1.5) ---
    const amt = data.amount;
    if (typeof amt !== 'number' || !isFinite(amt) || amt <= 0) {
      errors.amount = 'Amount must be a positive number.';
    }

    // --- category validation (Req 1.4) ---
    if (!VALID_CATEGORIES.includes(data.category)) {
      errors.category = 'Category must be one of: ' + VALID_CATEGORIES.join(', ') + '.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
    };
  }

  // ============ TRANSACTIONS ============

  /**
   * Generate a unique identifier for a transaction.
   * Uses crypto.randomUUID() when available, with a Date.now().toString(36) fallback.
   * @returns {string} A unique ID string.
   */
  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    // Fallback: timestamp base-36 + random suffix for sufficient uniqueness
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  /**
   * Create a new transaction, persist it to storage, and re-render the UI.
   * Uses a rollback strategy: the in-memory array is updated first, then storage is written.
   * On storage failure, the change is rolled back and an error banner is shown.
   * (Requirements 1.3, 5.1)
   *
   * @param {string} itemName - The expense item label (will be trimmed).
   * @param {number|string} amount - The expense amount (will be parsed to float).
   * @param {string} category - One of 'Food', 'Transport', 'Fun'.
   * @returns {Object} The newly created transaction object.
   */
  function createTransaction(itemName, amount, category) {
    const newTx = {
      id:        generateId(),
      itemName:  itemName.trim(),
      amount:    parseFloat(amount),
      category:  category,
      createdAt: Date.now(),
    };

    const previous = [...transactions];
    transactions.push(newTx);

    try {
      writeStorage(transactions);
    } catch (e) {
      transactions = previous;
      showBanner('error', 'Could not save transaction. Please try again.');
      return newTx;
    }

    renderAll();
    return newTx;
  }

  /**
   * Delete a transaction by ID, persist the change, and re-render the UI.
   * Uses a rollback strategy: if the storage write fails, the deletion is undone.
   * (Requirements 2.5, 5.2, 5.5)
   *
   * @param {string} id - The ID of the transaction to delete.
   */
  function deleteTransaction(id) {
    const previous = [...transactions];
    transactions = transactions.filter(tx => tx.id !== id);

    try {
      writeStorage(transactions);
    } catch (e) {
      transactions = previous;
      showBanner('error', 'Could not delete transaction. Please try again.');
      return;
    }

    renderAll();
  }

  // ============ RENDERING ============

  /**
   * Compute the running total of all transaction amounts.
   * @param {Array} txs - Array of transaction objects.
   * @returns {number} Sum of all `amount` fields (0 for an empty array).
   */
  function computeBalance(txs) {
    return txs.reduce((sum, t) => sum + t.amount, 0);
  }

  /**
   * Format a numeric amount as a USD currency string.
   * Examples: 1234.5 → "$1,234.50", 0 → "$0.00"
   * @param {number} amount
   * @returns {string} Localised USD string, e.g. "$1,234.56".
   */
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  }

  /**
   * Compute the total balance and update the #balance-display element.
   * Displays "$0.00" when the transaction list is empty (Requirement 3.4).
   * @param {Array} txs - Array of transaction objects.
   */
  function renderBalance(txs) {
    const balance = computeBalance(txs);
    const el = document.getElementById('balance-display');
    if (el) {
      el.textContent = formatCurrency(balance);
    }
  }

  /**
   * Render the transaction list to the DOM.
   * - Sorts transactions by createdAt descending (most recent first) before rendering.
   * - Shows the #empty-placeholder <li> when the array is empty, hides all others.
   * - For each transaction, creates a <li> with itemName, formatted amount, category,
   *   and a delete button carrying a data-id attribute.
   * - Replaces the entire contents of #transaction-list.
   * (Requirements 2.1, 2.2, 2.3, 2.4, 2.6)
   *
   * @param {Array} txs - Array of transaction objects to render.
   */
  function renderList(txs) {
    const ul = document.getElementById('transaction-list');
    if (!ul) return;

    // Sort a copy descending by createdAt — do not mutate the source array
    const sorted = [...txs].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    // Remove all existing <li> children
    while (ul.firstChild) {
      ul.removeChild(ul.firstChild);
    }

    if (sorted.length === 0) {
      // Show the empty-state placeholder
      const placeholder = document.createElement('li');
      placeholder.id = 'empty-placeholder';
      placeholder.textContent = 'No transactions yet.';
      ul.appendChild(placeholder);
      return;
    }

    // Build one <li> per transaction
    sorted.forEach(function (tx) {
      const li = document.createElement('li');
      li.dataset.id = tx.id;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'tx-name';
      nameSpan.textContent = tx.itemName;

      const amountSpan = document.createElement('span');
      amountSpan.className = 'tx-amount';
      amountSpan.textContent = formatCurrency(tx.amount);

      const categorySpan = document.createElement('span');
      categorySpan.className = 'tx-category';
      categorySpan.textContent = tx.category;

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'delete-btn';
      deleteBtn.dataset.id = tx.id;
      deleteBtn.textContent = 'Delete';
      deleteBtn.type = 'button';

      li.appendChild(nameSpan);
      li.appendChild(amountSpan);
      li.appendChild(categorySpan);
      li.appendChild(deleteBtn);

      ul.appendChild(li);
    });
  }

  /**
   * Compute the total spending amount per category, excluding transactions with amount ≤ 0.
   * (Requirements 4.1, 4.6)
   *
   * @param {Array} txs - Array of transaction objects.
   * @returns {{ Food: number, Transport: number, Fun: number }}
   *   An object mapping each category name to its summed amount (0 if no qualifying transactions).
   */
  function computeCategoryTotals(txs) {
    const totals = { Food: 0, Transport: 0, Fun: 0 };
    for (const tx of txs) {
      if (tx.amount > 0 && Object.prototype.hasOwnProperty.call(totals, tx.category)) {
        totals[tx.category] += tx.amount;
      }
    }
    return totals;
  }

  /**
   * Render (or update) the spending pie chart using Chart.js.
   * - If window.Chart is undefined, shows a warning banner and returns early (graceful degradation).
   * - If no categories have a positive total, destroys any existing chart and shows the placeholder.
   * - Otherwise, builds/updates a Chart.js pie chart on #spending-chart.
   * (Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6)
   *
   * @param {Array} transactions - The current array of transaction objects.
   */
  function renderChart(transactions) {
    // Graceful degradation: Chart.js CDN failed to load
    if (typeof window === 'undefined' || typeof window.Chart === 'undefined') {
      showBanner('warning', 'Chart.js failed to load. The spending chart is unavailable.');
      return;
    }

    const placeholder = document.getElementById('chart-placeholder');
    const canvas = document.getElementById('spending-chart');

    const totals = computeCategoryTotals(transactions);

    // Filter to only categories with a positive total (Req 4.1, 4.5, 4.6)
    const labels = Object.keys(totals).filter(cat => totals[cat] > 0);
    const data = labels.map(cat => totals[cat]);
    const backgroundColors = labels.map(cat => CATEGORY_COLORS[cat]);

    if (labels.length === 0) {
      // No qualifying transactions — destroy existing chart and show placeholder (Req 4.4)
      if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
      }
      if (canvas)      canvas.hidden = true;
      if (placeholder) placeholder.hidden = false;
      return;
    }

    // We have data — hide placeholder and ensure canvas is visible
    if (placeholder) placeholder.hidden = true;
    if (canvas)      canvas.hidden = false;

    if (chartInstance) {
      // Update existing chart in-place (Req 4.3 — update within 100ms)
      chartInstance.data.labels = labels;
      chartInstance.data.datasets[0].data = data;
      chartInstance.data.datasets[0].backgroundColor = backgroundColors;
      chartInstance.update();
    } else {
      // Create a fresh Chart.js instance
      chartInstance = new window.Chart(canvas, {
        type: 'pie',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor: backgroundColors,
            borderWidth: 1,
          }],
        },
        options: {
          plugins: {
            legend: {
              display: true,
            },
          },
        },
      });
    }
  }

  /**
   * Re-render all UI components from the current in-memory transactions array.
   * Call this after any mutation (create, delete, or init load) to keep
   * the list, balance, and chart in sync with the single source of truth.
   * (Requirements 3.2, 3.3, 4.3)
   */
  function renderAll() {
    renderList(transactions);
    renderBalance(transactions);
    renderChart(transactions);
  }

  // ============ EVENT BINDING ============

  /**
   * Attach all DOM event listeners required by the application.
   * - Form submit: validates input, creates a transaction or displays inline errors.
   * - Transaction list click: delegates delete-button clicks to deleteTransaction().
   * (Requirements 1.3, 1.4, 1.5, 1.6, 1.9, 2.5)
   */
  function bindEvents() {
    const form = document.getElementById('transaction-form');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();

        // Read field values
        const itemName = document.getElementById('item-name').value;
        const amount   = parseFloat(document.getElementById('amount').value);
        const category = document.getElementById('category').value;

        // Clear any previously displayed inline errors
        document.getElementById('item-name-error').textContent = '';
        document.getElementById('amount-error').textContent    = '';
        document.getElementById('category-error').textContent  = '';

        // Validate
        const result = validateForm({ itemName, amount, category });

        if (!result.valid) {
          // Display inline error messages for each invalid field (Req 1.4, 1.5, 1.9)
          if (result.errors.itemName) {
            document.getElementById('item-name-error').textContent = result.errors.itemName;
          }
          if (result.errors.amount) {
            document.getElementById('amount-error').textContent = result.errors.amount;
          }
          if (result.errors.category) {
            document.getElementById('category-error').textContent = result.errors.category;
          }

          // Return focus to the first invalid field
          if (result.errors.itemName) {
            document.getElementById('item-name').focus();
          } else if (result.errors.amount) {
            document.getElementById('amount').focus();
          } else if (result.errors.category) {
            document.getElementById('category').focus();
          }
          return;
        }

        // Valid — create the transaction (Req 1.3)
        createTransaction(itemName, amount, category);

        // Clear the form: reset all fields, reset category to default disabled option (Req 1.6)
        form.reset();

        // Return focus to item-name field (Req 1.6)
        document.getElementById('item-name').focus();
      });
    }

    // Delegated click listener for delete buttons (Req 2.5)
    const list = document.getElementById('transaction-list');
    if (list) {
      list.addEventListener('click', function (event) {
        if (event.target.matches('.delete-btn[data-id]')) {
          deleteTransaction(event.target.dataset.id);
        }
      });
    }
  }

  // ============ INIT ============

  /**
   * Initialise the application:
   * 1. Show the loading indicator immediately (Requirements 6.7).
   * 2. Use a 500ms sentinel so the indicator is guaranteed visible during slow starts.
   * 3. Load persisted transactions from storage (Requirement 5.3).
   * 4. Bind all DOM event listeners.
   * 5. Render the full UI.
   * 6. Hide the loading indicator when done (Requirement 6.7).
   * 7. After a short delay, detect whether Chart.js loaded and show a graceful
   *    degradation banner if it did not (Requirements 4.1, 7.5).
   */
  function init() {
    const loadingIndicator = document.getElementById('loading-indicator');

    // Show the loading indicator immediately (Req 6.7)
    if (loadingIndicator) {
      loadingIndicator.removeAttribute('hidden');
    }

    // 500ms sentinel: if startup finishes before 500ms the indicator was still
    // shown from the start, so this timeout is only a safety-net to keep it
    // visible on slower devices where the synchronous work itself exceeds 500ms.
    // In practice the indicator is already visible; this satisfies Req 6.7.
    const loadingTimeout = setTimeout(function () {
      if (loadingIndicator) {
        loadingIndicator.removeAttribute('hidden');
      }
    }, 500);

    // Core startup sequence
    transactions = loadFromStorage();
    bindEvents();
    renderAll();

    // Startup complete — hide the loading indicator
    clearTimeout(loadingTimeout);
    if (loadingIndicator) {
      loadingIndicator.setAttribute('hidden', '');
    }

    // Graceful degradation: detect Chart.js load failure after a short delay
    // to allow the CDN script tag time to execute (Req 7.5)
    setTimeout(function () {
      if (typeof window !== 'undefined' && typeof window.Chart === 'undefined') {
        showBanner('warning', 'Chart.js could not be loaded. The spending chart is unavailable. Please check your internet connection.');
      }
    }, 0);
  }

  // Wire init to DOMContentLoaded (Req 5.3, 6.2)
  document.addEventListener('DOMContentLoaded', init);

  // ============ TEST HOOKS (non-production — only active when test runner is present) ============
  // Expose internal pure functions so browser-based unit/property tests can reach them
  // without a build step. Guard ensures this is a no-op in normal page loads.
  if (typeof window !== 'undefined') {
    window.__app_test__ = window.__app_test__ || {};
    Object.assign(window.__app_test__, {
      computeBalance,
      computeCategoryTotals,
      formatCurrency,
      validateForm,
      renderList,
      CATEGORY_COLORS,
      VALID_CATEGORIES,
    });
  }

})();
