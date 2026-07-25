/* js/app.js — Expense & Budget Visualizer */

(function () {
  'use strict';

  // ── Constants ──────────────────────────────────────────────

  const STORAGE_KEY      = 'expense_visualizer_v1';
  const MAX_TRANSACTIONS = 10000;

  const CATEGORY_COLORS = {
    Food:      '#f97316',
    Transport: '#3b82f6',
    Fun:       '#a855f7',
  };

  const CATEGORY_EMOJI = {
    Food: '🍔', Transport: '🚌', Fun: '🎉',
  };

  const VALID_CATEGORIES = ['Food', 'Transport', 'Fun'];

  // ── Cached DOM refs (set in init) ──────────────────────────

  let DOM = {};

  // ── State ──────────────────────────────────────────────────

  let transactions    = [];
  let chartInstance   = null;
  let pendingDeleteId = null;
  let bannerTimer     = null;

  // ── Cached currency formatter ──────────────────────────────

  const currencyFmt = new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', minimumFractionDigits: 0,
  });

  // ── Errors ─────────────────────────────────────────────────

  class StorageError extends Error {
    constructor(message, cause) {
      super(message);
      this.name  = 'StorageError';
      this.cause = cause;
    }
  }

  // ── Helpers ────────────────────────────────────────────────

  /** Remove all children from an element. */
  function clearEl(el) {
    if (typeof el.replaceChildren === 'function') {
      el.replaceChildren();
    } else {
      while (el.firstChild) el.removeChild(el.firstChild);
    }
  }

  /**
   * Create an element with className + optional textContent.
   * @param {string} tag
   * @param {string} [cls]
   * @param {string} [text]
   */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls)  node.className   = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatCurrency(amount) {
    return currencyFmt.format(amount);
  }

  // ── Banner ─────────────────────────────────────────────────

  function showBanner(type, message) {
    const b = DOM.banner;
    if (!b) return;
    b.textContent  = message;
    b.dataset.type = type;
    b.removeAttribute('hidden');
    clearTimeout(bannerTimer);
    if (type !== 'error') {
      bannerTimer = setTimeout(() => b.setAttribute('hidden', ''), 5000);
    }
  }

  // ── Storage ────────────────────────────────────────────────

  function loadFromStorage() {
    let raw;
    try   { raw = localStorage.getItem(STORAGE_KEY); }
    catch { showBanner('warning', 'Storage unavailable. Data will not be saved.'); return []; }

    if (raw === null) return [];

    let parsed;
    try   { parsed = JSON.parse(raw); }
    catch { showBanner('warning', 'Stored data corrupted and has been reset.'); return []; }

    if (!Array.isArray(parsed)) {
      showBanner('warning', 'Stored data was in an unexpected format and has been reset.');
      return [];
    }

    parsed.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (parsed.length > MAX_TRANSACTIONS) {
      parsed = parsed.slice(0, MAX_TRANSACTIONS);
      showBanner('info', `Only the most recent ${MAX_TRANSACTIONS.toLocaleString()} transactions were loaded.`);
    }

    return parsed;
  }

  function writeStorage(txs) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(txs)); }
    catch (e) { throw new StorageError('Failed to write to storage.', e); }
  }

  // ── Validation ─────────────────────────────────────────────

  function validateForm({ itemName, amount, category }) {
    const errors = {};
    const name   = typeof itemName === 'string' ? itemName.trim() : '';

    if (!name)          errors.itemName = 'Item name is required.';
    else if (name.length > 100) errors.itemName = 'Item name must be 100 characters or fewer.';

    if (typeof amount !== 'number' || !isFinite(amount) || amount <= 0)
      errors.amount = 'Amount must be a positive number.';

    if (!VALID_CATEGORIES.includes(category))
      errors.category = 'Please select a category.';

    return { valid: Object.keys(errors).length === 0, errors };
  }

  // ── Transactions ───────────────────────────────────────────

  function generateId() {
    return (typeof crypto?.randomUUID === 'function')
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function mutateWithRollback(mutateFn, onError) {
    const previous = [...transactions];
    mutateFn();
    try {
      writeStorage(transactions);
    } catch {
      transactions = previous;
      onError();
      return false;
    }
    return true;
  }

  function createTransaction(itemName, amount, category) {
    const newTx = {
      id:        generateId(),
      itemName:  itemName.trim(),
      amount:    parseFloat(amount),
      category,
      createdAt: Date.now(),
    };

    const ok = mutateWithRollback(
      () => transactions.unshift(newTx),
      () => showBanner('error', 'Could not save transaction. Please try again.')
    );

    if (ok) renderAll(newTx.id);
    return ok ? newTx : null;
  }

  function deleteTransaction(id) {
    const ok = mutateWithRollback(
      () => { transactions = transactions.filter(tx => String(tx.id) !== String(id)); },
      () => showBanner('error', 'Could not delete transaction. Please try again.')
    );
    if (ok) renderAll();
  }

  // ── Render helpers ─────────────────────────────────────────

  function computeBalance(txs) {
    return txs.reduce((sum, t) => sum + t.amount, 0);
  }

  function computeCategoryTotals(txs) {
    const totals = { Food: 0, Transport: 0, Fun: 0 };
    for (const tx of txs) {
      if (tx.amount > 0 && Object.prototype.hasOwnProperty.call(totals, tx.category))
        totals[tx.category] += tx.amount;
    }
    return totals;
  }

  // ── Render: balance ────────────────────────────────────────

  function renderBalance(txs) {
    if (!DOM.balanceDisplay) return;
    DOM.balanceDisplay.textContent = formatCurrency(computeBalance(txs));
    if (DOM.balanceSub) {
      const n = txs.length;
      DOM.balanceSub.textContent = n === 0
        ? 'No transactions yet'
        : `${n} transaction${n === 1 ? '' : 's'} recorded`;
    }
  }

  // ── Render: transaction list ───────────────────────────────

  function buildTxItem(tx, newId) {
    const li = el('li');
    li.dataset.id = tx.id;

    if (tx.id === newId) {
      li.classList.add('tx-new');
      li.addEventListener('animationend', () => {
        li.classList.replace('tx-new', 'tx-flash');
        li.addEventListener('animationend', () => li.classList.remove('tx-flash'), { once: true });
      }, { once: true });
    }

    const dot = el('span', 'tx-dot');
    dot.style.background = CATEGORY_COLORS[tx.category] || '#94a3b8';
    dot.setAttribute('aria-hidden', 'true');

    const info     = el('div', 'tx-info');
    const nameSpan = el('span', 'tx-name', tx.itemName);
    nameSpan.title = tx.itemName;

    info.append(
      nameSpan,
      el('span', 'tx-amount', formatCurrency(tx.amount)),
      el('span', 'tx-category', `${CATEGORY_EMOJI[tx.category] || ''} ${tx.category}`)
    );

    const deleteBtn = el('button', 'delete-btn', '✕');
    deleteBtn.type  = 'button';
    deleteBtn.setAttribute('data-id', tx.id);
    deleteBtn.setAttribute('aria-label', `Delete ${tx.itemName}`);

    li.append(dot, info, deleteBtn);
    return li;
  }

  function renderList(txs, newId) {
    const ul = DOM.txList;
    if (!ul) return;

    if (DOM.txCount) DOM.txCount.textContent = txs.length;

    clearEl(ul);

    if (txs.length === 0) {
      const placeholder = el('li', 'tx-list__empty');
      const icon = el('span', 'tx-list__empty-icon', '🪙');
      icon.setAttribute('aria-hidden', 'true');
      placeholder.append(icon, el('span', '', 'No transactions yet. Add one above!'));
      ul.appendChild(placeholder);
      return;
    }

    const frag = document.createDocumentFragment();
    txs.forEach(tx => frag.appendChild(buildTxItem(tx, newId)));
    ul.appendChild(frag);
  }

  // ── Render: chart ──────────────────────────────────────────

  function renderChart(txs) {
    if (typeof window.Chart === 'undefined') {
      showBanner('warning', 'Chart.js failed to load. The spending chart is unavailable.');
      return;
    }

    const totals   = computeCategoryTotals(txs);
    const labels   = VALID_CATEGORIES.filter(c => totals[c] > 0);
    const data     = labels.map(c => totals[c]);
    const bgColors = labels.map(c => CATEGORY_COLORS[c]);

    const { chartCanvas: canvas, chartPlaceholder: placeholder } = DOM;

    if (labels.length === 0) {
      if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
      if (canvas)      canvas.hidden      = true;
      if (placeholder) placeholder.hidden = false;
      renderCategoryTotals(totals, 0);
      return;
    }

    if (placeholder) placeholder.hidden = true;
    if (canvas)      canvas.hidden      = false;

    if (chartInstance) {
      const ds = chartInstance.data.datasets[0];
      chartInstance.data.labels = labels;
      ds.data            = data;
      ds.backgroundColor = bgColors;
      chartInstance.update();
    } else {
      chartInstance = new window.Chart(canvas, {
        type: 'pie',
        data: { labels, datasets: [{ data, backgroundColor: bgColors, borderWidth: 2, borderColor: '#fff', hoverOffset: 8 }] },
        options: {
          plugins: {
            legend: {
              display: true, position: 'bottom',
              labels: { padding: 16, usePointStyle: true, pointStyleWidth: 10, font: { family: "'Inter', sans-serif", size: 12, weight: '500' } },
            },
            tooltip: {
              callbacks: {
                label(ctx) {
                  const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                  const pct   = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                  return ` ${formatCurrency(ctx.parsed)} (${pct}%)`;
                },
              },
            },
          },
        },
      });
    }

    renderCategoryTotals(totals, data.reduce((a, b) => a + b, 0));
  }

  // ── Render: category totals ────────────────────────────────

  function renderCategoryTotals(totals, grandTotal) {
    const container = DOM.categoryTotals;
    if (!container) return;
    clearEl(container);

    VALID_CATEGORIES.forEach(cat => {
      const amount = totals[cat] || 0;
      if (amount <= 0) return;

      const pct    = grandTotal > 0 ? (amount / grandTotal) * 100 : 0;
      const row    = el('div', 'category-row');
      const dot    = el('span', 'category-row__dot');
      dot.style.background = CATEGORY_COLORS[cat];

      const barWrap = el('div', 'category-row__bar-wrap');
      const bar     = el('div', 'category-row__bar');
      bar.style.width      = '0%';
      bar.style.background = CATEGORY_COLORS[cat];
      barWrap.appendChild(bar);

      row.append(
        dot,
        el('span', 'category-row__name', `${CATEGORY_EMOJI[cat]} ${cat}`),
        barWrap,
        el('span', 'category-row__amount', formatCurrency(amount))
      );
      container.appendChild(row);

      requestAnimationFrame(() => requestAnimationFrame(() => {
        bar.style.transition = 'width 600ms cubic-bezier(0.34,1.56,0.64,1)';
        bar.style.width      = pct + '%';
      }));
    });
  }

  // ── Render: master ─────────────────────────────────────────

  function renderAll(newId) {
    renderList(transactions, newId);
    renderBalance(transactions);
    renderChart(transactions);
  }

  // ── Modal ──────────────────────────────────────────────────

  function openModal(txId, txName) {
    pendingDeleteId = txId;
    if (!DOM.modal) return;
    if (DOM.modalMessage) DOM.modalMessage.textContent = `"${txName}" will be permanently removed.`;
    DOM.modal.removeAttribute('hidden');
    DOM.modalCancel?.focus();
  }

  function closeModal() {
    pendingDeleteId = null;
    DOM.modal?.setAttribute('hidden', '');
  }

  // ── Form UX helpers ────────────────────────────────────────

  function setFieldError(inputEl, spanEl, message) {
    inputEl?.classList.add('is-invalid');
    if (spanEl) spanEl.textContent = message;
  }

  function clearFieldError(inputEl, spanEl) {
    inputEl?.classList.remove('is-invalid');
    if (spanEl) spanEl.textContent = '';
  }

  function flashSubmitButton() {
    const btn = DOM.submitBtn;
    if (!btn) return;
    const orig   = btn.innerHTML;
    btn.innerHTML = '✓ Added!';
    btn.disabled  = true;
    setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 1200);
  }

  // ── Events ─────────────────────────────────────────────────

  function bindEvents() {
    // Form submit
    DOM.form?.addEventListener('submit', e => {
      e.preventDefault();

      const itemName = DOM.itemName.value;
      const amount   = parseFloat(DOM.amount.value.replace(/\./g, '').replace(/,/g, '.'));
      const category = DOM.category.value;

      clearFieldError(DOM.itemName, DOM.itemNameError);
      clearFieldError(DOM.amount,   DOM.amountError);
      clearFieldError(DOM.category, DOM.categoryError);

      const { valid, errors } = validateForm({ itemName, amount, category });

      if (!valid) {
        if (errors.itemName) setFieldError(DOM.itemName, DOM.itemNameError, errors.itemName);
        if (errors.amount)   setFieldError(DOM.amount,   DOM.amountError,   errors.amount);
        if (errors.category) setFieldError(DOM.category, DOM.categoryError, errors.category);
        (errors.itemName ? DOM.itemName : errors.amount ? DOM.amount : DOM.category).focus();
        return;
      }

      if (!createTransaction(itemName, amount, category)) return;
      flashSubmitButton();
      DOM.form.reset();
      DOM.itemName.focus();
    });

    // Live clear-error on input/change
    DOM.itemName?.addEventListener('input',  () => clearFieldError(DOM.itemName, DOM.itemNameError));
    DOM.amount?.addEventListener('input', function() {
      let val = this.value.replace(/\D/g, '');
      if (val !== '') {
        this.value = parseInt(val, 10).toLocaleString('id-ID');
      } else {
        this.value = '';
      }
      clearFieldError(DOM.amount, DOM.amountError);
    });
    DOM.category?.addEventListener('change', () => clearFieldError(DOM.category, DOM.categoryError));

    // Delegated delete
    DOM.txList?.addEventListener('click', e => {
      const btn = e.target.closest('.delete-btn[data-id]');
      if (!btn) return;
      const txId = btn.getAttribute('data-id');
      const tx = transactions.find(t => String(t.id) === txId);
      if (tx) openModal(tx.id, tx.itemName);
    });

    // Modal confirm
    DOM.modalConfirm?.addEventListener('click', () => {
      if (pendingDeleteId) deleteTransaction(pendingDeleteId);
      closeModal();
    });
    DOM.modalCancel?.addEventListener('click', closeModal);

    // Welcome modal
    const closeWelcome = () => DOM.welcomeModal?.setAttribute('hidden', '');
    DOM.welcomeClose?.addEventListener('click', closeWelcome);
    DOM.welcomeModal?.querySelector('.modal__backdrop')
      ?.addEventListener('click', closeWelcome);

    // Theme toggle
    const applyTheme = (dark) => {
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
      if (DOM.themeToggle) {
        DOM.themeToggle.querySelector('.theme-toggle__icon').textContent = dark ? '☀️' : '🌙';
        DOM.themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
        DOM.themeToggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
      }
      localStorage.setItem('theme', dark ? 'dark' : 'light');
    };

    // Restore saved preference, fall back to system default, then dark
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(savedTheme !== null ? savedTheme === 'dark' : prefersDark ?? true);

    DOM.themeToggle?.addEventListener('click', () => {
      applyTheme(!document.documentElement.classList.contains('dark'));
    });
    DOM.modal?.querySelector('.modal__backdrop')?.addEventListener('click', closeModal);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && DOM.modal && !DOM.modal.hidden) closeModal();
    });
  }

  // ── Init ───────────────────────────────────────────────────

  function init() {
    // Cache all DOM refs once
    DOM = {
      banner:           document.getElementById('banner'),
      balanceDisplay:   document.getElementById('balance-display'),
      balanceSub:       document.getElementById('balance-sub'),
      form:             document.getElementById('transaction-form'),
      itemName:         document.getElementById('item-name'),
      itemNameError:    document.getElementById('item-name-error'),
      amount:           document.getElementById('amount'),
      amountError:      document.getElementById('amount-error'),
      category:         document.getElementById('category'),
      categoryError:    document.getElementById('category-error'),
      submitBtn:        document.getElementById('submit-btn'),
      txList:           document.getElementById('transaction-list'),
      txCount:          document.getElementById('tx-count'),
      chartCanvas:      document.getElementById('spending-chart'),
      chartPlaceholder: document.getElementById('chart-placeholder'),
      categoryTotals:   document.getElementById('category-totals'),
      modal:            document.getElementById('confirm-modal'),
      modalMessage:     document.getElementById('modal-message'),
      modalConfirm:     document.getElementById('modal-confirm'),
      modalCancel:      document.getElementById('modal-cancel'),
      welcomeModal:     document.getElementById('welcome-modal'),
      welcomeClose:     document.getElementById('welcome-close'),
      themeToggle:      document.getElementById('theme-toggle'),
    };

    transactions = loadFromStorage();
    bindEvents();
    renderAll();

    setTimeout(() => {
      if (typeof window.Chart === 'undefined')
        showBanner('warning', 'Chart.js could not be loaded. Please check your internet connection.');
    }, 0);

    // Show welcome popup on every visit
    setTimeout(() => DOM.welcomeModal?.removeAttribute('hidden'), 300);
  }

  document.addEventListener('DOMContentLoaded', init);

  // ── Test hooks ─────────────────────────────────────────────

  if (typeof window !== 'undefined') {
    window.__app_test__ = Object.assign(window.__app_test__ || {}, {
      computeBalance, computeCategoryTotals, formatCurrency,
      validateForm, renderList, CATEGORY_COLORS, VALID_CATEGORIES,
    });
  }

})();
