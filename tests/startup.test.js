import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

function run(args, env, cwd = process.cwd()) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env: { ...process.env, DOTENV_CONFIG_PATH: "/dev/null", ...env },
      stdio: "pipe",
    });
    let stdout = "",
      stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Startup test timed out"));
    }, 10000);
    child.stdout.on("data", (b) => {
      stdout += b;
    });
    child.stderr.on("data", (b) => {
      stderr += b;
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolveRun({ code, stdout, stderr });
    });
  });
}

test("npm start entrypoint enables production checks even when NODE_ENV was not supplied", async () => {
  const result = await run(["server.js"], { NODE_ENV: "", DEMO_MODE: "true" });
  assert.notEqual(result.code, 0);
  assert.match(
    result.stderr,
    /\[startup\] INVALID_CONFIGURATION: DEMO_MODE must be disabled/,
  );
  assert.ok(
    !result.stderr.includes("at file:"),
    "no raw stack or provider payload is exposed",
  );
});

test("missing backend runtime variables fail with a useful diagnostic", async () => {
  const result = await run(["server.js"], {
    NODE_ENV: "production",
    DEMO_MODE: "false",
    DATABASE_URL: "",
    URL: "",
    DATABASE_AUTH_TOKEN: "",
    TOKEN: "",
    VK_TOKEN: "",
  });
  assert.notEqual(result.code, 0);
  assert.match(
    result.stderr,
    /DATABASE_URL \(or legacy URL\) is required in the backend runtime environment/,
  );
});

test("remote LibSQL client initializes without disk writes, native SQLite or network calls", async () => {
  const moduleUrl = pathToFileURL(resolve("server/db.js")).href;
  const source = `globalThis.fetch = () => { throw new Error('Unexpected network call'); }; const { db } = await import(${JSON.stringify(moduleUrl)}); console.log(db.protocol); db.close();`;
  const result = await run(
    ["--input-type=module", "-e", source],
    {
      NODE_ENV: "production",
      DEMO_MODE: "false",
      DATABASE_URL: "libsql://test.example.invalid",
      DATABASE_AUTH_TOKEN: "test-only",
      VK_TOKEN: "test-only",
    },
    "/proc",
  );
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /http/);
});
