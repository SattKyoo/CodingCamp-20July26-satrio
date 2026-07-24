const { JSDOM } = require("jsdom");
const fs = require("fs");
const html = fs.readFileSync("index.html", "utf-8");
const js = fs.readFileSync("js/app.js", "utf-8");
const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", resources: "usable" });
dom.window.eval(js);
setTimeout(() => {
  const doc = dom.window.document;
  // Create transaction
  doc.getElementById('item-name').value = "Test";
  doc.getElementById('amount').value = "100";
  doc.getElementById('category').value = "Food";
  doc.getElementById('transaction-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true, bubbles: true }));

  // Check if it's there
  const list = doc.getElementById('transaction-list');
  console.log("Items before delete:", list.children.length);
  
  // Try to delete it
  const delBtn = list.querySelector('.delete-btn');
  if (delBtn) {
    delBtn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    console.log("Modal hidden after click X:", doc.getElementById('confirm-modal').hasAttribute('hidden'));
    
    // Click confirm
    doc.getElementById('modal-confirm').dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    console.log("Items after confirm:", doc.getElementById('transaction-list').children.length);
  } else {
    console.log("No delete button found!");
  }
}, 500);
