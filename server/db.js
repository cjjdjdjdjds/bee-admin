import { mkdirSync } from "node:fs";
import { config } from "./runtime.js";
import { databaseFetch } from "./database-fetch.js";

export const demo = config.demo;
const databaseUrl = demo
  ? `file:${process.env.DEMO_DB_PATH || "data/demo.db"}`
  : config.databaseUrl;
const localDatabase = databaseUrl.startsWith("file:");
// Remote deployments need neither a writable app directory nor native SQLite
// bindings. Load the native Node driver only for an explicitly local database.
if (localDatabase) mkdirSync("data", { recursive: true });
const { createClient } = await import(
  localDatabase ? "@libsql/client" : "@libsql/client/web"
);
export const db = createClient({
  url: databaseUrl,
  ...(localDatabase
    ? {}
    : { authToken: config.databaseAuthToken, fetch: databaseFetch }),
});
export const OWNER = "kalashnikov3002";
export const PERMISSIONS = [
  "forum.read",
  "forum.write",
  "forum.moderate",
  "structure.manage",
  "tags.manage",
  "admins.manage",
  "roles.manage",
  "audit.read",
];
export const query = (sql, args = []) => db.execute({ sql, args });
export const rows = async (sql, args = []) => (await query(sql, args)).rows;
export const one = async (sql, args = []) => (await rows(sql, args))[0];

