import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";

const file = `data/vk-test-${randomUUID()}.db`;
process.env.DEMO_MODE = "true";
process.env.DEMO_DB_PATH = file;
process.env.VK_TOKEN = "test-token-not-a-real-credential";
const { db, migrate, query, one, OWNER } = await import("../server/db.js");
const { startLogin, verifyCode } = await import("../server/auth.js");
const originalFetch = globalThis.fetch;
let calls = [],
  deliveryError = false,
  identity = 12345,
  code;

before(async () => {
  await migrate();
  globalThis.fetch = async (url, options) => {
    assert.equal(new URL(url).host, "api.vk.com");
    assert.equal(options.method, "POST");
    const params = Object.fromEntries(options.body.entries());
    assert.equal(params.access_token, "test-token-not-a-real-credential");
    calls.push({ method: new URL(url).pathname.split("/").at(-1), params });
    if (url.endsWith("/users.get"))
      return {
        ok: true,
        json: async () => ({
          response: [{ id: identity, first_name: "Owner", last_name: "Test" }],
        }),
      };
    if (url.endsWith("/messages.send")) {
      if (deliveryError)
        return {
          ok: true,
          json: async () => ({
            error: { error_code: 901, error_msg: "Messages disabled" },
          }),
        };
      assert.equal(params.user_id, String(identity));
      code = params.message.match(/Код входа: (\d{6})/)[1];
      assert.match(code, /^[1-9]\d{5}$/);
      return { ok: true, json: async () => ({ response: 1 }) };
    }
    throw new Error("Unexpected VK method");
  };
});
after(() => {
  globalThis.fetch = originalFetch;
  db.close();
  for (const suffix of ["", "-shm", "-wal"])
    rmSync(file + suffix, { force: true });
});

test("unknown and blocked users never trigger VK calls", async () => {
  calls = [];
  assert.match(await startLogin("nonexistent_user"), /^[a-f0-9-]{36}$/);
  await query("INSERT INTO panel_admins(vk_username,active) VALUES(?,0)", [
    "blocked_user",
  ]);
  await startLogin("blocked_user");
  assert.equal(calls.length, 0);
});
test("login resolves VK ID, sends a six-digit code privately and stores only its hash", async () => {
  calls = [];
  const challenge = await startLogin(OWNER);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["users.get", "messages.send"],
  );
  const stored = await one("SELECT * FROM panel_challenges WHERE id=?", [
    challenge,
  ]);
  assert.equal(stored.username, OWNER);
  assert.equal(stored.code_hash.length, 64);
  assert.notEqual(stored.code_hash, code);
  const account = await one(
    "SELECT vk_id FROM panel_admins WHERE vk_username=?",
    [OWNER],
  );
  assert.equal(account.vk_id, String(identity));
  const count = calls.length;
  assert.equal(
    await startLogin(OWNER),
    challenge,
    "cooldown reuses a valid challenge without another message",
  );
  assert.equal(calls.length, count);
  assert.equal(await verifyCode(challenge, code), OWNER);
  assert.equal(await verifyCode(challenge, code), null);
});
test("delivery failure removes challenge and does not permit login", async () => {
  deliveryError = true;
  await assert.rejects(startLogin(OWNER), /VK API error 901/);
  assert.equal(
    await one("SELECT id FROM panel_challenges WHERE username=?", [OWNER]),
    undefined,
  );
  deliveryError = false;
});
test("a changed VK ID cannot take over an already-bound username", async () => {
  identity = 98765;
  calls = [];
  await assert.rejects(startLogin(OWNER), /identity mismatch/);
  assert.equal(
    calls.some((c) => c.method === "messages.send"),
    false,
  );
});
