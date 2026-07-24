const { JSDOM } = require("jsdom");
const dom = new JSDOM(`<!DOCTYPE html><button class="delete-btn" data-id="123">X</button>`);
const btn = dom.window.document.querySelector('button');
console.log(btn.dataset.id);
