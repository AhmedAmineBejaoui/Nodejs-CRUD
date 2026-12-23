const { test } = require("node:test");
const assert = require("node:assert/strict");
const { customerInput, searchInput } = require("../customerInput");

test("customer fields preserve ordinary URL-encoded form values", () => {
  const body = {
    firstName: "Jane", lastName: "Doe", email: "jane@example.test",
    phoneNumber: "00123", age: "21", country: "Tunisia", gender: "Female",
  };
  assert.deepEqual(customerInput(body), body);
  assert.deepEqual(customerInput({ age: "", firstName: "Jane" }), { age: "", firstName: "Jane" });
});

test("customer fields omit operators, identifiers and server-controlled metadata", () => {
  const body = {
    firstName: "Jane", _id: "not-editable", createdAt: "not-editable",
    updatedAt: "not-editable", __v: "0", $set: { firstName: "other" },
  };
  assert.deepEqual(customerInput(body), { firstName: "Jane" });
  assert.equal(customerInput({ $unset: { firstName: 1 } }), null);
});

test("customer fields reject nested, repeated or missing values", () => {
  for (const body of [undefined, null, "", [], {}, {firstName: ["a", "b"]},
    {firstName: { nested: "value" }}, {age: null}, {age: 21}]) {
    assert.equal(customerInput(body), null);
  }
});

test("customer field selection ignores inherited properties", () => {
  const body = Object.assign(Object.create({ firstName: "inherited" }), { lastName: "Doe" });
  assert.deepEqual(customerInput(body), { lastName: "Doe" });
});

test("search preserves normal text and treats missing or blank input as empty", () => {
  assert.equal(searchInput("  Jane Doe  "), "Jane Doe");
  assert.equal(searchInput(undefined), "");
  assert.equal(searchInput("   "), "");
  assert.equal(searchInput("x".repeat(256)), "x".repeat(256));
});

test("search rejects repeated, nested, null and oversized inputs", () => {
  for (const input of [["Jane", "Doe"], { nested: "Jane" }, null, 12, "x".repeat(257)]) {
    assert.equal(searchInput(input), null);
  }
});