export async function migrate() {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS panel_roles (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, prefix TEXT NOT NULL DEFAULT '', permissions TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS panel_admins (vk_username TEXT PRIMARY KEY, vk_id TEXT, display_name TEXT NOT NULL DEFAULT '', role_id TEXT NOT NULL DEFAULT 'member', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS panel_categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS panel_sections (id TEXT PRIMARY KEY, category_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT 'messages', position INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS panel_tags (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS panel_topics (id TEXT PRIMARY KEY, section_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, author TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, closed INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS panel_topic_tags (topic_id TEXT NOT NULL, tag_id TEXT NOT NULL, PRIMARY KEY(topic_id, tag_id));
    CREATE TABLE IF NOT EXISTS panel_replies (id TEXT PRIMARY KEY, topic_id TEXT NOT NULL, body TEXT NOT NULL, author TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS panel_sessions (token_hash TEXT PRIMARY KEY, username TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS panel_challenges (id TEXT PRIMARY KEY, username TEXT NOT NULL, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS panel_audit (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS panel_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS panel_topics_section_idx ON panel_topics(section_id);
    CREATE INDEX IF NOT EXISTS panel_replies_topic_idx ON panel_replies(topic_id);
  `);
  // Additive migration: do not replace an existing bot/admin table or its data.
  const columns = new Set(
    (await rows("PRAGMA table_info(panel_admins)")).map((c) => c.name),
  );
  const required = {
    vk_username: "TEXT",
    vk_id: "TEXT",
    display_name: "TEXT NOT NULL DEFAULT ''",
    role_id: "TEXT NOT NULL DEFAULT 'member'",
    active: "INTEGER NOT NULL DEFAULT 1",
    created_at: "TEXT",
  };
  for (const [name, definition] of Object.entries(required)) {
    if (!columns.has(name))
      await query(`ALTER TABLE panel_admins ADD COLUMN ${name} ${definition}`);
  }
  await query(
    "CREATE UNIQUE INDEX IF NOT EXISTS panel_admins_username_idx ON panel_admins(vk_username)",
  );
  await query(
    "INSERT OR IGNORE INTO panel_roles(id,name,color,prefix,permissions) VALUES(?,?,?,?,?)",
    ["owner", "Владелец", "#eab85a", "OWNER", JSON.stringify(PERMISSIONS)],
  );
  await query(
    "INSERT OR IGNORE INTO panel_roles(id,name,color,prefix,permissions) VALUES(?,?,?,?,?)",
    [
      "moderator",
      "Модератор",
      "#9c8ef5",
      "MOD",
      JSON.stringify([
        "forum.read",
        "forum.write",
        "forum.moderate",
        "tags.manage",
      ]),
    ],
  );
  await query(
    "INSERT OR IGNORE INTO panel_roles(id,name,color,prefix,permissions) VALUES(?,?,?,?,?)",
    [
      "member",
      "Администратор",
      "#69bfa4",
      "ADMIN",
      JSON.stringify(["forum.read", "forum.write"]),
    ],
  );
  await query(
    `INSERT INTO panel_admins(vk_username, display_name, role_id, active, created_at) VALUES(?,?, 'owner',1,CURRENT_TIMESTAMP) ON CONFLICT(vk_username) DO UPDATE SET active=1, role_id='owner'`,
    [OWNER, demo ? "Александр Калашников" : OWNER],
  );
  await query("DELETE FROM panel_sessions WHERE expires_at<?", [Date.now()]);
  await query("DELETE FROM panel_challenges WHERE expires_at<?", [Date.now()]);
  if (
    demo &&
    !(await one("SELECT key FROM panel_meta WHERE key='demo_seeded'"))
  )
    await seed();
}

async function seed() {
  await query("INSERT INTO panel_meta(key,value) VALUES('demo_seeded','1')");
  for (const a of [
    ["alex_morozov", "Алексей Морозов", "moderator"],
    ["maria_volkova", "Мария Волкова", "member"],
    ["dmitry_sokolov", "Дмитрий Соколов", "member"],
  ]) {
    await query(
      "INSERT OR IGNORE INTO panel_admins(vk_username,display_name,role_id) VALUES(?,?,?)",
      a,
    );
  }
  for (const c of [
    ["general", "Главное", "Всё, что важно знать команде", 0],
    [
      "work",
      "Рабочее пространство",
      "Обсуждаем, помогаем и становимся лучше",
      1,
    ],
  ])
    await query(
      "INSERT INTO panel_categories(id,name,description,position) VALUES(?,?,?,?)",
      c,
    );
  for (const s of [
    [
      "news",
      "general",
      "Новости и объявления",
      "Обновления проекта и важная информация для команды",
      "megaphone",
      0,
    ],
    [
      "rules",
      "general",
      "Правила и регламенты",
      "Внутренние правила, инструкции и полезные материалы",
      "book",
      1,
    ],
    [
      "discussion",
      "work",
      "Общий раздел",
      "Рабочие вопросы, идеи и общение команды",
      "messages",
      0,
    ],
    [
      "reports",
      "work",
      "Отчёты администрации",
      "Результаты работы и еженедельные отчёты",
      "chart",
      1,
    ],
    [
      "ideas",
      "work",
      "Идеи и предложения",
      "Делаем наш проект лучше вместе",
      "bulb",
      2,
    ],
  ])
    await query(
      "INSERT INTO panel_sections(id,category_id,name,description,icon,position) VALUES(?,?,?,?,?,?)",
      s,
    );
  for (const t of [
    ["important", "Важное", "#e7b45a"],
    ["update", "Обновление", "#8e9cfa"],
    ["discuss", "Обсуждение", "#63baa6"],
    ["guide", "Инструкция", "#cb8de1"],
  ])
    await query("INSERT INTO panel_tags(id,name,color) VALUES(?,?,?)", t);
  const topics = [
    [
      "welcome",
      "news",
      "Добро пожаловать в пространство команды",
      "Теперь все рабочие обсуждения, новости и материалы собраны в одном месте.\n\nЗдесь мы делимся обновлениями, обсуждаем идеи и помогаем друг другу. Загляните в раздел с правилами и расскажите о себе в общем разделе.\n\nДавайте вместе сделаем это пространство полезным и удобным. Рады каждому в нашей команде! 🐝",
      OWNER,
      1,
      0,
      128,
      "important",
    ],
    [
      "december",
      "news",
      "Планы команды на декабрь",
      "В этом месяце фокусируемся на качестве работы и обратной связи.\n\n1. Обновляем внутреннюю базу знаний.\n2. Собираем предложения по улучшению проекта.\n3. Подводим итоги года.\n\nПишите свои предложения в ответах — обсудим их на ближайшей встрече.",
      OWNER,
      1,
      0,
      94,
      "update",
    ],
    [
      "guide-topic",
      "rules",
      "С чего начать: инструкция для администратора",
      "Добро пожаловать в команду!\n\nИзучите правила проекта, заполните профиль ВК и познакомьтесь с коллегами. Если возникнут вопросы, напишите в общем разделе — мы обязательно поможем.",
      "alex_morozov",
      1,
      0,
      76,
      "guide",
    ],
    [
      "rules-topic",
      "rules",
      "Правила общения и работы в команде",
      "Уважайте коллег, обсуждайте задачи конструктивно и не публикуйте конфиденциальную информацию. Все изменения регламента будут публиковаться в этой теме.",
      OWNER,
      0,
      1,
      65,
      "important",
    ],
    [
      "week",
      "discussion",
      "Как прошла ваша рабочая неделя?",
      "Предлагаю поделиться небольшими итогами: что удалось сделать, с какими сложностями столкнулись и что планируете на следующую неделю? ☕",
      "maria_volkova",
      0,
      0,
      42,
      "discuss",
    ],
    [
      "report-week",
      "reports",
      "Еженедельный отчёт · 23–29 ноября",
      "На этой неделе обработали все обращения и обновили инструкции. Спасибо команде за отличную работу! Подробные результаты можно обсудить в ответах.",
      "dmitry_sokolov",
      0,
      0,
      31,
      "",
    ],
    [
      "new-ideas",
      "ideas",
      "Что можно улучшить в работе команды?",
      "Собираем идеи без ограничений. Какие инструменты, процессы или материалы помогли бы вам в работе? Поделитесь предложениями, даже если они пока кажутся небольшими.",
      "alex_morozov",
      0,
      0,
      57,
      "discuss",
    ],
  ];
  for (let i = 0; i < topics.length; i++) {
    const [id, section, title, body, author, pinned, closed, views, tag] =
      topics[i];
    await query(
      "INSERT INTO panel_topics(id,section_id,title,body,author,pinned,closed,views,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,datetime('now',?),datetime('now',?))",
      [
        id,
        section,
        title,
        body,
        author,
        pinned,
        closed,
        views,
        `-${i * 5 + 1} hours`,
        `-${i + 1} hours`,
      ],
    );
    if (tag)
      await query("INSERT INTO panel_topic_tags(topic_id,tag_id) VALUES(?,?)", [
        id,
        tag,
      ]);
  }
  for (const r of [
    [
      "reply-1",
      "welcome",
      "Отличные новости! Очень удобно, когда всё в одном месте 🙌",
      "maria_volkova",
    ],
    [
      "reply-2",
      "welcome",
      "Всем привет! Рад быть частью команды.",
      "dmitry_sokolov",
    ],
    [
      "reply-3",
      "week",
      "Завершили обновление базы знаний. На следующей неделе займёмся инструкциями для новичков.",
      "alex_morozov",
    ],
  ])
    await query(
      "INSERT INTO panel_replies(id,topic_id,body,author) VALUES(?,?,?,?)",
      r,
    );
  await query(
    "INSERT INTO panel_audit(id,actor,action,target) VALUES('seed',?,'Пространство создано','BEE Admin')",
    [OWNER],
  );
}
