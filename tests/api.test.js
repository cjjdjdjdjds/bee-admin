import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createClient } from "@libsql/client";
import { randomUUID, createHash } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";

mkdirSync("data", { recursive: true });

const file = `data/test-${randomUUID()}.db`;
const port = 3199;
const base = `http://127.0.0.1:${port}/api`;
const db = createClient({ url: `file:${file}` });
const hash = (v) => createHash("sha256").update(v).digest("hex");
let server, owner, member, restricted, category, section, topic, tag, role;
async function request(
  path,
  { method = "GET", body, cookie = owner, origin } = {},
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: response.status,
    body: await response.json().catch(() => ({})),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
async function userSession(username) {
  const token = randomUUID();
  await db.execute({
    sql: "INSERT INTO panel_sessions(token_hash,username,expires_at) VALUES(?,?,?)",
    args: [hash(token), username, Date.now() + 60000],
  });
  return `bee_session=${token}`;
}
before(async () => {
  server = spawn(process.execPath, ["server/index.js"], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      DEMO_MODE: "true",
      DEMO_DB_PATH: file,
      PORT: String(port),
    },
    stdio: "pipe",
  });
  let logs = "";
  server.stderr.on("data", (b) => {
    logs += b;
  });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (b) => {
      if (String(b).includes("BEE Admin API")) resolve();
    });
    server.on("exit", (code) =>
      reject(new Error(`Server exited ${code}: ${logs}`)),
    );
    setTimeout(
      () => reject(new Error("Server startup timed out")),
      15000,
    ).unref();
  });
  const login = await request("/auth/demo", {
    method: "POST",
    body: {},
    cookie: null,
  });
  owner = login.cookie;
  member = await userSession("maria_volkova");
  await db.execute({
    sql: "INSERT INTO panel_roles(id,name,color,prefix,permissions) VALUES(?,?,?,?,?)",
    args: [
      "restricted",
      "Restricted",
      "#aabbcc",
      "REST",
      JSON.stringify(["forum.read", "admins.manage", "roles.manage"]),
    ],
  });
  await db.execute({
    sql: "INSERT INTO panel_admins(vk_username,display_name,role_id) VALUES(?,?,?)",
    args: ["restricted_user", "Restricted", "restricted"],
  });
  restricted = await userSession("restricted_user");
});
after(async () => {
  if (server && server.exitCode === null) {
    const ended = new Promise((r) => server.once("exit", r));
    server.kill("SIGTERM");
    await ended;
  }
  db.close();
  for (const suffix of ["", "-shm", "-wal"])
    rmSync(file + suffix, { force: true });
});

