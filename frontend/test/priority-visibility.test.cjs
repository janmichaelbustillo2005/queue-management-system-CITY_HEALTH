const { before, test } = require("node:test");
const assert = require("node:assert/strict");
const swc = require("next/dist/build/swc");
const { loadQueueView } = require("./queue-view-module.cjs");
const { loadQueuePriority } = require("./queue-priority-module.cjs");
before(() => swc.loadBindings());
const text = node => Array.isArray(node) ? node.map(text).join("") : node && typeof node === "object" ? text(node.props?.children) : node == null || typeof node === "boolean" ? "" : String(node);
test("staff badges use classification flags and retain original scores independently of waiting bonuses", () => {
  const badge = loadQueuePriority().default;
  for (const flag of ["senior", "pwd", "pregnant", "indigenous", "solo_parent"]) {
    const row = { vulnerability_flags: [flag], priority_score: flag === "solo_parent" ? 1 : 4 };
    const rendered = badge({ row });
    assert.equal(text(rendered).trim(), `PRIORITY · ${row.priority_score}`);
    assert.match(rendered.props.className, /text-sm.*font-bold.*text-red-800/);
  }
  const regular = { vulnerability_flags: [], priority_score: 1, effective_priority: 3, status: "waiting" };
  const rendered = badge({ row: regular });
  assert.equal(text(rendered).trim(), "SCORE · 1");
  assert.equal(rendered.props["data-priority-classified"], "false");
  assert.match(rendered.props.title, /Original Priority Score: 1\n[\s\S]*Waiting Time Bonus: \+2\nEffective Priority Score: 3/);
  const multiple = { vulnerability_flags: ["senior", "pwd"], priority_score: 7, effective_priority: 8, status: "waiting" };
  assert.equal(text(badge({ row: multiple })).trim(), "PRIORITY · 7");
  assert.match(badge({ row: multiple }).props.title, /Waiting Time Bonus: \+1/);
  assert.equal(loadQueueView().isPriorityClassified({ priority_score: 9, vulnerability_flags: ["unknown", { type: "cancel_meta" }] }), false);
  assert.equal(text(badge({ row: { priority_score: 0 } })), "—");
  assert.doesNotMatch(badge({ row: { priority_score: 4 } }).props.title, /Effective Priority Score|Waiting Time Bonus/);
});
