const transactions = [
  { id: "1", itemName: "A", amount: 10, category: "Food" }
];
let pendingDeleteId = "1";
let txs = [...transactions];
txs = txs.filter(tx => tx.id !== pendingDeleteId);
console.log(txs);
