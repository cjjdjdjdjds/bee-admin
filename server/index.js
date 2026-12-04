import { config } from "./runtime.js";
import { createInitialization } from "./initialization.js";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { z } from "zod";
import {
  db,
  demo,
  migrate,
  query,
  rows,
  one,
  OWNER,
  PERMISSIONS,
} from "./db.js";
import {
  authenticate,
  requireAuth,
  permit,
  publicUser,
  has,
  normalizeUsername,
  validUsername,
  session,
  startLogin,
  verifyCode,
  hash,
} from "./auth.js";

console.log(
  "[startup] Configuration accepted. Starting HTTP before database migrations.",
);
const initialization = createInitialization({
  initialize: migrate,
  onReady: () =>
    console.log(
      `BEE Admin API on port ${config.port} (${demo ? "DEMO — isolated local database, VK disabled" : "LIVE — LibSQL + VK"})`,
    ),
});
const app = express();
if (config.proxyHops) app.set("trust proxy", config.proxyHops);
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        frameAncestors: [
          "'self'",
          "https://*.e2b.app",
          "https://arena.ai",
          "https://*.arena.ai",
        ],
      },
    },
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  }),
);
// Liveness does not imply database readiness. These endpoints deliberately run
// before cookie authentication, which can itself need a database query.
app.get("/api/live", (_req, res) =>
  res
    .set("Cache-Control", "no-store")
    .json({ ok: true, ready: initialization.ready }),
);
app.get("/api/health", (_req, res) => {
  const state = initialization.snapshot();
  res
    .set("Cache-Control", "no-store")
    .status(initialization.ready ? 200 : 503)
    .json({
      ok: initialization.ready,
      demo,
      ...state,
    });
});
app.use("/api", (_req, res, next) => {
  if (initialization.ready) return next();
  res
    .set("Cache-Control", "no-store")
    .set("Retry-After", "5")
    .status(503)
    .json({
      error:
        "База данных пока недоступна. Инициализация будет повторена автоматически.",
      code: "DATABASE_NOT_READY",
      status: initialization.snapshot().status,
    });
});
app.use(express.json({ limit: "128kb" }));
app.use(cookieParser());
// JSON-only mutations + same-site cookies + Origin/Host checks protect cookie-authenticated endpoints.
app.use("/api", (req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    if (
      req.get("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/json"
    )
      return res.status(415).json({ error: "Ожидается application/json" });
    req.body ??= {};
    const origin = req.get("origin");
    const allowed = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .filter(Boolean);
    if (origin) {
      let host;
      try {
        host = new URL(origin).host;
      } catch {
        return res.status(403).json({ error: "Недопустимый источник запроса" });
      }
      if (host !== req.get("host") && !allowed.includes(origin))
        return res.status(403).json({ error: "Недопустимый источник запроса" });
    }
  }
  res.set("Cache-Control", "no-store");
  next();
});
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 240,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Слишком много запросов. Попробуйте через минуту." },
  }),
);
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Слишком много попыток входа. Подождите 15 минут." },
});
app.use("/api", authenticate);
const audit = (req, action, target = "") =>
  query("INSERT INTO panel_audit(id,actor,action,target) VALUES(?,?,?,?)", [
    randomUUID(),
    req.user?.vk_username || "system",
    action,
    target,
  ]);
const text = (min, max) => z.string().trim().min(min).max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .refine(validUsername, "Некорректный username ВК");
const notFound = (res) => res.status(404).json({ error: "Запись не найдена" });