test("anonymous requests cannot access protected data", async () => {
  assert.equal((await request("/bootstrap", { cookie: null })).status, 401);
  assert.equal((await request("/topics", { cookie: null })).status, 401);
});
test("owner is bootstrapped with full rights; demo is explicitly advertised", async () => {
  const r = await request("/bootstrap");
  assert.equal(r.status, 200);
  assert.equal(r.body.demo, true);
  assert.equal(r.body.user.username, "kalashnikov3002");
  assert.equal(r.body.user.isOwner, true);
  assert.equal(r.body.user.permissions.length, 8);
});
test("CSRF: foreign origins are rejected", async () => {
  assert.equal(
    (
      await request("/categories", {
        method: "POST",
        body: { name: "No" },
        origin: "https://attacker.invalid",
      })
    ).status,
    403,
  );
});
test("owner and owner role cannot be removed or demoted", async () => {
  assert.equal(
    (await request("/admins/kalashnikov3002", { method: "DELETE" })).status,
    403,
  );
  assert.equal(
    (
      await request("/admins/kalashnikov3002", {
        method: "PATCH",
        body: { role_id: "member", active: false },
      })
    ).status,
    403,
  );
  assert.equal(
    (await request("/roles/owner", { method: "DELETE" })).status,
    403,
  );
  assert.equal(
    (await request("/roles/owner", { method: "PATCH", body: {} })).status,
    403,
  );
});
test("members cannot manage structure, roles or admins", async () => {
  for (const path of ["/categories", "/admins", "/roles"])
    assert.equal(
      (await request(path, { method: "POST", body: {}, cookie: member }))
        .status,
      403,
    );
  assert.equal((await request("/audit", { cookie: member })).status, 403);
});
test("delegated managers cannot grant rights they do not possess", async () => {
  const r = await request("/roles", {
    method: "POST",
    body: {
      name: "Escalation",
      color: "#aabbcc",
      prefix: "ROOT",
      permissions: ["forum.moderate"],
    },
    cookie: restricted,
  });
  assert.equal(r.status, 403);
  assert.equal(
    (
      await request("/admins", {
        method: "POST",
        body: { username: "escalation", role_id: "moderator" },
        cookie: restricted,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/roles/moderator", {
        method: "DELETE",
        cookie: restricted,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/admins/alex_morozov", {
        method: "DELETE",
        cookie: restricted,
      })
    ).status,
    403,
  );
});
test("create category, section, tag and role with validation", async () => {
  const c = await request("/categories", {
    method: "POST",
    body: { name: "Test category", description: "Tests" },
  });
  assert.equal(c.status, 201);
  category = c.body.id;
  const s = await request("/sections", {
    method: "POST",
    body: { name: "Test section", category_id: category },
  });
  assert.equal(s.status, 201);
  section = s.body.id;
  assert.equal(
    (
      await request("/tags", {
        method: "POST",
        body: { name: "Bad", color: "url(x)" },
      })
    ).status,
    400,
  );
  const t = await request("/tags", {
    method: "POST",
    body: { name: "Test tag", color: "#aabbcc" },
  });
  assert.equal(t.status, 201);
  tag = t.body.id;
  const r = await request("/roles", {
    method: "POST",
    body: {
      name: "Test role",
      color: "#aabbcc",
      prefix: "TEST",
      permissions: ["forum.read"],
    },
  });
  assert.equal(r.status, 201);
  role = r.body.id;
});
test("nonempty structures are protected from accidental deletion", async () => {
  assert.equal(
    (await request(`/categories/${category}`, { method: "DELETE" })).status,
    409,
  );
});
test("create and edit a topic, attach tags and search", async () => {
  const r = await request("/topics", {
    method: "POST",
    cookie: member,
    body: {
      title: "Integration test topic",
      body: "Body <script> is plain text",
      section_id: section,
      tags: [tag],
    },
  });
  assert.equal(r.status, 201);
  topic = r.body.id;
  const read = await request(`/topics/${topic}`);
  assert.equal(read.body.tags[0].id, tag);
  assert.equal(read.body.body, "Body <script> is plain text");
  const search = await request("/topics?search=Integration");
  assert.equal(search.body.length, 1);
  assert.equal(
    (
      await request(`/topics/${topic}`, {
        method: "PATCH",
        cookie: member,
        body: {
          title: "Integration edited topic",
          body: "Edited",
          section_id: section,
          tags: [],
        },
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`/sections/${section}`, { method: "DELETE" })).status,
    409,
  );
});
test("replies can be edited by author; moderation requires rights", async () => {
  const r = await request(`/topics/${topic}/replies`, {
    method: "POST",
    cookie: member,
    body: { body: "A reply" },
  });
  assert.equal(r.status, 201);
  assert.equal(
    (
      await request(`/replies/${r.body.id}`, {
        method: "PATCH",
        cookie: member,
        body: { body: "Edited reply" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(`/topics/${topic}`, {
        method: "PATCH",
        cookie: member,
        body: { pinned: true },
      })
    ).status,
    403,
  );
  assert.equal(
    (await request(`/topics/${topic}`, { method: "DELETE", cookie: member }))
      .status,
    403,
  );
  assert.equal(
    (
      await request(`/replies/${r.body.id}`, {
        method: "DELETE",
        cookie: member,
      })
    ).status,
    403,
  );
});
test("closing a topic blocks replies and author edits; reopening restores replies", async () => {
  assert.equal(
    (
      await request(`/topics/${topic}`, {
        method: "PATCH",
        body: { pinned: true, closed: true },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(`/topics/${topic}/replies`, {
        method: "POST",
        cookie: member,
        body: { body: "Must fail" },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request(`/topics/${topic}`, {
        method: "PATCH",
        cookie: member,
        body: { title: "Must fail", body: "Edited", section_id: section },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request(`/topics/${topic}`, {
        method: "PATCH",
        body: { closed: false },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request(`/topics/${topic}/replies`, {
        method: "POST",
        cookie: member,
        body: { body: "Works" },
      })
    ).status,
    201,
  );
});
test("admin addition, role assignment, blocking and immediate session revocation", async () => {
  assert.equal(
    (
      await request("/admins", {
        method: "POST",
        body: { username: "@test_admin", name: "Test", role_id: role },
      })
    ).status,
    201,
  );
  const cookie = await userSession("test_admin");
  assert.equal((await request("/bootstrap", { cookie })).status, 200);
  assert.equal(
    (await request("/topics", { method: "POST", cookie, body: {} })).status,
    403,
  );
  assert.equal(
    (await request(`/roles/${role}`, { method: "DELETE" })).status,
    409,
  );
  assert.equal(
    (
      await request("/admins/test_admin", {
        method: "PATCH",
        body: { role_id: role, active: false },
      })
    ).status,
    200,
  );
  assert.equal((await request("/bootstrap", { cookie })).status, 401);
  assert.equal(
    (await request("/admins/test_admin", { method: "DELETE" })).status,
    200,
  );
});
test("OTP is single-use, expires and is never returned by API", async () => {
  const id = randomUUID(),
    code = "123456";
  await db.execute({
    sql: "INSERT INTO panel_challenges(id,username,code_hash,expires_at) VALUES(?,?,?,?)",
    args: [id, "kalashnikov3002", hash(`${id}:${code}`), Date.now() + 60000],
  });
  const good = await request("/auth/verify", {
    method: "POST",
    cookie: null,
    body: { challengeId: id, code },
  });
  assert.equal(good.status, 200);
  assert.ok(good.cookie);
  assert.equal(good.body.code, undefined);
  assert.equal(
    (
      await request("/auth/verify", {
        method: "POST",
        body: { challengeId: id, code },
      })
    ).status,
    400,
  );
  const expired = randomUUID();
  await db.execute({
    sql: "INSERT INTO panel_challenges(id,username,code_hash,expires_at) VALUES(?,?,?,?)",
    args: [
      expired,
      "kalashnikov3002",
      hash(`${expired}:${code}`),
      Date.now() - 1,
    ],
  });
  assert.equal(
    (
      await request("/auth/verify", {
        method: "POST",
        body: { challengeId: expired, code },
      })
    ).status,
    400,
  );
});
test("OTP is blocked after five incorrect guesses", async () => {
  const id = randomUUID();
  await db.execute({
    sql: "INSERT INTO panel_challenges(id,username,code_hash,expires_at) VALUES(?,?,?,?)",
    args: [id, "kalashnikov3002", hash(`${id}:123456`), Date.now() + 60000],
  });
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await request("/auth/verify", {
          method: "POST",
          body: { challengeId: id, code: "999999" },
        })
      ).status,
      400,
    );
  assert.equal(
    (
      await request("/auth/verify", {
        method: "POST",
        body: { challengeId: id, code: "123456" },
      })
    ).status,
    400,
  );
});
test("deleting topics cleans up replies and tags; empty structures are removable", async () => {
  assert.equal(
    (await request(`/topics/${topic}`, { method: "DELETE" })).status,
    200,
  );
  assert.equal((await request(`/topics/${topic}`)).status, 404);
  assert.equal(
    (
      await db.execute({
        sql: "SELECT * FROM panel_replies WHERE topic_id=?",
        args: [topic],
      })
    ).rows.length,
    0,
  );
  assert.equal(
    (await request(`/sections/${section}`, { method: "DELETE" })).status,
    200,
  );
  assert.equal(
    (await request(`/categories/${category}`, { method: "DELETE" })).status,
    200,
  );
  assert.equal(
    (await request(`/tags/${tag}`, { method: "DELETE" })).status,
    200,
  );
  assert.equal(
    (await request(`/roles/${role}`, { method: "DELETE" })).status,
    200,
  );
});
test("audit records sensitive changes and logout invalidates sessions", async () => {
  const logs = await request("/audit");
  assert.equal(logs.status, 200);
  assert.ok(logs.body.some((a) => a.action === "Администратор добавлен"));
  assert.equal(
    (await request("/auth/logout", { method: "POST", body: {} })).status,
    200,
  );
  assert.equal((await request("/bootstrap")).status, 401);
});
