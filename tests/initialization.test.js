import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createInitialization,
  initializationFailure,
} from "../server/initialization.js";
import { databaseFetch } from "../server/database-fetch.js";

const quiet = { log() {}, error() {} };

test("slow initialization stays pending, starts only once and becomes ready after completion", async () => {
  let finish,
    calls = 0;
  const gate = new Promise((resolve) => {
    finish = resolve;
  });
  const initialization = createInitialization({
    initialize: async () => {
      calls++;
      await gate;
    },
    logger: quiet,
  });
  const pending = initialization.start();
  assert.equal(initialization.ready, false);
  assert.equal(initialization.start(), pending);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish();
  assert.equal(await pending, true);
  assert.equal(initialization.ready, true);
  assert.equal(await initialization.start(), true);
  assert.equal(calls, 1);
  initialization.stop();
});

test("failed initialization retries serially and can recover without restarting HTTP", async () => {
  let calls = 0,
    active = 0,
    maxActive = 0,
    ready;
  const recovered = new Promise((resolve) => {
    ready = resolve;
  });
  const initialization = createInitialization({
    initialize: async () => {
      calls++;
      active++;
      maxActive = Math.max(maxActive, active);
      try {
        if (calls === 1)
          throw Object.assign(new Error("private token"), {
            code: "ECONNREFUSED",
          });
      } finally {
        active--;
      }
    },
    onReady: ready,
    logger: quiet,
    retryDelayMs: 10,
  });
  assert.equal(await initialization.start(), false);
  assert.equal(initialization.snapshot().status, "failed");
  let timeout;
  try {
    await Promise.race([
      recovered,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Retry timeout")), 1000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
    initialization.stop();
  }
  assert.equal(calls, 2);
  assert.equal(maxActive, 1);
  assert.equal(initialization.ready, true);
});

test("provider details and nested causes are sanitized without exposing raw error text", async () => {
  const logs = [];
  const error = Object.assign(
    new Error("SQL contained secret-value https://private.invalid"),
    {
      code: "SERVER_ERROR",
      cause: Object.assign(new Error("private provider body"), {
        code: "ECONNREFUSED",
      }),
    },
  );
  const initialization = createInitialization({
    initialize: async () => {
      throw error;
    },
    retryDelayMs: 0,
    logger: { log: (s) => logs.push(s), error: (s) => logs.push(s) },
  });
  assert.equal(await initialization.start(), false);
  assert.equal(initialization.snapshot().errorCode, "SERVER_ERROR");
  assert.deepEqual(initializationFailure(error).codes, [
    "SERVER_ERROR",
    "ECONNREFUSED",
  ]);
  assert.ok(logs.join(" ").includes("ECONNREFUSED"));
  for (const value of [
    "secret-value",
    "private.invalid",
    "private provider body",
  ])
    assert.ok(
      !JSON.stringify({ logs, state: initialization.snapshot() }).includes(
        value,
      ),
    );
  initialization.stop();
});

test("remote fetch receives a timeout signal and honors a caller cancellation", async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let observedSignal;
  globalThis.fetch = async (_input, options) => {
    observedSignal = options.signal;
    return { ok: true };
  };
  try {
    await databaseFetch("https://test.invalid", { signal: controller.signal });
    assert.ok(observedSignal instanceof AbortSignal);
    assert.equal(observedSignal.aborted, false);
    controller.abort();
    assert.equal(observedSignal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
