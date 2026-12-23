// Opt-in HTTP/DB smoke test. It only connects to an isolated, local MongoDB.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { createServer } = require("node:net");
const path = require("node:path");

async function unusedLocalPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

function waitForStartup(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => finish(new Error("App startup timed out")), 20000);
    function finish(error) {
      clearTimeout(timer);
      child.stdout.off("data", onOutput);
      child.off("error", finish);
      child.off("exit", onExit);
      error ? reject(error) : resolve();
    }
    function onOutput(chunk) {
      output = (output + chunk.toString()).slice(-2000);
      if (output.includes("Server running at:")) finish();
    }
    function onExit(code) { finish(new Error("App exited before startup with code " + code)); }
    child.stdout.on("data", onOutput);
    child.once("error", finish);
    child.once("exit", onExit);
  });
}

test("customer HTTP form validation with a fresh local database", {
  skip: process.env.RUN_MONGODB_TEST !== "1",
  timeout: 60000,
}, async () => {
  const mongoose = require("mongoose");
  const dbName = "crud_security_test_" + randomUUID().replaceAll("-", "");
  const uri = "mongodb://127.0.0.1:27017/" + dbName;
  const db = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10000 }).asPromise();
  let child;
  try {
    const port = await unusedLocalPort();
    child = spawn(process.execPath, ["app.js"], {
      cwd: path.resolve(__dirname, ".."),
      env: { ...process.env, NODE_ENV: "test", PORT: String(port), MONGODB_URI: uri },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stderr.resume();
    await waitForStartup(child);
    child.stdout.resume();

    const base = "http://127.0.0.1:" + port;
    const form = (route, fields, method = "POST") => fetch(base + route, {
      method, redirect: "manual", body: new URLSearchParams(fields),
      signal: AbortSignal.timeout(8000),
    });
    const customers = db.collection("customers");
    const created = await form("/user/add.html", {
      firstName: "Demo", lastName: "Customer", age: "21", _id: "not-a-valid-id",
      createdAt: "2000-01-01",
    });
    assert.equal(created.status, 302);
    const saved = await customers.findOne({ firstName: "Demo" });
    assert.ok(saved);
    assert.equal(saved.age, 21);
    assert.notEqual(saved.createdAt.toISOString(), "2000-01-01T00:00:00.000Z");

    const invalid = await form("/user/add.html", [["firstName", "a"], ["firstName", "b"]]);
    assert.equal(invalid.status, 400);
    assert.equal(await customers.countDocuments(), 1);

    const updated = await form("/edit/" + saved._id, {
      firstName: "Updated", "$unset[lastName]": "1", createdAt: "2000-01-01",
    }, "PUT");
    assert.equal(updated.status, 302);
    const after = await customers.findOne({ _id: saved._id });
    assert.equal(after.firstName, "Updated");
    assert.equal(after.lastName, "Customer");
    assert.equal(after.createdAt.toISOString(), saved.createdAt.toISOString());

    const invalidSearch = await form("/search", [["searchText", "a"], ["searchText", "b"]]);
    assert.equal(invalidSearch.status, 400);
    const oversizedSearch = await form("/search", { searchText: "x".repeat(257) });
    assert.equal(oversizedSearch.status, 400);
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once("close", resolve));
      child.kill();
      await exited;
    }
    try {
      await db.dropDatabase();
    } finally {
      await db.close();
    }
  }
});