app.get("/api/auth/me", (req, res) =>
  res.json({ user: req.user ? publicUser(req.user) : null, demo }),
);
app.post("/api/auth/start", loginLimiter, async (req, res) => {
  const username = usernameSchema.parse(req.body.username);
  if (demo)
    return res.status(409).json({
      error:
        "В деморежиме сообщения ВК не отправляются. Используйте кнопку «Открыть демоверсию».",
    });
  try {
    const challengeId = await startLogin(username);
    res.json({
      challengeId,
      message:
        "Если у аккаунта есть доступ, код отправлен в личные сообщения ВК. Разрешите сообществу отправлять вам сообщения.",
    });
  } catch (e) {
    // Do not expose credentials, provider payloads or account existence.
    console.error(
      "VK login delivery failed:",
      e.message?.replace(/https?:\/\/\S+/g, "[url]"),
    );
    res.json({
      challengeId: randomUUID(),
      message:
        "Если у аккаунта есть доступ, код отправлен в личные сообщения ВК. Разрешите сообществу отправлять вам сообщения.",
    });
  }
});
app.post("/api/auth/verify", loginLimiter, async (req, res) => {
  const { challengeId, code } = z
    .object({
      challengeId: z.string().uuid(),
      code: z.string().regex(/^\d{6}$/),
    })
    .parse(req.body);
  const username = await verifyCode(challengeId, code);
  if (!username)
    return res
      .status(400)
      .json({ error: "Код неверный или истёк. Запросите новый код." });
  await session(res, username);
  await query(
    "INSERT INTO panel_audit(id,actor,action,target) VALUES(?,?,?,?)",
    [randomUUID(), username, "Вход в панель", "ВКонтакте"],
  );
  res.json({ ok: true });
});
app.post("/api/auth/demo", loginLimiter, async (_req, res) => {
  if (!demo) return res.status(404).end();
  await session(res, OWNER);
  res.json({ ok: true });
});
app.post("/api/auth/logout", async (req, res) => {
  if (req.cookies.bee_session)
    await query("DELETE FROM panel_sessions WHERE token_hash=?", [
      hash(req.cookies.bee_session),
    ]);
  res
    .clearCookie("bee_session", {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
    })
    .json({ ok: true });
});
app.use("/api", requireAuth);
app.get("/api/bootstrap", async (req, res) => {
  const canRead = has(req.user, "forum.read");
  const [categories, sections, tags, roles, admins, stats] = await Promise.all([
    canRead
      ? rows("SELECT * FROM panel_categories ORDER BY position,name")
      : [],
    canRead
      ? rows(
          `SELECT s.*, (SELECT COUNT(*) FROM panel_topics t WHERE t.section_id=s.id) AS topic_count, (SELECT COUNT(*) FROM panel_replies r JOIN panel_topics t ON t.id=r.topic_id WHERE t.section_id=s.id) AS reply_count, (SELECT MAX(t.updated_at) FROM panel_topics t WHERE t.section_id=s.id) AS last_activity FROM panel_sections s ORDER BY position,name`,
        )
      : [],
    canRead ? rows("SELECT * FROM panel_tags ORDER BY name") : [],
    rows(
      "SELECT id,name,color,prefix,permissions FROM panel_roles ORDER BY created_at,id",
    ),
    rows(
      "SELECT a.vk_username,a.display_name,a.role_id,a.active,a.created_at,r.name AS role_name,r.color,r.prefix FROM panel_admins a LEFT JOIN panel_roles r ON r.id=a.role_id ORDER BY a.created_at",
    ),
    canRead
      ? one(
          `SELECT (SELECT COUNT(*) FROM panel_topics) AS topics,(SELECT COUNT(*) FROM panel_replies) AS replies,(SELECT COUNT(*) FROM panel_admins WHERE active=1) AS admins,(SELECT COUNT(*) FROM panel_topics WHERE date(created_at)=date('now')) AS today`,
        )
      : { topics: 0, replies: 0, admins: 0, today: 0 },
  ]);
  res.json({
    user: publicUser(req.user),
    demo,
    categories,
    sections,
    tags,
    roles: roles.map((r) => ({ ...r, permissions: JSON.parse(r.permissions) })),
    admins,
    stats,
    permissions: PERMISSIONS,
  });
});
app.get("/api/topics", permit("forum.read"), async (req, res) => {
  const search = String(req.query.search || "").slice(0, 100);
  const section = String(req.query.section || "");
  const tag = String(req.query.tag || "");
  const filter = String(req.query.filter || "all");
  const clauses = [],
    args = [];
  if (search) {
    clauses.push("(t.title LIKE ? OR t.body LIKE ?)");
    args.push(`%${search}%`, `%${search}%`);
  }
  if (section) {
    clauses.push("t.section_id=?");
    args.push(section);
  }
  if (tag) {
    clauses.push(
      "EXISTS(SELECT 1 FROM panel_topic_tags tt WHERE tt.topic_id=t.id AND tt.tag_id=?)",
    );
    args.push(tag);
  }
  if (filter === "pinned") clauses.push("t.pinned=1");
  if (filter === "closed") clauses.push("t.closed=1");
  if (filter === "mine") {
    clauses.push("t.author=?");
    args.push(req.user.vk_username);
  }
  if (filter === "unanswered")
    clauses.push(
      "NOT EXISTS(SELECT 1 FROM panel_replies r WHERE r.topic_id=t.id)",
    );
  const topics = await rows(
    `SELECT t.*,s.name AS section_name,a.display_name,r.color AS author_color,r.prefix AS author_prefix,(SELECT COUNT(*) FROM panel_replies p WHERE p.topic_id=t.id) AS reply_count FROM panel_topics t LEFT JOIN panel_sections s ON s.id=t.section_id LEFT JOIN panel_admins a ON a.vk_username=t.author LEFT JOIN panel_roles r ON r.id=a.role_id ${clauses.length ? "WHERE " + clauses.join(" AND ") : ""} ORDER BY t.pinned DESC,t.updated_at DESC LIMIT 200`,
    args,
  );
  const tagRows = await rows(
    "SELECT tt.topic_id,t.* FROM panel_topic_tags tt JOIN panel_tags t ON t.id=tt.tag_id",
  );
  res.json(
    topics.map((t) => ({
      ...t,
      tags: tagRows.filter((tag) => tag.topic_id === t.id),
    })),
  );
});
app.get("/api/topics/:id", permit("forum.read"), async (req, res) => {
  const topic = await one(
    "SELECT t.*,a.display_name,r.color AS author_color,r.prefix AS author_prefix FROM panel_topics t LEFT JOIN panel_admins a ON a.vk_username=t.author LEFT JOIN panel_roles r ON r.id=a.role_id WHERE t.id=?",
    [req.params.id],
  );
  if (!topic) return notFound(res);
  await query("UPDATE panel_topics SET views=views+1 WHERE id=?", [topic.id]);
  const replies = await rows(
    "SELECT p.*,a.display_name,r.color AS author_color,r.prefix AS author_prefix FROM panel_replies p LEFT JOIN panel_admins a ON a.vk_username=p.author LEFT JOIN panel_roles r ON r.id=a.role_id WHERE p.topic_id=? ORDER BY p.created_at,p.id",
    [topic.id],
  );
  const tags = await rows(
    "SELECT t.* FROM panel_topic_tags tt JOIN panel_tags t ON t.id=tt.tag_id WHERE tt.topic_id=?",
    [topic.id],
  );
  res.json({ ...topic, views: Number(topic.views) + 1, replies, tags });
});
const topicSchema = z.object({
  title: text(3, 180),
  body: text(1, 30000),
  section_id: text(1, 80),
  tags: z.array(text(1, 80)).max(8).default([]),
});
async function validateTopicLinks(data) {
  if (
    !(await one("SELECT id FROM panel_sections WHERE id=?", [data.section_id]))
  )
    throw Object.assign(new Error("Раздел не найден"), { status: 400 });
  for (const id of data.tags)
    if (!(await one("SELECT id FROM panel_tags WHERE id=?", [id])))
      throw Object.assign(new Error("Тег не найден"), { status: 400 });
}
app.post("/api/topics", permit("forum.write"), async (req, res) => {
  const data = topicSchema.parse(req.body);
  await validateTopicLinks(data);
  const id = randomUUID();
  await db.batch(
    [
      {
        sql: "INSERT INTO panel_topics(id,section_id,title,body,author) VALUES(?,?,?,?,?)",
        args: [
          id,
          data.section_id,
          data.title,
          data.body,
          req.user.vk_username,
        ],
      },
      ...[...new Set(data.tags)].map((tag) => ({
        sql: "INSERT INTO panel_topic_tags(topic_id,tag_id) VALUES(?,?)",
        args: [id, tag],
      })),
    ],
    "write",
  );
  await audit(req, "Тема создана", data.title);
  res.status(201).json({ id });
});
app.patch("/api/topics/:id", requireAuth, async (req, res) => {
  const topic = await one("SELECT * FROM panel_topics WHERE id=?", [
    req.params.id,
  ]);
  if (!topic) return notFound(res);
  const mod = has(req.user, "forum.moderate");
  if (
    !mod &&
    !(
      topic.author === req.user.vk_username &&
      has(req.user, "forum.write") &&
      !topic.closed
    )
  )
    return res.status(403).json({ error: "Нет прав на редактирование темы" });
  if ("pinned" in req.body || "closed" in req.body) {
    if (!mod)
      return res.status(403).json({ error: "Требуются права модератора" });
    const data = z
      .object({
        pinned: z.boolean().optional(),
        closed: z.boolean().optional(),
      })
      .parse(req.body);
    await query(
      "UPDATE panel_topics SET pinned=?,closed=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      [
        data.pinned === undefined ? topic.pinned : Number(data.pinned),
        data.closed === undefined ? topic.closed : Number(data.closed),
        topic.id,
      ],
    );
    await audit(req, "Статус темы изменён", topic.title);
  } else {
    const data = topicSchema.parse(req.body);
    await validateTopicLinks(data);
    await db.batch(
      [
        {
          sql: "UPDATE panel_topics SET title=?,body=?,section_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
          args: [data.title, data.body, data.section_id, topic.id],
        },
        {
          sql: "DELETE FROM panel_topic_tags WHERE topic_id=?",
          args: [topic.id],
        },
        ...[...new Set(data.tags)].map((tag) => ({
          sql: "INSERT INTO panel_topic_tags(topic_id,tag_id) VALUES(?,?)",
          args: [topic.id, tag],
        })),
      ],
      "write",
    );
    await audit(req, "Тема отредактирована", data.title);
  }
  res.json({ ok: true });
});
app.delete("/api/topics/:id", permit("forum.moderate"), async (req, res) => {
  const topic = await one("SELECT title FROM panel_topics WHERE id=?", [
    req.params.id,
  ]);
  if (!topic) return notFound(res);
  await db.batch(
    ["panel_replies", "panel_topic_tags", "panel_topics"].map((table) => ({
      sql: `DELETE FROM ${table} WHERE ${table === "panel_topics" ? "id" : "topic_id"}=?`,
      args: [req.params.id],
    })),
    "write",
  );
  await audit(req, "Тема удалена", topic.title);
  res.json({ ok: true });
});
app.post("/api/topics/:id/replies", permit("forum.write"), async (req, res) => {
  const { body } = z.object({ body: text(1, 15000) }).parse(req.body);
  const tx = await db.transaction("write");
  try {
    const topic = (
      await tx.execute({
        sql: "SELECT * FROM panel_topics WHERE id=?",
        args: [req.params.id],
      })
    ).rows[0];
    if (!topic) {
      await tx.rollback();
      return notFound(res);
    }
    if (topic.closed) {
      await tx.rollback();
      return res.status(409).json({ error: "Тема закрыта для ответов" });
    }
    const id = randomUUID();
    await tx.execute({
      sql: "INSERT INTO panel_replies(id,topic_id,body,author) VALUES(?,?,?,?)",
      args: [id, topic.id, body, req.user.vk_username],
    });
    await tx.execute({
      sql: "UPDATE panel_topics SET updated_at=CURRENT_TIMESTAMP WHERE id=?",
      args: [topic.id],
    });
    await tx.commit();
    await audit(req, "Ответ опубликован", topic.title);
    res.status(201).json({ id });
  } finally {
    tx.close();
  }
});
app.patch("/api/replies/:id", async (req, res) => {
  const reply = await one(
    "SELECT r.*,t.closed FROM panel_replies r JOIN panel_topics t ON t.id=r.topic_id WHERE r.id=?",
    [req.params.id],
  );
  if (!reply) return notFound(res);
  if (
    !has(req.user, "forum.moderate") &&
    !(
      reply.author === req.user.vk_username &&
      !reply.closed &&
      has(req.user, "forum.write")
    )
  )
    return res.status(403).json({ error: "Нет прав на редактирование ответа" });
  const { body } = z.object({ body: text(1, 15000) }).parse(req.body);
  await query(
    "UPDATE panel_replies SET body=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
    [body, req.params.id],
  );
  await audit(req, "Ответ отредактирован", req.params.id);
  res.json({ ok: true });
});
app.delete("/api/replies/:id", permit("forum.moderate"), async (req, res) => {
  await query("DELETE FROM panel_replies WHERE id=?", [req.params.id]);
  await audit(req, "Ответ удалён", req.params.id);
  res.json({ ok: true });
});

