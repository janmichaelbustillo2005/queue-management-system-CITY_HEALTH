const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../components/PatientQueueTable.js"), "utf8");

test("Front Desk Patient Management reserves separate width for Priority and Status", () => {
  const declaration = source.match(/const COLUMN_WIDTHS = \[([^\]]+)\]/u);
  assert.ok(declaration, "the table column sizing is explicit");
  const widths = [...declaration[1].matchAll(/(\d+(?:\.\d+)?)%/gu)].map(match => Number(match[1]));
  assert.equal(widths.length, 8);
  assert.equal(widths.reduce((total, width) => total + width, 0), 100);
  assert.equal(widths[4], 18, "Priority gets the inspected wider column");
  assert.ok(widths[5] >= 8, "Status retains its own readable width");

  const table = source.match(/<thead>([\s\S]*?)<\/thead>/u)?.[1] || "";
  const labels = [...table.matchAll(/<th\b[\s\S]*?>([\s\S]*?)<\/th>/gu)]
    .map(match => match[1].replace(/<[^>]*>/gu, " ").replace(/\s+/gu, " ").trim());
  assert.equal(labels.length, 8);
  assert.match(labels[4], /^Priority\b/u);
  assert.match(labels[5], /^Status\b/u);
  assert.match(source, /table-fixed min-w-\[820px\]/u);
  assert.match(source, /overflow-x-auto/u);
});
