# Requirements Document

## Introduction

The Expense & Budget Visualizer is a mobile-friendly web application built with HTML, CSS, and Vanilla JavaScript. It enables users to track daily spending by recording transactions with a name, amount, and category. The app displays the total balance, a scrollable transaction history, and a pie chart showing spending distribution by category. All data is persisted in the browser's Local Storage — no server or sign-up required. The app must work as a standalone webpage and as a browser extension in Chrome, Firefox, Edge, and Safari.

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single expense record consisting of an Item Name, Amount, and Category.
- **Item_Name**: A short text label identifying what was purchased or spent on.
- **Amount**: A positive numeric value representing the cost of a transaction, stored in the user's local currency.
- **Category**: One of three predefined expense types — Food, Transport, or Fun.
- **Transaction_List**: The scrollable UI region that displays all recorded transactions.
- **Balance_Display**: The UI element at the top of the App that shows the running total of all transaction amounts.
- **Chart**: The pie chart that visualizes spending distribution by Category.
- **Input_Form**: The UI form containing fields for Item_Name, Amount, and Category, plus a submit button.
- **Storage**: The browser's Local Storage API used to persist Transaction data client-side.
- **Validator**: The client-side logic that checks Input_Form fields before a Transaction is saved.

---

## Requirements

### Requirement 1: Transaction Input

**User Story:** As a user, I want to fill in a form with item name, amount, and category, so that I can record a new expense quickly.

#### Acceptance Criteria

1. THE Input_Form SHALL display three fields: Item_Name (text), Amount (number), and Category (select with options Food, Transport, Fun).
2. THE Input_Form SHALL display a submit button labelled "Add Transaction".
3. WHEN the user submits the Input_Form with all fields filled and a valid positive Amount, THE App SHALL create a new Transaction and add it to the Transaction_List.
4. IF the user submits the Input_Form with any field empty, THEN THE Validator SHALL prevent submission and display an inline error message identifying the missing field(s).
5. IF the user submits the Input_Form with an Amount that is not a positive number, THEN THE Validator SHALL prevent submission and display an inline error message stating the Amount must be a positive number.
6. WHEN a Transaction is successfully added, THE Input_Form SHALL clear all field values (including resetting the Category select to its default unselected/placeholder state) and return focus to the Item_Name field.
7. THE Item_Name field SHALL accept a maximum of 100 characters.
8. WHEN the user submits the Input_Form, THE App SHALL complete Transaction creation within 500ms.
9. IF the user enters an Item_Name exceeding 100 characters, THEN THE Validator SHALL prevent submission and display an inline error message stating the Item_Name must be 100 characters or fewer.

---

### Requirement 2: Transaction List

**User Story:** As a user, I want to see a scrollable list of all my transactions, so that I can review my spending history.

#### Acceptance Criteria

1. THE Transaction_List SHALL display all stored Transactions in reverse chronological order (most recent first).
2. THE Transaction_List SHALL display the Item_Name, Amount (formatted as a currency value with 2 decimal places), and Category for each Transaction.
3. WHEN the Transaction_List contains more items than fit in the visible area, THE Transaction_List SHALL be independently scrollable without scrolling the rest of the page.
4. THE Transaction_List SHALL display a delete button for each Transaction.
5. WHEN the user clicks the delete button for a Transaction, THE App SHALL remove that Transaction from the Transaction_List and from Storage.
6. WHEN the Transaction_List contains no Transactions, THE Transaction_List SHALL display a placeholder message "No transactions yet."
7. IF deletion from Storage fails, THEN THE App SHALL display an error message and retain the Transaction in the Transaction_List.

---

### Requirement 3: Total Balance Display

**User Story:** As a user, I want to see my total spending amount at the top of the screen, so that I always know how much I have spent overall.

#### Acceptance Criteria

1. THE Balance_Display SHALL show the sum of the Amount values of all Transactions, formatted to two decimal places with a currency symbol prepended to the displayed amount.
2. WHEN a Transaction is added, THE Balance_Display SHALL update its displayed value within 100ms to reflect the new total.
3. WHEN a Transaction is deleted, THE Balance_Display SHALL update its displayed value within 100ms to reflect the revised total.
4. WHEN no Transactions exist, THE Balance_Display SHALL display "$0.00".
5. IF the balance computation fails, THEN THE Balance_Display SHALL retain the last successfully computed value and display an error indicator.

---

### Requirement 4: Category Spending Chart

**User Story:** As a user, I want to see a pie chart of my spending by category, so that I can understand where my money is going at a glance.

