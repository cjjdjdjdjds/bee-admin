import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createClient } from "@libsql/client";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";

// A small Hrana HTTP test double, backed by real SQLite. This exercises the
// remote web client branch rather than treating local SQLite startup as proof
// that a deployment survives a slow/unavailable remote database.
function decode(value) {
  if (value.type === "null") return null;
  if (value.type === "integer") return Number(value.value);
  if (value.type === "blob") return Buffer.from(value.base64, "base64");
  return value.value;
}
function encode(value) {
  if (value === null) return { type: "null" };
  if (typeof value === "number")
    return Number.isInteger(value)
      ? { type: "integer", value: String(value) }
      : { type: "float", value };
  if (typeof value === "bigint")
    return { type: "integer", value: String(value) };
  if (typeof value === "string") return { type: "text", value };
  return { type: "blob", base64: Buffer.from(value).toString("base64") };
}

test(
  "remote DB stall/failure never blocks liveness, APIs stay 503, and retry recovers readiness",
  { timeout: 20000 },
  async () => {
    mkdirSync("data", { recursive: true });
    const directory = resolve(mkdtempSync("data/remote-startup-"));
    const database = createClient({ url: `file:${directory}/provider.db` });
    let mode = "hold",
      requests = 0,
      held = [],
      stdout = "",
      stderr = "";
    const provider = createServer(async (req, res) => {
      requests++;
      if (mode === "hold") {
        held.push(res);
        return;
      }
      if (mode === "fail") {
        res.writeHead(503);
        res.end("private-provider-payload");
        return;
      }
      try {
        let raw = "";
        for await (const part of req) raw += part;
        const input = JSON.parse(raw);
        const results = [];
        for (const operation of input.requests) {
          let response;
          if (operation.type === "sequence") {
            await database.executeMultiple(operation.sql);
            response = { type: "sequence" };
          } else if (operation.type === "execute") {
            const statement = operation.stmt;
            const result = await database.execute({
              sql: statement.sql,
              args: (statement.args || []).map(decode),
            });
            response = {
              type: "execute",
              result: {
                cols: result.columns.map((name, index) => ({
                  name,
                  decltype: result.columnTypes[index],
                })),
                rows: result.rows.map((row) =>
                  result.columns.map((_, index) => encode(row[index])),
                ),
                affected_row_count: result.rowsAffected,
                last_insert_rowid:
                  result.lastInsertRowid == null
                    ? null
                    : String(result.lastInsertRowid),
              },
            };
          } else if (operation.type === "close") response = { type: "close" };
          else
            throw new Error(
              `Unhandled test protocol operation ${operation.type}`,
            );
          results.push({ type: "ok", response });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ baton: null, base_url: null, results }));
      } catch {
        res.writeHead(500);
        res.end("Mock protocol error");
      }
    });
    provider.listen(0, "127.0.0.1");
    await once(provider, "listening");
    const child = spawn(process.execPath, [resolve("server.js")], {
      cwd: directory,
      env: {
        ...process.env,
        DOTENV_CONFIG_PATH: "/dev/null",
        NODE_ENV: "production",
        DEMO_MODE: "true",
        PORT: "3203",
        DATABASE_URL: `http://127.0.0.1:${provider.address().port}`,
        DATABASE_AUTH_TOKEN: "private-db-token",
        VK_TOKEN: "private-vk-token",
      },
      stdio: "pipe",
    });
    child.stdout.on("data", (b) => {
      stdout += b;
    });
    child.stderr.on("data", (b) => {
      stderr += b;
    });
    async function health() {
      return fetch("http://127.0.0.1:3203/api/health");
    }
    try {
      await new Promise((resolveReady, reject) => {
        const timeout = setTimeout(
          () => reject(new Error(`HTTP listener timeout: ${stderr}`)),
          5000,
        );
        child.stdout.on("data", () => {
          if (stdout.includes("HTTP listening")) {
            clearTimeout(timeout);
            resolveReady();
          }
        });
        child.once("exit", (code) => {
          clearTimeout(timeout);
          reject(new Error(`Server exited ${code}: ${stderr}`));
        });
      });
      assert.equal(child.exitCode, null);
      const live = await fetch("http://127.0.0.1:3203/api/live");
      assert.equal(live.status, 200);
      assert.equal((await live.json()).ready, false);
      const root = await fetch("http://127.0.0.1:3203/");
      assert.equal(root.status, 200);
      assert.equal((await root.json()).ready, false);
      const pending = await health();
      assert.equal(pending.status, 503);
      assert.equal((await pending.json()).status, "initializing");
      assert.equal(
        (await fetch("http://127.0.0.1:3203/api/auth/me")).status,
        503,
      );
      // Even malformed/stale session cookies must not force health to query DB.
      assert.equal(
        (
          await fetch("http://127.0.0.1:3203/api/health", {
            headers: { Cookie: "bee_session=stale" },
          })
        ).status,
        503,
      );
      assert.ok(requests >= 1);
      mode = "fail";
      for (const response of held) {
        response.writeHead(503);
        response.end("private-provider-payload");
      }
      held = [];
      // The failure log is emitted only once the in-flight attempt has settled.
      await new Promise((resolveFailed, reject) => {
        if (stderr.includes("Database initialization failed"))
          return resolveFailed();
        const timeout = setTimeout(
          () => reject(new Error("No initialization error log")),
          3000,
        );
        child.stderr.on("data", () => {
          if (stderr.includes("Database initialization failed")) {
            clearTimeout(timeout);
            resolveFailed();
          }
        });
      });
      const failed = await health();
      assert.equal(failed.status, 503);
      assert.equal((await failed.json()).status, "failed");
      assert.equal(child.exitCode, null);
      mode = "success";
      await new Promise((resolveReady, reject) => {
        const timeout = setTimeout(
          () => reject(new Error(`Recovery timeout: ${stdout} ${stderr}`)),
          9000,
        );
        child.stdout.on("data", () => {
          if (stdout.includes("BEE Admin API")) {
            clearTimeout(timeout);
            resolveReady();
          }
        });
      });
      const ready = await health();
      assert.equal(ready.status, 200);
      const result = await ready.json();
      assert.equal(result.ok, true);
      assert.equal(result.demo, false);
      assert.equal(result.attempt, 2);
      assert.equal(
        (
          await fetch("http://127.0.0.1:3203/api/auth/demo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).status,
        404,
      );
      assert.equal(
        (await database.execute("SELECT * FROM panel_topics")).rows.length,
        0,
      );
      assert.equal(
        (await database.execute("SELECT vk_username FROM panel_admins")).rows[0]
          .vk_username,
        "kalashnikov3002",
      );
      for (const secret of [
        "private-provider-payload",
        "private-db-token",
        "private-vk-token",
      ])
        assert.ok(!(stdout + stderr).includes(secret));
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, "exit");
        child.kill("SIGTERM");
        await exited;
      }
      for (const response of held) response.destroy();
      provider.closeAllConnections();
      await new Promise((r) => provider.close(r));
      database.close();
      rmSync(directory, { recursive: true, force: true });
    }
  },
);
