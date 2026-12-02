const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHarness } = require("./helpers/queueHarness");
const protectedKeys = /"(?:id_num|vulnerability_flags|priority_score|effective_priority|birthdate|sex|residency|mobile_number|philhealth_id)":/;
test("public serving classification is a boolean based on known flags, never scores; terminal states clear it", async () => {
  const h = createHarness();
  await h.initialize();
  const now = new Date(h.clock.now).toISOString();
  const cases = [
    [[], 3, false], [["solo_parent"], 1, true], [["senior", "pwd"], 7, true],
    [["pregnant"], 3, true], [["indigenous"], 2, true], [["unknown", { type: "cancel_meta" }], 9, false]
  ];
  for (const [flags, score, expected] of cases) {
    h.database.patients = [
      { id: 1, id_num: "SYNTHETIC PRIVATE NAME", queue_number: "GP-001", service_type: "consultation", status: "serving",
        created_at: now, called_at: now, counter_id: "Doctor 1", priority_score: score, vulnerability_flags: flags },
      { id: 2, queue_number: "GP-002", service_type: "consultation", status: "serving", created_at: now, called_at: now,
        counter_id: "Doctor 2", priority_score: 1, vulnerability_flags: [] }
    ];
    const response = await h.request("GET", "/display", {}, null);
    assert.equal(response.status, 200);
    assert.equal(response.body.all_serving.find(row => row.id === 1).is_priority, expected);
    assert.equal(response.body.all_serving.find(row => row.id === 2).is_priority, false);
    assert.equal(response.body.now_serving.is_priority, expected);
    const servingJson = JSON.stringify(response.body.all_serving);
    assert.doesNotMatch(servingJson, protectedKeys);
    assert.ok(!servingJson.includes("SYNTHETIC PRIVATE NAME"));
    for (const status of ["completed", "cancelled", "waiting"]) {
      h.database.patients[0].status = status;
      const next = (await h.request("GET", "/display", {}, null)).body;
      assert.ok(!next.all_serving.some(row => row.id === 1), status);
      assert.equal(next.all_serving[0].is_priority, false, "other doctor's classification remains independent");
    }
  }
});
