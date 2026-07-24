const { JSDOM } = require("jsdom");
const fs = require("fs");
const html = fs.readFileSync("index.html", "utf-8");
const js = fs.readFileSync("js/app.js", "utf-8");
const tests = [
  "balance.test.js",
  "chart.test.js",
  "storage.test.js",
  "transactions.test.js",
  "validate.test.js"
];

const dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", resources: "usable" });

// Mock crypto
dom.window.crypto = {
  randomUUID: () => '1234-5678-90ab-cdef'
};
// Mock localStorage
dom.window.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

dom.window.eval(js);

setTimeout(() => {
  tests.forEach(testFile => {
    const content = fs.readFileSync("tests/unit/" + testFile, "utf-8");
    try {
      dom.window.eval(content);
    } catch(e) {
      console.error("Error evaluating " + testFile, e);
    }
  });

  const results = dom.window.__test_results__ || [];
  let failures = 0;
  results.forEach(r => {
    if (!r.passed) {
      console.error(`FAIL [${r.suite}] ${r.name}: ${r.detail}`);
      failures++;
    }
  });
  console.log(`Passed: ${results.length - failures}/${results.length}`);
  if (failures > 0) process.exit(1);
}, 500);