app.post("/api/categories", permit("structure.manage"), async (req, res) => {
  const d = z
    .object({ name: text(2, 80), description: text(0, 250).default("") })
    .parse(req.body);
  const id = randomUUID();
  await query(
    "INSERT INTO panel_categories(id,name,description) VALUES(?,?,?)",
    [id, d.name, d.description],
  );
  await audit(req, "Категория создана", d.name);
  res.status(201).json({ id });
});
app.patch(
  "/api/categories/:id",
  permit("structure.manage"),
  async (req, res) => {
    const d = z
      .object({
        name: text(2, 80),
        description: text(0, 250).default(""),
        position: z.number().int().min(0).max(1000).default(0),
      })
      .parse(req.body);
    await query(
      "UPDATE panel_categories SET name=?,description=?,position=? WHERE id=?",
      [d.name, d.description, d.position, req.params.id],
    );
    await audit(req, "Категория изменена", d.name);
    res.json({ ok: true });
  },
);
app.delete(
  "/api/categories/:id",
  permit("structure.manage"),
  async (req, res) => {
    const tx = await db.transaction("write");
    try {
      const used = (
        await tx.execute({
          sql: "SELECT id FROM panel_sections WHERE category_id=? LIMIT 1",
          args: [req.params.id],
        })
      ).rows.length;
      if (used) {
        await tx.rollback();
        return res
          .status(409)
          .json({ error: "Сначала удалите или перенесите разделы категории" });
      }
      await tx.execute({
        sql: "DELETE FROM panel_categories WHERE id=?",
        args: [req.params.id],
      });
      await tx.commit();
    } finally {
      tx.close();
    }
    await audit(req, "Категория удалена", req.params.id);
    res.json({ ok: true });
  },
);
const sectionSchema = z.object({
  name: text(2, 80),
  description: text(0, 250).default(""),
  category_id: text(1, 80),
  icon: z
    .enum(["messages", "megaphone", "book", "chart", "bulb"])
    .default("messages"),
  position: z.number().int().min(0).max(1000).default(0),
});
app.post("/api/sections", permit("structure.manage"), async (req, res) => {
  const d = sectionSchema.parse(req.body);
  if (
    !(await one("SELECT id FROM panel_categories WHERE id=?", [d.category_id]))
  )
    return res.status(400).json({ error: "Категория не найдена" });
  const id = randomUUID();
  await query(
    "INSERT INTO panel_sections(id,name,description,category_id,icon,position) VALUES(?,?,?,?,?,?)",
    [id, d.name, d.description, d.category_id, d.icon, d.position],
  );
  await audit(req, "Раздел создан", d.name);
  res.status(201).json({ id });
});
app.patch("/api/sections/:id", permit("structure.manage"), async (req, res) => {
  const d = sectionSchema.parse(req.body);
  if (
    !(await one("SELECT id FROM panel_categories WHERE id=?", [d.category_id]))
  )
    return res.status(400).json({ error: "Категория не найдена" });
  await query(
    "UPDATE panel_sections SET name=?,description=?,category_id=?,icon=?,position=? WHERE id=?",
    [d.name, d.description, d.category_id, d.icon, d.position, req.params.id],
  );
  await audit(req, "Раздел изменён", d.name);
  res.json({ ok: true });
});
app.delete(
  "/api/sections/:id",
  permit("structure.manage"),
  async (req, res) => {
    const tx = await db.transaction("write");
    try {
      const used = (
        await tx.execute({
          sql: "SELECT id FROM panel_topics WHERE section_id=? LIMIT 1",
          args: [req.params.id],
        })
      ).rows.length;
      if (used) {
        await tx.rollback();
        return res
          .status(409)
          .json({ error: "Сначала удалите или перенесите темы раздела" });
      }
      await tx.execute({
        sql: "DELETE FROM panel_sections WHERE id=?",
        args: [req.params.id],
      });
      await tx.commit();
    } finally {
      tx.close();
    }
    await audit(req, "Раздел удалён", req.params.id);
    res.json({ ok: true });
  },
);
const tagSchema = z.object({ name: text(1, 40), color });
app.post("/api/tags", permit("tags.manage"), async (req, res) => {
  const d = tagSchema.parse(req.body),
    id = randomUUID();
  await query("INSERT INTO panel_tags(id,name,color) VALUES(?,?,?)", [
    id,
    d.name,
    d.color,
  ]);
  await audit(req, "Тег создан", d.name);
  res.status(201).json({ id });
});
app.patch("/api/tags/:id", permit("tags.manage"), async (req, res) => {
  const d = tagSchema.parse(req.body);
  await query("UPDATE panel_tags SET name=?,color=? WHERE id=?", [
    d.name,
    d.color,
    req.params.id,
  ]);
  await audit(req, "Тег изменён", d.name);
  res.json({ ok: true });
});
app.delete("/api/tags/:id", permit("tags.manage"), async (req, res) => {
  await db.batch(
    [
      {
        sql: "DELETE FROM panel_topic_tags WHERE tag_id=?",
        args: [req.params.id],
      },
      { sql: "DELETE FROM panel_tags WHERE id=?", args: [req.params.id] },
    ],
    "write",
  );
  await audit(req, "Тег удалён", req.params.id);
  res.json({ ok: true });
});
const roleSchema = z.object({
  name: text(2, 60),
  color,
  prefix: text(0, 20),
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length),
});
function safeRole(req, d, res) {
  if (!req.user || req.user.vk_username !== OWNER) {
    if (d.permissions.some((p) => !has(req.user, p))) {
      res.status(403).json({ error: "Нельзя выдать права, которых у вас нет" });
      return false;
    }
  }
  return true;
}
app.post("/api/roles", permit("roles.manage"), async (req, res) => {
  const d = roleSchema.parse(req.body);
  if (!safeRole(req, d, res)) return;
  const id = randomUUID();
  await query(
    "INSERT INTO panel_roles(id,name,color,prefix,permissions) VALUES(?,?,?,?,?)",
    [id, d.name, d.color, d.prefix, JSON.stringify(d.permissions)],
  );
  await audit(req, "Роль создана", d.name);
  res.status(201).json({ id });
});
app.patch("/api/roles/:id", permit("roles.manage"), async (req, res) => {
  if (req.params.id === "owner")
    return res.status(403).json({ error: "Роль владельца защищена" });
  const existing = await one("SELECT * FROM panel_roles WHERE id=?", [
    req.params.id,
  ]);
  if (!existing) return notFound(res);
  if (
    req.user.vk_username !== OWNER &&
    JSON.parse(existing.permissions).some((p) => !has(req.user, p))
  )
    return res.status(403).json({ error: "Нельзя изменять вышестоящую роль" });
  const d = roleSchema.parse(req.body);
  if (!safeRole(req, d, res)) return;
  await query(
    "UPDATE panel_roles SET name=?,color=?,prefix=?,permissions=? WHERE id=?",
    [d.name, d.color, d.prefix, JSON.stringify(d.permissions), req.params.id],
  );
  await audit(req, "Роль изменена", d.name);
  res.json({ ok: true });
});
app.delete("/api/roles/:id", permit("roles.manage"), async (req, res) => {
  if (["owner", "member"].includes(req.params.id))
    return res.status(403).json({ error: "Системную роль удалить нельзя" });
  const existing = await one("SELECT * FROM panel_roles WHERE id=?", [
    req.params.id,
  ]);
  if (!existing) return notFound(res);
  if (
    req.user.vk_username !== OWNER &&
    JSON.parse(existing.permissions).some((p) => !has(req.user, p))
  )
    return res.status(403).json({ error: "Нельзя удалить вышестоящую роль" });
  if (
    await one("SELECT vk_username FROM panel_admins WHERE role_id=? LIMIT 1", [
      req.params.id,
    ])
  )
    return res
      .status(409)
      .json({ error: "Сначала назначьте участникам другую роль" });
  await query("DELETE FROM panel_roles WHERE id=?", [req.params.id]);
  await audit(req, "Роль удалена", existing.name);
  res.json({ ok: true });
});
async function checkAssignable(req, roleId, res) {
  const role = await one("SELECT * FROM panel_roles WHERE id=?", [roleId]);
  if (!role || roleId === "owner") {
    res.status(400).json({ error: "Выберите доступную роль" });
    return false;
  }
  if (
    req.user.vk_username !== OWNER &&
    JSON.parse(role.permissions).some((p) => !has(req.user, p))
  ) {
    res.status(403).json({ error: "Нельзя назначить вышестоящую роль" });
    return false;
  }
  return true;
}
app.post("/api/admins", permit("admins.manage"), async (req, res) => {
  const d = z
    .object({
      username: usernameSchema,
      name: text(0, 80).default(""),
      role_id: text(1, 80),
    })
    .parse(req.body);
  if (!(await checkAssignable(req, d.role_id, res))) return;
  if (
    await one("SELECT vk_username FROM panel_admins WHERE vk_username=?", [
      d.username,
    ])
  )
    return res.status(409).json({ error: "Этот администратор уже добавлен" });
  await query(
    "INSERT INTO panel_admins(vk_username,display_name,role_id,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP)",
    [d.username, d.name || d.username, d.role_id],
  );
  await audit(req, "Администратор добавлен", `@${d.username}`);
  res.status(201).json({ ok: true });
});
async function protectedAdmin(req, res) {
  if (
    req.params.username === OWNER ||
    req.params.username === req.user.vk_username
  ) {
    res
      .status(403)
      .json({ error: "Владельца и собственный доступ изменить нельзя" });
    return true;
  }
  const a = await one(
    "SELECT r.permissions FROM panel_admins a LEFT JOIN panel_roles r ON r.id=a.role_id WHERE a.vk_username=?",
    [req.params.username],
  );
  if (!a) {
    notFound(res);
    return true;
  }
  if (
    req.user.vk_username !== OWNER &&
    JSON.parse(a.permissions || "[]").some((p) => !has(req.user, p))
  ) {
    res
      .status(403)
      .json({ error: "Нельзя изменять вышестоящего администратора" });
    return true;
  }
  return false;
}
app.patch(
  "/api/admins/:username",
  permit("admins.manage"),
  async (req, res) => {
    if (await protectedAdmin(req, res)) return;
    const d = z
      .object({ role_id: text(1, 80), active: z.boolean() })
      .parse(req.body);
    if (!(await checkAssignable(req, d.role_id, res))) return;
    await query(
      "UPDATE panel_admins SET role_id=?,active=? WHERE vk_username=?",
      [d.role_id, Number(d.active), req.params.username],
    );
    await query("DELETE FROM panel_sessions WHERE username=?", [
      req.params.username,
    ]);
    await audit(
      req,
      "Доступ администратора изменён",
      `@${req.params.username}`,
    );
    res.json({ ok: true });
  },
);
app.delete(
  "/api/admins/:username",
  permit("admins.manage"),
  async (req, res) => {
    if (await protectedAdmin(req, res)) return;
    await db.batch(
      [
        {
          sql: "DELETE FROM panel_sessions WHERE username=?",
          args: [req.params.username],
        },
        {
          sql: "DELETE FROM panel_challenges WHERE username=?",
          args: [req.params.username],
        },
        {
          sql: "DELETE FROM panel_admins WHERE vk_username=?",
          args: [req.params.username],
        },
      ],
      "write",
    );
    await audit(req, "Администратор удалён", `@${req.params.username}`);
    res.json({ ok: true });
  },
);
app.get("/api/audit", permit("audit.read"), async (_req, res) =>
  res.json(
    await rows(
      "SELECT * FROM panel_audit ORDER BY created_at DESC, rowid DESC LIMIT 200",
    ),
  ),
);
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Метод не найден" }),
);
if (process.env.NODE_ENV === "production") {
  const frontendIndex = resolve("dist/index.html");
  if (existsSync(frontendIndex)) {
    // Standalone Node/Docker: Express serves the built frontend too.
    app.use(express.static(resolve("dist")));
    app.get("/{*path}", (_req, res) => res.sendFile(frontendIndex));
    console.log("[startup] Frontend mode: local dist.");
  } else {
    // Layero fullstack uploads dist to S3. A container liveness probe at /
    // must still succeed; missing frontend files do not mean a broken API.
    app.get("/", (_req, res) =>
      res.set("Cache-Control", "no-store").json({
        ok: true,
        service: "bee-admin-api",
        frontend: "external",
        ready: initialization.ready,
        status: initialization.snapshot().status,
      }),
    );
    console.log(
      "[startup] Frontend mode: external/edge. Backend root liveness enabled.",
    );
  }
}
app.use((err, _req, res, _next) => {
  if (err instanceof z.ZodError)
    return res.status(400).json({
      error: "Проверьте заполнение полей",
      fields: err.flatten().fieldErrors,
    });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ error: "Некорректный JSON" });
  if (err.status && err.status < 500)
    return res.status(err.status).json({ error: err.message });
  console.error("Request failed:", err.code || err.name || "UnknownError");
  res
    .status(500)
    .json({ error: "Не удалось выполнить запрос. Попробуйте ещё раз." });
});
await new Promise((resolve, reject) => {
  const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(
      `[startup] HTTP listening on 0.0.0.0:${config.port}. Database readiness: /api/health; liveness: /api/live.`,
    );
    resolve();
  });
  server.once("error", reject);
});
// Do not await remote migrations before publishing the HTTP listener.
void initialization.start();