#### Acceptance Criteria

1. THE Chart SHALL render as a pie chart where each slice is sized proportionally to the sum of Transaction Amounts for each Category that has at least one Transaction.
2. THE Chart SHALL assign a distinct colour to each of the three Categories (Food, Transport, Fun), and each Category's assigned colour SHALL remain the same across all page loads and updates.
3. WHEN a Transaction is added or deleted, THE Chart SHALL update within 100ms to reflect the current spending distribution.
4. WHEN all Transactions are deleted, THE Chart SHALL display a placeholder state indicating no data is available AND THE legend SHALL be cleared of all Category entries.
5. THE Chart legend SHALL include exactly one entry per Category currently represented in the chart, identifying each Category by name and colour.
6. IF any Transaction has an Amount of zero or less, THE Chart SHALL exclude that Transaction from the spending distribution calculation.

---

### Requirement 5: Data Persistence

**User Story:** As a user, I want my transactions to be saved between browser sessions, so that I do not lose my spending history when I close or refresh the page.

#### Acceptance Criteria

1. WHEN a Transaction is created, THE App SHALL write the updated Transaction collection to Storage before the App confirms success to the user.
2. WHEN a Transaction is deleted, THE App SHALL write the updated Transaction collection to Storage before removing the item from the Transaction_List.
3. WHEN the App initialises, THE App SHALL read all Transactions from Storage and populate the Transaction_List, Balance_Display, and Chart before the page is interactive.
4. IF Storage is unavailable or returns a parse error on initialisation, THEN THE App SHALL display a non-blocking warning banner and continue operating with an empty Transaction collection.
5. IF a write to Storage fails during Transaction creation or deletion, THEN THE App SHALL display an error message and leave the Transaction_List unchanged.
6. WHEN the App initialises and Storage contains more than 10,000 Transactions, THE App SHALL load only the most recent 10,000 Transactions and display a non-blocking warning that older entries were truncated.

---

### Requirement 6: Responsive Layout and Performance

**User Story:** As a user, I want the app to work well on both mobile and desktop screens with no lag, so that I can use it comfortably on any device.

#### Acceptance Criteria

1. THE App SHALL render correctly and all interactive elements SHALL be reachable with no content clipped or overflowing on viewport widths from 320px to 1920px without horizontal scrolling.
2. THE App SHALL load and display its initial state (Transaction_List, balance summary, and chart are visible and interactive) within 2 seconds on a standard broadband connection (≥ 10 Mbps).
3. WHILE a user is interacting with the Input_Form or Transaction_List, THE App SHALL maintain a response time (measured from user action — click or keypress — to visible DOM change) of under 100ms for all UI updates (add, delete, chart refresh, balance update).
4. THE App SHALL include a single CSS file at `css/styles.css` and a single JavaScript file at `js/app.js`; no other external stylesheets or scripts SHALL be loaded at runtime (Chart.js CDN is the only permitted exception).
5. THE App SHALL use semantic HTML elements; interactive elements SHALL have associated labels; heading hierarchy SHALL be logical; text contrast ratio SHALL be at least 4.5:1 for normal text and 3:1 for large text.
6. WHEN the viewport width is 768px or less, THE App layout SHALL stack to a single column.
7. WHILE the App is loading beyond 500ms, THE App SHALL display a visible loading indicator until the initial state is ready.

---

### Requirement 7: Browser and Extension Compatibility

**User Story:** As a user, I want the app to work in all modern browsers and optionally as a browser extension, so that I can access it wherever I prefer.

#### Acceptance Criteria

1. THE App SHALL function without errors (no uncaught JavaScript exceptions, no failed API requests, and no broken UI elements) in the latest stable releases of Chrome, Firefox, Edge, and Safari.
2. THE App SHALL use only Web APIs available natively in the browsers listed in criterion 1, with no build step required (meaning HTML, CSS, and JS files are served as-is without compilation, bundling, or polyfilling).
3. WHERE the App is packaged as a browser extension, THE App SHALL comply with the Manifest V3 extension standard (meaning the extension loads without validation errors on the browser's extension management page) so that it can be loaded as an unpacked extension in Chrome and Edge.
4. WHERE the App is packaged as a browser extension, THE manifest.json SHALL declare no more than 5 permissions to minimise the extension's privilege surface.
5. IF a Web API used by the App is unavailable in the user's browser at runtime, THEN THE App SHALL detect this, display a non-blocking warning identifying the unavailable feature, and continue operating with reduced functionality.
