import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createClient } from "@libsql/client";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";

mkdirSync("data", { recursive: true });

test("production refuses public demo bypass", async () => {
  const child = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, NODE_ENV: "production", DEMO_MODE: "true" },
    stdio: "pipe",
  });
  let stderr = "";
  child.stderr.on("data", (data) => {
    stderr += data;
  });
  const code = await new Promise((resolve) => child.on("exit", resolve));
  assert.notEqual(code, 0);
  assert.match(stderr, /DEMO_MODE must be disabled in production/);
});

test("production uses configured DB, seeds no demo content and issues Secure cookies", async () => {
  const file = resolve(`data/production-test-${randomUUID()}.db`);
  const runtimeDirectory = resolve(mkdtempSync("data/runtime-test-"));
  const client = createClient({ url: `file:${file}` });
  // Layero fullstack serves dist from S3. The backend may not contain dist at all.
  const child = spawn(process.execPath, [resolve("server.js")], {
    cwd: runtimeDirectory,
    env: {
      ...process.env,
      NODE_ENV: "production",
      DEMO_MODE: "false",
      DATABASE_URL: `file:${file}`,
      DATABASE_AUTH_TOKEN: "",
      VK_TOKEN: "test-only",
      PORT: "3202",
    },
    stdio: "pipe",
  });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (b) => {
        if (String(b).includes("BEE Admin API")) resolve();
      });
      child.on("exit", (code) =>
        reject(new Error(`Production server exited: ${code}`)),
      );
      setTimeout(() => reject(new Error("Startup timeout")), 10000).unref();
    });
    const health = await fetch("http://127.0.0.1:3202/api/health").then((r) =>
      r.json(),
    );
    assert.equal(health.demo, false);
    const rootProbe = await fetch("http://127.0.0.1:3202/");
    assert.equal(
      rootProbe.status,
      200,
      "backend readiness must not depend on the frontend dist directory",
    );
    assert.equal((await rootProbe.json()).service, "bee-admin-api");
    const bypass = await fetch("http://127.0.0.1:3202/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(bypass.status, 404);
    assert.equal(
      (await client.execute("SELECT * FROM panel_topics")).rows.length,
      0,
    );
    assert.equal(
      (await client.execute("SELECT * FROM panel_categories")).rows.length,
      0,
    );
    const admins = (await client.execute("SELECT * FROM panel_admins")).rows;
    assert.equal(admins.length, 1);
    assert.equal(admins[0].vk_username, "kalashnikov3002");
    const id = randomUUID();
    const hash = createHash("sha256").update(`${id}:123456`).digest("hex");
    await client.execute({
      sql: "INSERT INTO panel_challenges(id,username,code_hash,expires_at) VALUES(?,?,?,?)",
      args: [id, "kalashnikov3002", hash, Date.now() + 60000],
    });
    const login = await fetch("http://127.0.0.1:3202/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: id, code: "123456" }),
    });
    assert.equal(login.status, 200);
    assert.match(login.headers.get("set-cookie"), /HttpOnly/);
    assert.match(login.headers.get("set-cookie"), /Secure/);
    assert.match(login.headers.get("set-cookie"), /SameSite=Strict/);
  } finally {
    if (child.exitCode === null) {
      const ended = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      await ended;
    }
    client.close();
    rmSync(runtimeDirectory, { recursive: true, force: true });
    for (const suffix of ["", "-shm", "-wal"])
      rmSync(file + suffix, { force: true });
  }
});
