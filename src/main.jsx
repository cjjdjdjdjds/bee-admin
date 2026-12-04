import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  MessagesSquare,
  Users,
  ShieldCheck,
  FolderTree,
  Tags,
  History,
  Settings,
  LogOut,
  Search,
  ChevronRight,
  ChevronDown,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Bell,
  Pin,
  LockKeyhole,
  MessageSquare,
  Eye,
  Megaphone,
  BookOpen,
  Lightbulb,
  ChartNoAxesCombined,
  MoreHorizontal,
  X,
  Check,
  Pencil,
  Trash2,
  Send,
  LoaderCircle,
  ArrowLeft,
  Hash,
  CircleHelp,
  Menu,
  CheckCheck,
  AlertCircle,
  KeyRound,
  Sparkles,
  Filter,
  CheckCircle2,
  Copy,
  Globe,
  Mail,
  RefreshCw,
  ExternalLink,
  Hexagon,
} from "lucide-react";
import "./styles.css";

const COLORS = [
  "#e7b45a",
  "#e48876",
  "#cb8de1",
  "#9c8ef5",
  "#7ba3ee",
  "#65b9ce",
  "#63baa6",
  "#9cbd76",
  "#d6a5bb",
  "#a4acb6",
];
const PERMISSION_LABELS = {
  "forum.read": ["Просмотр форума", "Читать темы и ответы"],
  "forum.write": ["Публикация", "Создавать темы и отвечать"],
  "forum.moderate": ["Модерация форума", "Редактировать, закрывать и удалять"],
  "structure.manage": ["Структура форума", "Управлять категориями и разделами"],
  "tags.manage": ["Управление тегами", "Создавать теги и менять цвета"],
  "admins.manage": ["Администраторы", "Приглашать и управлять доступом"],
  "roles.manage": ["Роли и права", "Настраивать роли и префиксы"],
  "audit.read": ["Журнал действий", "Просматривать историю изменений"],
};
const NAV = [
  ["dashboard", LayoutDashboard, "Обзор"],
  ["forum", MessagesSquare, "Форум"],
  ["admins", Users, "Администраторы", "admins.manage"],
  ["roles", ShieldCheck, "Роли и права", "roles.manage"],
  ["structure", FolderTree, "Категории и разделы", "structure.manage"],
  ["tags", Tags, "Теги", "tags.manage"],
  ["audit", History, "Журнал действий", "audit.read"],
];
const ICONS = {
  messages: MessagesSquare,
  megaphone: Megaphone,
  book: BookOpen,
  chart: ChartNoAxesCombined,
  bulb: Lightbulb,
};
async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(result.error || "Ошибка соединения с сервером");
    err.status = response.status;
    throw err;
  }
  return result;
}
function initials(name) {
  return (name || "?")
    .replace("@", "")
    .split(/[ _]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}
function timeAgo(date) {
  if (!date) return "Пока нет активности";
  const d = new Date(date.includes("T") ? date : date.replace(" ", "T") + "Z");
  const mins = Math.max(0, Math.floor((Date.now() - d) / 60000));
  if (mins < 1) return "Только что";
  if (mins < 60) return `${mins} мин. назад`;
  if (mins < 1440) return `${Math.floor(mins / 60)} ч. назад`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}
function dateFull(date) {
  return new Date(
    date.replace(" ", "T") + (date.includes("Z") ? "" : "Z"),
  ).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function Avatar({ name, color = "#e7b45a", small = false }) {
  return (
    <span
      className={`avatar ${small ? "small" : ""}`}
      style={{ "--avatar-color": color }}
    >
      {initials(name)}
    </span>
  );
}
function Badge({ children, color = "#e7b45a" }) {
  return (
    <span className="badge" style={{ "--badge-color": color }}>
      {children}
    </span>
  );
}
function Spinner() {
  return <LoaderCircle size={19} className="spin" />;
}
function Empty({
  icon: Icon = MessagesSquare,
  title = "Здесь пока ничего нет",
  description = "Создайте первую запись, чтобы начать работу.",
  action,
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={27} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
function Modal({ title, subtitle, children, onClose, wide = false }) {
  const root = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    root.current?.focus();
    const listener = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const els = [
          ...root.current.querySelectorAll(
            "button, input, textarea, select, a[href]",
          ),
        ].filter((e) => !e.disabled);
        if (!els.length) return;
        if (e.shiftKey && document.activeElement === els[0]) {
          e.preventDefault();
          els.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", listener);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={root}
      >
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function ColorPicker({ value, onChange }) {
  return (
    <div className="color-picker">
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          style={{ background: c }}
          className={value === c ? "selected" : ""}
          onClick={() => onChange(c)}
          aria-label={`Цвет ${c}`}
          aria-pressed={value === c}
        >
          {value === c && <Check size={15} />}
        </button>
      ))}
    </div>
  );
}

function Login({ onLogin, demo }) {
  const [username, setUsername] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (challenge) {
        await api("/auth/verify", {
          method: "POST",
          body: { challengeId: challenge, code },
        });
        await onLogin();
      } else {
        const r = await api("/auth/start", {
          method: "POST",
          body: { username },
        });
        setChallenge(r.challengeId);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function openDemo() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/demo", { method: "POST", body: {} });
      await onLogin();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-story">
        <a className="brand" href="/">
          <img src="/bee.svg" alt="" />
          <span>
            BEE<span className="brand-light"> ADMIN</span>
            <small>ПРОСТРАНСТВО КОМАНДЫ</small>
          </span>
        </a>
        <div className="story-content">
          <span className="eyebrow">
            <span className="status-dot" /> ВСЯ КОМАНДА. ОДНО МЕСТО.
          </span>
          <h1>
            Большие дела
            <br />
            начинаются
            <br />
            <span>с команды.</span>
          </h1>
          <p>
            Обсуждайте идеи, делитесь важным
            <br />и управляйте проектом. Вместе.
          </p>
          <div className="story-features">
            <span>
              <MessagesSquare size={17} /> Внутренний форум
            </span>
            <span>
              <ShieldCheck size={17} /> Гибкие права доступа
            </span>
            <span>
              <Users size={17} /> Ваша команда
            </span>
          </div>
        </div>
        <div className="honeycomb">
          <Hexagon />
          <Hexagon />
          <Hexagon />
        </div>
        <div className="story-footer">
          <span>СОЗДАНО ДЛЯ ВАШЕЙ КОМАНДЫ</span>
          <span>© {new Date().getFullYear()} BEE Admin</span>
        </div>
      </div>
      <main className="login-main">
        <div className="login-card">
          <div className="login-emblem">
            <KeyRound size={26} />
          </div>
          <span className="eyebrow">РАДЫ ВАС ВИДЕТЬ</span>
          <h2>{challenge ? "Проверьте сообщения" : "Вход в пространство"}</h2>
          <p>
            {challenge ? (
              <>
                Если доступ выдан, мы отправили код в личные сообщения{" "}
                <strong>@{username.replace("@", "")}</strong>
              </>
            ) : (
              "Войдите через ВКонтакте, чтобы продолжить работу с командой."
            )}
          </p>
          <form onSubmit={submit}>
            {challenge ? (
              <Field
                label="Код из сообщения ВКонтакте"
                hint="Код действует 5 минут. Не более 5 попыток."
              >
                <input
                  className="code-input"
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                />
              </Field>
            ) : (
              <Field
                label="Ваш username ВКонтакте"
                hint="Вход доступен только администраторам проекта."
              >
                <div className="input-icon">
                  <span>@</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username"
                    autoComplete="username"
                    minLength={3}
                    maxLength={64}
                    required
                    autoFocus
                  />
                </div>
              </Field>
            )}
            {error && (
              <div className="inline-error">
                <AlertCircle size={16} />
                {error}
              </div>
            )}
            <button
              className="btn primary login-submit"
              disabled={busy || (challenge && code.length !== 6)}
            >
              {busy ? (
                <Spinner />
              ) : (
                <>
                  {challenge ? "Войти в аккаунт" : "Получить код в ВК"}
                  <ArrowRight size={17} />
                </>
              )}
            </button>
            {challenge && (
              <button
                type="button"
                className="btn ghost full"
                onClick={() => {
                  setChallenge(null);
                  setCode("");
                  setError("");
                }}
              >
                Изменить username / запросить снова
              </button>
            )}
          </form>
          <div className="secure-note">
            <LockKeyhole size={14} />
            <span>Без пароля. Безопасно через одноразовый код.</span>
          </div>
          {demo && (
            <div className="demo-login">
              <span>ЗНАКОМСТВО С ПАНЕЛЬЮ</span>
              <button
                className="btn secondary full"
                onClick={openDemo}
                disabled={busy}
              >
                <Sparkles size={16} />
                Открыть демоверсию
                <ArrowUpRight size={16} />
              </button>
              <p>Отдельная тестовая база · Сообщения ВК не отправляются</p>
            </div>
          )}
        </div>
        <div className="login-bottom">
          <ShieldCheck size={14} />
          Доступ только для вашей команды
        </div>
      </main>
    </div>
  );
}

function App() {
  const [auth, setAuth] = useState(null),
    [data, setData] = useState(null),
    [page, setPage] = useState("forum");
  const [loading, setLoading] = useState(true),
    [fatal, setFatal] = useState(""),
    [toast, setToast] = useState(null);
  const [topics, setTopics] = useState([]),
    [topicLoading, setTopicLoading] = useState(false),
    [section, setSection] = useState(""),
    [filter, setFilter] = useState("all"),
    [tag, setTag] = useState(""),
    [search, setSearch] = useState(""),
    [tab, setTab] = useState("sections");
  const [modal, setModal] = useState(null),
    [selectedTopic, setSelectedTopic] = useState(null),
    [auditLogs, setAuditLogs] = useState([]),
    [mobileOpen, setMobileOpen] = useState(false),
    [activityOpen, setActivityOpen] = useState(false);
  const searchRef = useRef();
  const topicsRequest = useRef(0);
  const can = (permission) =>
    !!data?.user &&
    (data.user.isOwner || data.user.permissions.includes(permission));
  const notify = (message, error = false) => setToast({ message, error });
  const handleError = (e) => {
    if (e.status === 401) {
      setAuth({ user: null, demo: auth?.demo });
      setData(null);
    }
    notify(e.message, true);
  };
  async function load() {
    const a = await api("/auth/me");
    setAuth(a);
    if (a.user) setData(await api("/bootstrap"));
    else setData(null);
  }
  useEffect(() => {
    load()
      .catch((e) => setFatal(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 4500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    const listener = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  async function loadTopics() {
    if (!data || !can("forum.read")) return;
    const params = new URLSearchParams({ search, section, filter, tag });
    const requestId = ++topicsRequest.current;
    setTopicLoading(true);
    try {
      const result = await api(`/topics?${params}`);
      if (requestId === topicsRequest.current) setTopics(result);
    } catch (e) {
      if (requestId === topicsRequest.current) handleError(e);
    } finally {
      if (requestId === topicsRequest.current) setTopicLoading(false);
    }
  }
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(loadTopics, search ? 250 : 0);
    return () => {
      clearTimeout(timer);
      topicsRequest.current++;
    };
  }, [data, search, section, filter, tag]);
  useEffect(() => {
    if (page === "audit" && data)
      api("/audit").then(setAuditLogs).catch(handleError);
  }, [page, data]);
  async function refresh() {
    const next = await api("/bootstrap");
    setData(next);
    if (selectedTopic) {
      try {
        setSelectedTopic(await api(`/topics/${selectedTopic.id}`));
      } catch {
        setSelectedTopic(null);
      }
    }
  }
  async function mutate(path, method, body, message, close = true) {
    try {
      const result = await api(path, { method, body: body || {} });
      if (close) setModal(null);
      await refresh();
      if (message) notify(message);
      return result;
    } catch (e) {
      handleError(e);
      throw e;
    }
  }
  function nav(next) {
    setPage(next);
    setSection("");
    setTag("");
    setFilter("all");
    setSearch("");
    setSelectedTopic(null);
    setMobileOpen(false);
  }
  function goSection(id) {
    setPage("forum");
    setSection(id);
    setTab("topics");
    setSelectedTopic(null);
    setFilter("all");
    setTag("");
  }
  async function openTopic(id) {
    try {
      const t = await api(`/topics/${id}`);
      setSelectedTopic(t);
      setPage("forum");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      handleError(e);
    }
  }
  function confirmDelete(title, path, after) {
    setModal({
      kind: "confirm",
      title,
      onConfirm: async () => {
        await mutate(path, "DELETE", {}, "Запись удалена");
        after?.();
      },
    });
  }
  if (loading)
    return (
      <div className="loading-screen">
        <img src="/bee.svg" alt="BEE" />
        <Spinner />
      </div>
    );
  if (fatal)
    return (
      <div className="loading-screen">
        <AlertCircle />
        <h2>Не удалось подключиться</h2>
        <p>{fatal}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Попробовать снова
        </button>
      </div>
    );
  if (!auth?.user || !data) return <Login onLogin={load} demo={auth?.demo} />;
  const activeNav = NAV.find((n) => n[0] === page);
  const currentSection = data.sections.find((s) => s.id === section);
  const user = data.user;
  const createTopic = () =>
    setModal({
      kind: "topic",
      data: { section_id: section || data.sections[0]?.id, tags: [] },
    });
  return (
    <div className="app-shell">
      {mobileOpen && (
        <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />
      )}
      <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>
        <a
          href="#forum"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            nav("forum");
          }}
        >
          <img src="/bee.svg" alt="" />
          <span>
            BEE<span className="brand-light"> ADMIN</span>
            <small>ПРОСТРАНСТВО КОМАНДЫ</small>
          </span>
        </a>
        <div className="workspace-switch">
          <div className="workspace-icon">
            <Hexagon size={20} />
          </div>
          <div>
            <strong>Команда проекта</strong>
            <span>
              <i className="status-dot" /> Рабочее пространство
            </span>
          </div>
          <LockKeyhole size={13} />
        </div>
        <div className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <nav>
          {NAV.slice(0, 4)
            .filter((n) => !n[3] || can(n[3]))
            .map(([id, Icon, title]) => (
              <button
                key={id}
                className={`nav-item ${page === id ? "active" : ""}`}
                onClick={() => nav(id)}
              >
                <Icon size={19} />
                <span>{title}</span>
                {id === "forum" && (
                  <span className="nav-counter">{data.stats.topics}</span>
                )}
                {id === "admins" && (
                  <span className="nav-number">{data.stats.admins}</span>
                )}
              </button>
            ))}
          <div className="nav-caption second">УПРАВЛЕНИЕ</div>
          {NAV.slice(4)
            .filter((n) => !n[3] || can(n[3]))
            .map(([id, Icon, title]) => (
              <button
                key={id}
                className={`nav-item ${page === id ? "active" : ""}`}
                onClick={() => nav(id)}
              >
                <Icon size={18} />
                <span>{title}</span>
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="team-card">
            <div className="team-card-top">
              <ShieldCheck size={18} />
              <span>Всё под контролем</span>
            </div>
            <p>
              Ваше пространство.
              <br />
              Ваши правила.
            </p>
            <span className="team-card-line" />
          </div>
          <button
            className={`nav-item ${page === "settings" ? "active" : ""}`}
            onClick={() => nav("settings")}
          >
            <Settings size={18} />
            <span>Настройки и помощь</span>
          </button>
          <div className="sidebar-user">
            <Avatar name={user.name} />
            <div>
              <strong>{user.name.split(" ")[0]}</strong>
              <span style={{ color: user.color }}>{user.role}</span>
            </div>
            <button
              className="icon-btn"
              title="Выйти"
              aria-label="Выйти"
              onClick={async () => {
                try {
                  await api("/auth/logout", { method: "POST", body: {} });
                  setData(null);
                  setAuth({ user: null, demo: data.demo });
                } catch (e) {
                  handleError(e);
                }
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            onClick={() => setMobileOpen(true)}
            aria-label="Открыть меню"
          >
            <Menu size={21} />
          </button>
          <div className="breadcrumbs">
            <span>Рабочее пространство</span>
            <ChevronRight size={13} />
            <strong>
              {page === "settings" ? "Настройки" : activeNav?.[2]}
            </strong>
            {selectedTopic && (
              <>
                <ChevronRight size={13} />
                <span>Тема</span>
              </>
            )}
          </div>
          <div className="topbar-actions">
            <div className="global-search">
              <Search size={16} />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage("forum");
                  setTab("topics");
                  setSelectedTopic(null);
                }}
                placeholder="Поиск по форуму..."
                aria-label="Поиск по форуму"
              />
              <kbd>⌘ K</kbd>
            </div>
            <span className="topbar-divider" />
            <button
              className={`icon-btn notification ${activityOpen ? "selected" : ""}`}
              aria-label="Последняя активность"
              onClick={() => setActivityOpen(!activityOpen)}
            >
              <Bell size={19} />
              <i />
            </button>
            <Avatar name={user.name} small />
          </div>
          {activityOpen && (
            <div className="notification-popover">
              <div className="popover-title">
                <h3>Последние обсуждения</h3>
                <button
                  className="icon-btn"
                  aria-label="Закрыть"
                  onClick={() => setActivityOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              {topics.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    openTopic(t.id);
                    setActivityOpen(false);
                  }}
                >
                  <MessageSquare size={17} />
                  <span>
                    <strong>{t.title}</strong>
                    <small>{timeAgo(t.updated_at)}</small>
                  </span>
                </button>
              ))}
              {!topics.length && <p>Обсуждений пока нет</p>}
            </div>
          )}
        </header>
        {data.demo && (
          <div className="demo-banner">
            <span>
              <Sparkles size={13} />
              <strong>Демопространство</strong>
              <span>Изолированная тестовая база. ВК не подключён.</span>
            </span>
            <button onClick={() => setModal({ kind: "help" })}>
              Как подключить
              <ArrowUpRight size={12} />
            </button>
          </div>
        )}
        <main className="content">
          {selectedTopic && page === "forum" ? (
            <TopicView
              topic={selectedTopic}
              data={data}
              can={can}
              onBack={() => {
                setSelectedTopic(null);
                loadTopics();
              }}
              onEdit={() =>
                setModal({
                  kind: "topic",
                  data: {
                    ...selectedTopic,
                    tags: selectedTopic.tags.map((t) => t.id),
                  },
                })
              }
              onStatus={(key, value) =>
                mutate(
                  `/topics/${selectedTopic.id}`,
                  "PATCH",
                  { [key]: value },
                  "Статус темы обновлён",
                  false,
                ).catch(() => {})
              }
              onDelete={() =>
                confirmDelete(
                  "Удалить тему и все её ответы?",
                  `/topics/${selectedTopic.id}`,
                  () => setSelectedTopic(null),
                )
              }
              onReply={async (body) =>
                mutate(
                  `/topics/${selectedTopic.id}/replies`,
                  "POST",
                  { body },
                  "Ответ опубликован",
                  false,
                )
              }
              onDeleteReply={(id) =>
                confirmDelete("Удалить ответ?", `/replies/${id}`)
              }
              onEditReply={(reply) => setModal({ kind: "reply", data: reply })}
            />
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <div className="heading-overline">
                    BEE WORKSPACE <span>/</span>{" "}
                    {page === "forum" ? "ОБСУЖДЕНИЯ" : "УПРАВЛЕНИЕ"}
                  </div>
                  <h1>
                    {page === "forum"
                      ? currentSection?.name || "Форум команды"
                      : page === "dashboard"
                        ? "Хорошего дня, " + user.name.split(" ")[0] + " 👋"
                        : page === "settings"
                          ? "Настройки пространства"
                          : activeNav?.[2]}
                    {page === "forum" && <span className="heading-dot" />}
                  </h1>
                  <p>
                    {
                      {
                        forum:
                          currentSection?.description ||
                          "Место, где рождаются идеи и команда становится ближе.",
                        dashboard:
                          "Главное о вашем пространстве. Всё важное — под рукой.",
                        admins: "Люди, которые делают ваш проект лучше.",
                        roles:
                          "Гибкий доступ и свой стиль для каждого участника.",
                        structure:
                          "Порядок в обсуждениях начинается с хорошей структуры.",
                        tags: "Добавьте контекст и цвет вашим обсуждениям.",
                        audit:
                          "Прозрачная история всех изменений в пространстве.",
                        settings:
                          "Ваш профиль, подключение и полезная информация.",
                      }[page]
                    }
                  </p>
                </div>
                <div className="heading-actions">
                  {page === "forum" && (
                    <>
                      <button
                        className="btn secondary icon-text"
                        onClick={() => setModal({ kind: "forumHelp" })}
                      >
                        <CircleHelp size={16} />
                        <span>О форуме</span>
                      </button>
                      {can("forum.write") && (
                        <button
                          className="btn primary"
                          onClick={createTopic}
                          disabled={!data.sections.length}
                        >
                          <Plus size={18} />
                          Создать тему
                        </button>
                      )}
                    </>
                  )}
                  {page === "admins" && can("admins.manage") && (
                    <button
                      className="btn primary"
                      onClick={() => setModal({ kind: "admin" })}
                    >
                      <Plus size={18} />
                      Добавить администратора
                    </button>
                  )}
                  {page === "roles" && can("roles.manage") && (
                    <button
                      className="btn primary"
                      onClick={() => setModal({ kind: "role" })}
                    >
                      <Plus size={18} />
                      Создать роль
                    </button>
                  )}
                  {page === "tags" && can("tags.manage") && (
                    <button
                      className="btn primary"
                      onClick={() => setModal({ kind: "tag" })}
                    >
                      <Plus size={18} />
                      Создать тег
                    </button>
                  )}
                  {page === "structure" && can("structure.manage") && (
                    <button
                      className="btn primary"
                      onClick={() => setModal({ kind: "category" })}
                    >
                      <Plus size={18} />
                      Добавить категорию
                    </button>
                  )}
                </div>
              </div>
              {(page === "forum" || page === "dashboard") && (
                <Stats stats={data.stats} />
              )}
              {page === "forum" && !can("forum.read") ? (
                <Empty
                  icon={LockKeyhole}
                  title="Нет доступа к форуму"
                  description="Попросите владельца выдать вашей роли право просмотра форума."
                />
              ) : (
                page === "forum" && (
                  <>
                    {!section && !search && !tag && filter === "all" && (
                      <div className="welcome-card">
                        <div className="welcome-icon">
                          <Megaphone size={25} />
                        </div>
                        <div>
                          <div className="welcome-label">
                            <span>НАШЕ ПРОСТРАНСТВО</span>
                            <span className="tiny-dot" /> Вместе лучше
                          </div>
                          <h3>Добро пожаловать в команду 🐝</h3>
                          <p>
                            Делитесь идеями, задавайте вопросы и будьте в курсе
                            главного.
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            const t = topics.find((t) => t.pinned);
                            t
                              ? openTopic(t.id)
                              : setModal({ kind: "forumHelp" });
                          }}
                        >
                          <span>Подробнее</span>
                          <ArrowUpRight size={18} />
                        </button>
                        <div className="welcome-decoration">
                          <Hexagon />
                          <Hexagon />
                        </div>
                      </div>
                    )}
                    <div className="forum-layout">
                      <div className="forum-main">
                        <div className="section-toolbar">
                          <div className="tabs">
                            <button
                              className={
                                tab === "sections" && !section && !search
                                  ? "active"
                                  : ""
                              }
                              onClick={() => {
                                setTab("sections");
                                setSection("");
                                setFilter("all");
                                setTag("");
                                setSearch("");
                              }}
                            >
                              Разделы форума
                            </button>
                            <button
                              className={
                                tab === "topics" || section || search
                                  ? "active"
                                  : ""
                              }
                              onClick={() => setTab("topics")}
                            >
                              Все темы<span>{data.stats.topics}</span>
                            </button>
                          </div>
                          <button
                            className="text-btn"
                            onClick={() => {
                              setFilter(filter === "mine" ? "all" : "mine");
                              setTab("topics");
                            }}
                          >
                            <Filter size={14} />
                            {filter === "mine" ? "Все темы" : "Мои темы"}
                          </button>
                        </div>
                        {tab === "sections" &&
                        !section &&
                        !search &&
                        !tag &&
                        filter === "all" ? (
                          <div className="category-list">
                            {data.categories.map((c) => (
                              <div className="category-group" key={c.id}>
                                <div className="category-header">
                                  <h2>{c.name}</h2>
                                  <span>
                                    {
                                      data.sections.filter(
                                        (s) => s.category_id === c.id,
                                      ).length
                                    }{" "}
                                    раздела
                                  </span>
                                  <div />
                                </div>
                                <div className="section-list">
                                  {data.sections
                                    .filter((s) => s.category_id === c.id)
                                    .map((s, i) => {
                                      const Icon =
                                        ICONS[s.icon] || MessagesSquare;
                                      const latest = topics.find(
                                        (t) => t.section_id === s.id,
                                      );
                                      return (
                                        <button
                                          className="forum-section"
                                          key={s.id}
                                          onClick={() => goSection(s.id)}
                                        >
                                          <span
                                            className={`section-icon tone-${s.icon}`}
                                          >
                                            <Icon size={22} />
                                          </span>
                                          <span className="section-info">
                                            <strong>
                                              {s.name}
                                              <ChevronRight size={14} />
                                            </strong>
                                            <span>{s.description}</span>
                                          </span>
                                          <span className="section-count">
                                            <strong>{s.topic_count}</strong>
                                            <span>темы</span>
                                          </span>
                                          <span className="section-latest">
                                            {latest ? (
                                              <>
                                                <span className="latest-title">
                                                  {latest.title}
                                                </span>
                                                <small>
                                                  <span
                                                    className="mini-avatar"
                                                    style={{
                                                      "--avatar-color":
                                                        latest.author_color ||
                                                        "#63baa6",
                                                    }}
                                                  >
                                                    {initials(
                                                      latest.display_name ||
                                                        latest.author,
                                                    )}
                                                  </span>
                                                  {timeAgo(s.last_activity)}
                                                </small>
                                              </>
                                            ) : (
                                              <small>Пока нет тем</small>
                                            )}
                                          </span>
                                          <ChevronRight
                                            size={16}
                                            className="section-arrow"
                                          />
                                        </button>
                                      );
                                    })}
                                  {!data.sections.some(
                                    (s) => s.category_id === c.id,
                                  ) && (
                                    <div className="empty-section">
                                      В этой категории пока нет разделов
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                            {!data.categories.length && (
                              <Empty
                                title="Начнём с первого раздела"
                                description="Создайте категорию и раздел в меню «Категории и разделы»."
                              />
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="topic-filters">
                              <div className="filter-chips">
                                {[
                                  ["all", "Все"],
                                  ["pinned", "Закреплённые"],
                                  ["unanswered", "Без ответов"],
                                  ["closed", "Закрытые"],
                                ].map(([id, label]) => (
                                  <button
                                    key={id}
                                    className={filter === id ? "selected" : ""}
                                    onClick={() => setFilter(id)}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                              {(section || tag) && (
                                <button
                                  className="text-btn"
                                  onClick={() => {
                                    setSection("");
                                    setTag("");
                                  }}
                                >
                                  <X size={13} />
                                  Сбросить
                                </button>
                              )}
                            </div>
                            {topicLoading ? (
                              <div className="loading-inline">
                                <Spinner />
                              </div>
                            ) : (
                              <TopicList
                                topics={topics}
                                openTopic={openTopic}
                              />
                            )}
                          </>
                        )}
                        {tab === "sections" &&
                          !section &&
                          !search &&
                          !tag &&
                          filter === "all" && (
                            <div className="recent-section">
                              <div className="block-heading">
                                <h2>
                                  Последние обсуждения{" "}
                                  <span className="live-dot" />
                                </h2>
                                <button
                                  className="text-btn"
                                  onClick={() => setTab("topics")}
                                >
                                  Все темы
                                  <ArrowRight size={14} />
                                </button>
                              </div>
                              <TopicList
                                topics={topics.slice(0, 4)}
                                openTopic={openTopic}
                              />
                            </div>
                          )}
                      </div>
                      <aside className="forum-aside">
                        <div className="aside-card quick-card">
                          <div className="aside-title">
                            <Sparkles size={16} />
                            <h3>Быстрый доступ</h3>
                          </div>
                          {can("forum.write") && (
                            <button onClick={createTopic}>
                              <Plus size={16} />
                              <span>Новая тема</span>
                              <ChevronRight size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setFilter("pinned");
                              setTab("topics");
                              setSection("");
                            }}
                          >
                            <Pin size={16} />
                            <span>Закреплённые темы</span>
                            <ChevronRight size={14} />
                          </button>
                          <button
                            onClick={() => {
                              setFilter("mine");
                              setTab("topics");
                              setSection("");
                            }}
                          >
                            <MessageSquare size={16} />
                            <span>Мои обсуждения</span>
                            <ChevronRight size={14} />
                          </button>
                        </div>
                        <div className="aside-card">
                          <div className="aside-title">
                            <Tags size={16} />
                            <h3>Теги обсуждений</h3>
                            {can("tags.manage") && (
                              <button
                                className="icon-btn"
                                aria-label="Управление тегами"
                                onClick={() => nav("tags")}
                              >
                                <ArrowUpRight size={14} />
                              </button>
                            )}
                          </div>
                          <div className="tags-cloud">
                            {data.tags.map((t) => (
                              <button
                                key={t.id}
                                onClick={() => {
                                  setTag(t.id);
                                  setTab("topics");
                                  setSection("");
                                }}
                              >
                                <Badge color={t.color}>
                                  <span className="tag-dot" />
                                  {t.name}
                                </Badge>
                              </button>
                            ))}
                            {!data.tags.length && (
                              <span className="muted">Пока нет тегов</span>
                            )}
                          </div>
                        </div>
                        <div className="aside-card team-aside">
                          <div className="aside-title">
                            <Users size={16} />
                            <h3>Наша команда</h3>
                            <span className="subtle-count">
                              {data.stats.admins}
                            </span>
                          </div>
                          {data.admins
                            .filter((a) => a.active)
                            .slice(0, 4)
                            .map((a) => (
                              <div className="team-member" key={a.vk_username}>
                                <div className="avatar-wrap">
                                  <Avatar
                                    small
                                    name={a.display_name || a.vk_username}
                                    color={a.color}
                                  />
                                </div>
                                <div>
                                  <strong>
                                    {a.display_name || a.vk_username}
                                  </strong>
                                  <small style={{ color: a.color }}>
                                    {a.role_name}
                                  </small>
                                </div>
                                {a.vk_username === user.username && (
                                  <span className="you-label">Вы</span>
                                )}
                              </div>
                            ))}
                          {can("admins.manage") && (
                            <button
                              className="team-link"
                              onClick={() => nav("admins")}
                            >
                              Вся команда
                              <ArrowRight size={14} />
                            </button>
                          )}
                        </div>
                        <div className="aside-tip">
                          <span>✦</span>
                          <p>
                            Хорошая идея становится
                            <br />
                            лучше, когда ею делятся.
                          </p>
                          <small>МАЛЕНЬКИЕ ШАГИ. БОЛЬШИЕ ДЕЛА.</small>
                        </div>
                      </aside>
                    </div>
                  </>
                )
              )}
              {page === "dashboard" && (
                <div className="dashboard-grid">
                  <section>
                    <div className="block-heading">
                      <h2>Обсуждения команды</h2>
                      <button className="text-btn" onClick={() => nav("forum")}>
                        Открыть форум
                        <ArrowRight size={14} />
                      </button>
                    </div>
                    <TopicList
                      topics={topics.slice(0, 6)}
                      openTopic={openTopic}
                    />
                  </section>
                  <div className="aside-card">
                    <div className="aside-title">
                      <ShieldCheck size={18} />
                      <h3>Ваш доступ</h3>
                    </div>
                    <Badge color={user.color}>{user.prefix || user.role}</Badge>
                    <h3 className="access-name">{user.name}</h3>
                    <p className="muted">@{user.username}</p>
                    <div className="access-list">
                      {user.permissions.map((p) => (
                        <span key={p}>
                          <Check size={14} />
                          {PERMISSION_LABELS[p]?.[0]}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {page === "admins" && (
                <Admins
                  data={data}
                  user={user}
                  edit={(a) => setModal({ kind: "admin", data: a })}
                  remove={(a) =>
                    confirmDelete(
                      `Удалить @${a.vk_username} из команды?`,
                      `/admins/${a.vk_username}`,
                    )
                  }
                />
              )}
              {page === "roles" && (
                <Roles
                  data={data}
                  edit={(r) => setModal({ kind: "role", data: r })}
                  remove={(r) =>
                    confirmDelete(`Удалить роль «${r.name}»?`, `/roles/${r.id}`)
                  }
                />
              )}
              {page === "structure" && (
                <Structure
                  data={data}
                  editCategory={(c) => setModal({ kind: "category", data: c })}
                  editSection={(s) => setModal({ kind: "section", data: s })}
                  addSection={(c) =>
                    setModal({ kind: "section", data: { category_id: c.id } })
                  }
                  removeCategory={(c) =>
                    confirmDelete(
                      `Удалить категорию «${c.name}»?`,
                      `/categories/${c.id}`,
                    )
                  }
                  removeSection={(s) =>
                    confirmDelete(
                      `Удалить раздел «${s.name}»?`,
                      `/sections/${s.id}`,
                    )
                  }
                />
              )}
              {page === "tags" && (
                <div className="tags-page">
                  <div className="info-strip">
                    <Tags size={19} />
                    <div>
                      <strong>Небольшие детали. Больше порядка.</strong>
                      <p>
                        Используйте теги, чтобы выделять важное и быстрее
                        находить нужные обсуждения.
                      </p>
                    </div>
                  </div>
                  <div className="tags-grid">
                    {data.tags.map((t) => (
                      <div className="tag-manage-card" key={t.id}>
                        <span
                          className="tag-card-icon"
                          style={{ color: t.color, background: `${t.color}15` }}
                        >
                          <Hash size={21} />
                        </span>
                        <div>
                          <Badge color={t.color}>{t.name}</Badge>
                          <small>{t.color.toUpperCase()}</small>
                        </div>
                        <button
                          className="icon-btn"
                          aria-label={`Изменить тег ${t.name}`}
                          onClick={() => setModal({ kind: "tag", data: t })}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="icon-btn danger-hover"
                          aria-label={`Удалить тег ${t.name}`}
                          onClick={() =>
                            confirmDelete(
                              `Удалить тег «${t.name}»?`,
                              `/tags/${t.id}`,
                            )
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                    <button
                      className="new-tag-card"
                      onClick={() => setModal({ kind: "tag" })}
                    >
                      <Plus size={21} />
                      Новый тег
                    </button>
                  </div>
                </div>
              )}
              {page === "audit" && (
                <div className="panel audit-panel">
                  <div className="table-toolbar">
                    <span>
                      <History size={17} />
                      Последние 200 действий
                    </span>
                    <button
                      className="btn secondary small-btn"
                      onClick={() =>
                        api("/audit").then(setAuditLogs).catch(handleError)
                      }
                    >
                      <RefreshCw size={14} />
                      Обновить
                    </button>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>ДЕЙСТВИЕ</th>
                          <th>УЧАСТНИК</th>
                          <th>ОБЪЕКТ</th>
                          <th>ВРЕМЯ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditLogs.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <span className="audit-action">
                                <span className="audit-dot" />
                                {a.action}
                              </span>
                            </td>
                            <td>
                              <span className="username">@{a.actor}</span>
                            </td>
                            <td className="audit-target">{a.target}</td>
                            <td className="muted nowrap">
                              {dateFull(a.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!auditLogs.length && (
                    <Empty
                      icon={History}
                      title="Чистая история"
                      description="Действия команды будут появляться здесь."
                    />
                  )}
                </div>
              )}
              {page === "settings" && (
                <SettingsPage
                  data={data}
                  showHelp={() => setModal({ kind: "help" })}
                  notify={notify}
                />
              )}
            </>
          )}
          <footer className="page-footer">
            <span>
              <img src="/bee.svg" alt="" /> BEE Admin <i>·</i> Пространство
              вашей команды
            </span>
            <span>
              <span className={`status-dot ${data.demo ? "amber" : ""}`} />
              {data.demo ? "Деморежим" : "Система работает"}
              <span className="footer-version">v1.0</span>
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className={`toast ${toast.error ? "error" : ""}`} role="status">
          {toast.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
          <button
            className="icon-btn"
            onClick={() => setToast(null)}
            aria-label="Закрыть уведомление"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {modal && (
        <EditorModal
          modal={modal}
          data={data}
          onClose={() => setModal(null)}
          mutate={mutate}
          can={can}
          notify={notify}
          onTopicCreated={openTopic}
        />
      )}
    </div>
  );
}

function Stats({ stats }) {
  return (
    <div className="stats-grid">
      {[
        [MessagesSquare, "Всего тем", stats.topics, "Обсуждаем важное", "gold"],
        [
          MessageSquare,
          "Ответов в темах",
          stats.replies,
          "Находим решения вместе",
          "green",
        ],
        [
          Users,
          "В команде",
          stats.admins,
          "Люди, на которых можно положиться",
          "purple",
        ],
        [
          ChartNoAxesCombined,
          "Новых тем сегодня",
          stats.today,
          "Пространство живёт",
          "blue",
        ],
      ].map(([Icon, label, value, desc, tone]) => (
        <div className={`stat-card ${tone}`} key={label}>
          <div className="stat-top">
            <span>{label}</span>
            <Icon size={17} />
          </div>
          <div className="stat-value">
            {value}
            <span className="stat-line">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
          <p>{desc}</p>
        </div>
      ))}
    </div>
  );
}
function TopicList({ topics, openTopic }) {
  return (
    <div className="topic-list panel">
      {topics.map((t) => (
        <button
          className="topic-row"
          key={t.id}
          onClick={() => openTopic(t.id)}
        >
          <span className={`topic-status ${t.pinned ? "pinned" : ""}`}>
            {t.pinned ? (
              <Pin size={17} />
            ) : t.closed ? (
              <LockKeyhole size={17} />
            ) : (
              <MessageSquare size={18} />
            )}
          </span>
          <span className="topic-info">
            <span className="topic-title">
              {t.title}
              {t.closed === 1 && <LockKeyhole size={12} />}
            </span>
            <span className="topic-meta">
              <span>{t.section_name}</span>
              <span>·</span>
              <span>{t.display_name || t.author}</span>
              <span>·</span>
              <span>{timeAgo(t.updated_at)}</span>
            </span>
          </span>
          <span className="topic-tags">
            {t.tags?.slice(0, 1).map((tag) => (
              <Badge key={tag.id} color={tag.color}>
                {tag.name}
              </Badge>
            ))}
          </span>
          <span className="topic-count">
            <MessageSquare size={14} />
            {t.reply_count}
          </span>
          <span className="topic-views">
            <Eye size={14} />
            {t.views}
          </span>
          <ChevronRight size={14} className="row-chevron" />
        </button>
      ))}
      {!topics.length && (
        <Empty
          title="Пока тихо"
          description="Тем не найдено. Измените фильтры или начните новое обсуждение."
        />
      )}
    </div>
  );
}

function TopicView({
  topic,
  data,
  can,
  onBack,
  onEdit,
  onStatus,
  onDelete,
  onReply,
  onDeleteReply,
  onEditReply,
}) {
  const [body, setBody] = useState(""),
    [busy, setBusy] = useState(false);
  const section = data.sections.find((s) => s.id === topic.section_id);
  const canEdit =
    can("forum.moderate") ||
    (topic.author === data.user.username &&
      can("forum.write") &&
      !topic.closed);
  async function submit(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await onReply(body);
      setBody("");
    } catch {
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="topic-detail">
      <button className="text-btn back-btn" onClick={onBack}>
        <ArrowLeft size={16} />
        Назад к обсуждениям
      </button>
      <div className="topic-detail-heading">
        <div className="detail-section">
          <MessagesSquare size={15} />
          {section?.name || "Форум"}
          <ChevronRight size={12} />
          <span>Обсуждение</span>
        </div>
        <div className="detail-title-line">
          <h1>{topic.title}</h1>
          <div className="detail-actions">
            {canEdit && (
              <button
                className="icon-btn"
                aria-label="Редактировать тему"
                title="Редактировать"
                onClick={onEdit}
              >
                <Pencil size={17} />
              </button>
            )}
            {can("forum.moderate") && (
              <>
                <button
                  className={`icon-btn ${topic.pinned ? "gold-text" : ""}`}
                  aria-label={
                    topic.pinned ? "Открепить тему" : "Закрепить тему"
                  }
                  title={topic.pinned ? "Открепить" : "Закрепить"}
                  onClick={() => onStatus("pinned", !topic.pinned)}
                >
                  <Pin size={17} />
                </button>
                <button
                  className={`icon-btn ${topic.closed ? "gold-text" : ""}`}
                  aria-label={topic.closed ? "Открыть тему" : "Закрыть тему"}
                  title={topic.closed ? "Открыть тему" : "Закрыть тему"}
                  onClick={() => onStatus("closed", !topic.closed)}
                >
                  <LockKeyhole size={17} />
                </button>
                <button
                  className="icon-btn danger-hover"
                  aria-label="Удалить тему"
                  title="Удалить"
                  onClick={onDelete}
                >
                  <Trash2 size={17} />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="detail-meta">
          {topic.pinned === 1 && (
            <Badge>
              <Pin size={11} />
              Закреплено
            </Badge>
          )}
          {topic.closed === 1 && (
            <Badge color="#a4acb6">
              <LockKeyhole size={11} />
              Закрыто
            </Badge>
          )}
          {topic.tags.map((t) => (
            <Badge key={t.id} color={t.color}>
              {t.name}
            </Badge>
          ))}
          <span>
            <Eye size={14} />
            {topic.views} просмотров
          </span>
          <span>
            <MessageSquare size={14} />
            {topic.replies.length} ответов
          </span>
        </div>
      </div>
      <article className="post-card">
        <div className="post-author">
          <Avatar
            name={topic.display_name || topic.author}
            color={topic.author_color}
          />
          <div>
            <strong>
              {topic.display_name || topic.author}
              <Badge color={topic.author_color}>
                {topic.author_prefix || "УЧАСТНИК"}
              </Badge>
            </strong>
            <small>
              @{topic.author} <span>·</span> {dateFull(topic.created_at)}
            </small>
          </div>
          <span className="post-number">#1</span>
        </div>
        <div className="post-body">{topic.body}</div>
      </article>
      <div className="block-heading replies-heading">
        <h2>
          Ответы <span className="subtle-count">{topic.replies.length}</span>
        </h2>
        <span className="muted">По порядку публикации</span>
      </div>
      {topic.replies.map((r, i) => (
        <article className="post-card reply-card" key={r.id}>
          <div className="post-author">
            <Avatar name={r.display_name || r.author} color={r.author_color} />
            <div>
              <strong>
                {r.display_name || r.author}
                <Badge color={r.author_color}>
                  {r.author_prefix || "УЧАСТНИК"}
                </Badge>
              </strong>
              <small>{dateFull(r.created_at)}</small>
            </div>
            <div className="reply-actions">
              {(can("forum.moderate") ||
                (r.author === data.user.username &&
                  !topic.closed &&
                  can("forum.write"))) && (
                <button
                  className="icon-btn"
                  aria-label="Редактировать ответ"
                  onClick={() => onEditReply(r)}
                >
                  <Pencil size={14} />
                </button>
              )}
              {can("forum.moderate") && (
                <button
                  className="icon-btn danger-hover"
                  aria-label="Удалить ответ"
                  onClick={() => onDeleteReply(r.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
              <span className="post-number">#{i + 2}</span>
            </div>
          </div>
          <div className="post-body">{r.body}</div>
        </article>
      ))}
      {topic.closed ? (
        <div className="closed-notice">
          <LockKeyhole size={19} />
          <div>
            <strong>Обсуждение завершено</strong>
            <p>
              Тема закрыта для новых ответов. Модератор может открыть её снова.
            </p>
          </div>
        </div>
      ) : can("forum.write") ? (
        <form className="reply-composer panel" onSubmit={submit}>
          <div className="composer-title">
            <Avatar small name={data.user.name} />
            <strong>Присоединяйтесь к обсуждению</strong>
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Напишите ваш ответ..."
            required
            maxLength={15000}
            rows={5}
          />
          <div className="composer-footer">
            <span>Будьте внимательны и уважительны к коллегам.</span>
            <button className="btn primary" disabled={busy || !body.trim()}>
              {busy ? <Spinner /> : <Send size={16} />}Отправить ответ
            </button>
          </div>
        </form>
      ) : (
        <div className="closed-notice">
          <LockKeyhole size={18} />
          Ваша роль не разрешает публиковать ответы.
        </div>
      )}
    </div>
  );
}

function Admins({ data, user, edit, remove }) {
  const [search, setSearch] = useState("");
  const list = data.admins.filter((a) =>
    `${a.display_name} ${a.vk_username}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <div className="mini-stats">
        <div>
          <Users size={18} />
          <span>Всего участников</span>
          <strong>{data.admins.length}</strong>
        </div>
        <div>
          <CheckCircle2 size={18} />
          <span>С доступом</span>
          <strong>{data.admins.filter((a) => a.active).length}</strong>
        </div>
        <div>
          <ShieldCheck size={18} />
          <span>Ролей в команде</span>
          <strong>{data.roles.length}</strong>
        </div>
      </div>
      <div className="panel">
        <div className="table-toolbar">
          <div className="local-search">
            <Search size={16} />
            <input
              placeholder="Найти участника..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Найти администратора"
            />
          </div>
          <span className="muted">{list.length} участников</span>
        </div>
        <div className="table-scroll">
          <table className="admins-table">
            <thead>
              <tr>
                <th>УЧАСТНИК</th>
                <th>РОЛЬ</th>
                <th>СТАТУС</th>
                <th>ДОБАВЛЕН</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.vk_username}>
                  <td>
                    <div className="table-person">
                      <Avatar
                        name={a.display_name || a.vk_username}
                        color={a.color}
                      />
                      <div>
                        <strong>
                          {a.display_name || a.vk_username}
                          {a.vk_username === user.username && (
                            <span className="you-label">Вы</span>
                          )}
                        </strong>
                        <span>@{a.vk_username}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge color={a.color}>{a.prefix || a.role_name}</Badge>
                    <span className="role-table-name">{a.role_name}</span>
                  </td>
                  <td>
                    <span
                      className={`status-label ${a.active ? "" : "inactive"}`}
                    >
                      <i />
                      {a.active ? "Активен" : "Заблокирован"}
                    </span>
                  </td>
                  <td className="muted">
                    {a.created_at
                      ? new Date(
                          a.created_at.replace(" ", "T") + "Z",
                        ).toLocaleDateString("ru-RU")
                      : "—"}
                  </td>
                  <td>
                    <div className="row-actions">
                      {a.vk_username === "kalashnikov3002" ? (
                        <span title="Владелец защищён">
                          <LockKeyhole size={16} />
                        </span>
                      ) : (
                        a.vk_username !== user.username && (
                          <>
                            <button
                              className="icon-btn"
                              aria-label={`Изменить ${a.vk_username}`}
                              onClick={() => edit(a)}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              className="icon-btn danger-hover"
                              aria-label={`Удалить ${a.vk_username}`}
                              onClick={() => remove(a)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.length && (
          <Empty
            icon={Users}
            title="Участники не найдены"
            description="Попробуйте другой username или имя."
          />
        )}
      </div>
      <div className="bottom-note">
        <ShieldCheck size={16} />
        Владелец @kalashnikov3002 всегда имеет полный доступ. Его нельзя удалить
        или заблокировать.
      </div>
    </>
  );
}
function Roles({ data, edit, remove }) {
  return (
    <>
      <div className="info-strip">
        <ShieldCheck size={20} />
        <div>
          <strong>Нужные права — нужным людям</strong>
          <p>
            Настройте доступ к разделам и действиям, задайте цвет роли и префикс
            в обсуждениях.
          </p>
        </div>
      </div>
      <div className="roles-grid">
        {data.roles.map((r) => (
          <div
            className="role-card"
            key={r.id}
            style={{ "--role-color": r.color }}
          >
            <div className="role-card-header">
              <span className="role-symbol">
                <ShieldCheck size={23} />
              </span>
              <Badge color={r.color}>{r.prefix || r.name}</Badge>
              {r.id === "owner" ? (
                <LockKeyhole size={15} />
              ) : (
                <button
                  className="icon-btn"
                  aria-label={`Изменить роль ${r.name}`}
                  onClick={() => edit(r)}
                >
                  <Pencil size={15} />
                </button>
              )}
            </div>
            <h2>{r.name}</h2>
            <p>
              {data.admins.filter((a) => a.role_id === r.id).length} участников{" "}
              <span>·</span> {r.permissions.length} разрешений
            </p>
            <div className="role-permissions">
              {Object.entries(PERMISSION_LABELS).map(([id, [label]]) => (
                <div
                  className={r.permissions.includes(id) ? "enabled" : ""}
                  key={id}
                >
                  {r.permissions.includes(id) ? (
                    <Check size={14} />
                  ) : (
                    <span className="permission-minus">—</span>
                  )}
                  {label}
                </div>
              ))}
            </div>
            <div className="role-card-footer">
              {r.id === "owner" ? (
                <span>
                  <LockKeyhole size={12} />
                  Защищённая роль
                </span>
              ) : (
                <>
                  <button className="text-btn" onClick={() => edit(r)}>
                    Настроить роль
                    <ArrowRight size={14} />
                  </button>
                  {r.id !== "member" && (
                    <button
                      className="icon-btn danger-hover"
                      aria-label={`Удалить роль ${r.name}`}
                      onClick={() => remove(r)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
function Structure({
  data,
  editCategory,
  editSection,
  addSection,
  removeCategory,
  removeSection,
}) {
  return (
    <div className="structure-list">
      {data.categories.map((c) => (
        <div className="panel structure-category" key={c.id}>
          <div className="structure-category-head">
            <span className="category-folder">
              <FolderTree size={22} />
            </span>
            <div>
              <h2>{c.name}</h2>
              <p>{c.description || "Категория форума"}</p>
            </div>
            <div className="row-actions">
              <button
                className="btn secondary small-btn"
                onClick={() => addSection(c)}
              >
                <Plus size={14} />
                Раздел
              </button>
              <button
                className="icon-btn"
                aria-label="Изменить категорию"
                onClick={() => editCategory(c)}
              >
                <Pencil size={15} />
              </button>
              <button
                className="icon-btn danger-hover"
                aria-label="Удалить категорию"
                onClick={() => removeCategory(c)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
          {data.sections
            .filter((s) => s.category_id === c.id)
            .map((s) => {
              const Icon = ICONS[s.icon] || MessagesSquare;
              return (
                <div className="structure-section" key={s.id}>
                  <span className={`section-icon tone-${s.icon}`}>
                    <Icon size={20} />
                  </span>
                  <div>
                    <strong>{s.name}</strong>
                    <p>{s.description}</p>
                  </div>
                  <span className="muted">{s.topic_count} тем</span>
                  <div className="row-actions">
                    <button
                      className="icon-btn"
                      aria-label="Изменить раздел"
                      onClick={() => editSection(s)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="icon-btn danger-hover"
                      aria-label="Удалить раздел"
                      onClick={() => removeSection(s)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          {!data.sections.some((s) => s.category_id === c.id) && (
            <div className="empty-section">
              Нет разделов. Нажмите «+ Раздел», чтобы добавить первый.
            </div>
          )}
        </div>
      ))}
      {!data.categories.length && (
        <Empty
          icon={FolderTree}
          title="Создайте структуру форума"
          description="Начните с категории, а затем добавьте в неё разделы для обсуждений."
        />
      )}
      <div className="bottom-note">
        <CircleHelp size={16} />
        Непустую категорию или раздел удалить нельзя. Сначала перенесите или
        удалите содержимое.
      </div>
    </div>
  );
}
function SettingsPage({ data, showHelp, notify }) {
  const u = data.user;
  return (
    <div className="settings-grid">
      <div className="panel settings-card">
        <div className="aside-title">
          <Users size={18} />
          <h3>Ваш профиль</h3>
        </div>
        <div className="settings-profile">
          <Avatar name={u.name} color={u.color} />
          <div>
            <h2>{u.name}</h2>
            <span>@{u.username}</span>
          </div>
          <Badge color={u.color}>{u.role}</Badge>
        </div>
        <div className="setting-row">
          <span>Способ входа</span>
          <strong>ВКонтакте · одноразовый код</strong>
        </div>
        <div className="setting-row">
          <span>Длительность сессии</span>
          <strong>7 дней</strong>
        </div>
        <div className="setting-row">
          <span>Права доступа</span>
          <strong>
            {u.isOwner ? "Полный доступ" : `${u.permissions.length} разрешений`}
          </strong>
        </div>
        <button
          className="btn secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`@${u.username}`);
              notify("Username скопирован");
            } catch {
              notify("Не удалось скопировать username", true);
            }
          }}
        >
          <Copy size={14} />
          Скопировать username
        </button>
      </div>
      <div className="panel settings-card">
        <div className="aside-title">
          <Globe size={18} />
          <h3>Подключение</h3>
        </div>
        <div className="connection-status">
          <span className={`status-dot ${data.demo ? "amber" : ""}`} />
          <div>
            <strong>
              {data.demo
                ? "Демонстрационное пространство"
                : "Рабочее пространство"}
            </strong>
            <p>
              {data.demo
                ? "Локальная база данных. Реальные данные не затрагиваются."
                : "Данные сохраняются в подключённую LibSQL-базу."}
            </p>
          </div>
        </div>
        <div className="setting-row">
          <span>База данных</span>
          <Badge color={data.demo ? "#e7b45a" : "#63baa6"}>
            {data.demo ? "Локальная · DEMO" : "LibSQL"}
          </Badge>
        </div>
        <div className="setting-row">
          <span>Коды ВКонтакте</span>
          <strong>
            {data.demo ? "Не отправляются" : "Отправка через API ВК"}
          </strong>
        </div>
        <button className="btn secondary" onClick={showHelp}>
          <BookOpen size={15} />
          Инструкция по подключению
          <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="panel settings-card help-card">
        <div className="aside-title">
          <CircleHelp size={18} />
          <h3>Как устроен доступ</h3>
        </div>
        <p>
          Владелец добавляет username участника в команду и назначает ему роль.
          При входе участник получает шестизначный код в личные сообщения
          ВКонтакте.
        </p>
        <p>
          Сообществу бота нужно разрешить писать вам сообщения. Код действует 5
          минут и может быть использован только один раз.
        </p>
        <div className="bottom-note">
          <LockKeyhole size={16} />
          Никому не сообщайте коды входа, даже администраторам.
        </div>
      </div>
    </div>
  );
}

function EditorModal({
  modal,
  data,
  onClose,
  mutate,
  can,
  notify,
  onTopicCreated,
}) {
  const { kind } = modal;
  const existing = modal.data || {};
  const [form, setForm] = useState({
    name: "",
    description: "",
    title: "",
    body: "",
    color: COLORS[0],
    prefix: "",
    permissions: ["forum.read", "forum.write"],
    category_id: data.categories[0]?.id || "",
    section_id: data.sections[0]?.id || "",
    role_id: "member",
    username: "",
    tags: [],
    icon: "messages",
    position: 0,
    ...existing,
    active: existing.active === undefined ? true : !!existing.active,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value)
        ? f[key].filter((x) => x !== value)
        : [...f[key], value],
    }));
  const isEdit = !!existing.id || (kind === "admin" && !!existing.vk_username);
  const TITLES = {
    topic: isEdit ? "Редактировать тему" : "Новое обсуждение",
    role: isEdit ? "Настройка роли" : "Новая роль",
    category: isEdit ? "Редактировать категорию" : "Новая категория",
    section: isEdit ? "Редактировать раздел" : "Новый раздел",
    tag: isEdit ? "Редактировать тег" : "Новый тег",
    admin: isEdit ? "Управление доступом" : "Пригласить в команду",
    reply: "Редактировать ответ",
    confirm: "Подтвердите действие",
    help: "Подключение пространства",
    forumHelp: "Место для вашей команды",
  };
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (kind === "confirm") {
        await modal.onConfirm();
        return;
      }
      const resources = {
        topic: "topics",
        role: "roles",
        category: "categories",
        section: "sections",
        tag: "tags",
        admin: "admins",
        reply: "replies",
      };
      let body = form;
      if (kind === "topic")
        body = {
          title: form.title,
          body: form.body,
          section_id: form.section_id,
          tags: form.tags,
        };
      if (kind === "admin")
        body = isEdit
          ? { role_id: form.role_id, active: form.active }
          : { username: form.username, name: form.name, role_id: form.role_id };
      const id = kind === "admin" ? existing.vk_username : existing.id;
      const result = await mutate(
        `/${resources[kind]}${isEdit ? "/" + id : ""}`,
        isEdit ? "PATCH" : "POST",
        body,
        isEdit ? "Изменения сохранены" : "Готово! Запись создана",
      );
      if (kind === "topic" && !isEdit) onTopicCreated(result.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (kind === "help" || kind === "forumHelp")
    return (
      <Modal title={TITLES[kind]} onClose={onClose}>
        <div className="help-content">
          {kind === "help" ? (
            <>
              <div className="help-callout">
                <Globe size={22} />
                <p>
                  Сейчас{" "}
                  {data.demo
                    ? "включён деморежим с отдельной локальной базой"
                    : "используется рабочая база LibSQL"}
                  . Настройки подключения хранятся только на сервере.
                </p>
              </div>
              <ol>
                <li>
                  <strong>Настройте окружение</strong>
                  <p>
                    В серверном файле <code>.env</code> задайте DATABASE_URL,
                    DATABASE_AUTH_TOKEN и VK_TOKEN из layero.json. TOKEN — ключ
                    базы, URL — адрес базы.
                  </p>
                </li>
                <li>
                  <strong>Разрешите сообщения ВК</strong>
                  <p>
                    Включите сообщения сообщества и разрешите боту писать вам.
                    Токену нужны права на messages и users.get.
                  </p>
                </li>
                <li>
                  <strong>Включите рабочий режим</strong>
                  <p>
                    Установите <code>DEMO_MODE=false</code>, выполните{" "}
                    <code>npm run build</code> и <code>npm start</code>.
                    Используйте HTTPS.
                  </p>
                </li>
                <li>
                  <strong>Войдите как владелец</strong>
                  <p>
                    Введите <code>@kalashnikov3002</code>. Код придёт в личные
                    сообщения ВК, после входа можно добавлять команду.
                  </p>
                </li>
              </ol>
              <div className="inline-info">
                Подробная инструкция, требования и команды запуска — в README.md
                проекта. Из этой среды сетевые обращения к ВК и внешней БД
                недоступны.
              </div>
            </>
          ) : (
            <>
              <div className="help-callout">
                <MessagesSquare size={25} />
                <p>
                  Общее место для рабочих вопросов, важных обновлений и хороших
                  идей.
                </p>
              </div>
              <ol>
                <li>
                  <strong>Выберите раздел</strong>
                  <p>
                    Категории помогают держать порядок. Найдите подходящий
                    раздел для обсуждения.
                  </p>
                </li>
                <li>
                  <strong>Начните разговор</strong>
                  <p>
                    Создайте тему, добавьте понятный заголовок и теги. Коллеги
                    смогут ответить прямо в обсуждении.
                  </p>
                </li>
                <li>
                  <strong>Управляйте важным</strong>
                  <p>
                    Модераторы могут закреплять темы и закрывать завершённые
                    обсуждения. Все действия попадают в журнал.
                  </p>
                </li>
              </ol>
            </>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn primary" onClick={onClose}>
            Всё понятно
            <Check size={16} />
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={TITLES[kind]}
      subtitle={
        kind === "topic"
          ? "Хорошее обсуждение начинается с понятного вопроса."
          : kind === "admin"
            ? "Участник войдёт с помощью кода в личных сообщениях ВК."
            : kind === "role"
              ? "Определите, что сможет делать участник с этой ролью."
              : undefined
      }
      onClose={onClose}
      wide={kind === "topic" || kind === "role"}
    >
      <form onSubmit={submit}>
        <div className="modal-body">
          {kind === "confirm" && (
            <div className="confirm-content">
              <div className="danger-icon">
                <Trash2 size={25} />
              </div>
              <h3>{modal.title}</h3>
              <p>
                Это действие нельзя отменить. Связанные данные могут быть
                удалены.
              </p>
            </div>
          )}
          {kind === "topic" && (
            <>
              <Field label="Название темы">
                <input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="О чём будем говорить?"
                  required
                  minLength={3}
                  maxLength={180}
                />
              </Field>
              <Field label="Раздел форума">
                <select
                  value={form.section_id}
                  onChange={(e) => set("section_id", e.target.value)}
                  required
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Текст обсуждения">
                <textarea
                  value={form.body}
                  onChange={(e) => set("body", e.target.value)}
                  placeholder="Расскажите подробнее, поделитесь контекстом..."
                  rows={8}
                  required
                  maxLength={30000}
                />
              </Field>
              <div className="field">
                <span>
                  Теги <small>необязательно</small>
                </span>
                <div className="tag-selector">
                  {data.tags.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={form.tags.includes(t.id) ? "chosen" : ""}
                      onClick={() => toggle("tags", t.id)}
                    >
                      <Badge color={t.color}>
                        {form.tags.includes(t.id) && <Check size={11} />}{" "}
                        {t.name}
                      </Badge>
                    </button>
                  ))}
                  {!data.tags.length && (
                    <small className="muted">
                      Сначала создайте теги в меню управления.
                    </small>
                  )}
                </div>
              </div>
            </>
          )}
          {kind === "reply" && (
            <Field label="Текст ответа">
              <textarea
                value={form.body}
                onChange={(e) => set("body", e.target.value)}
                rows={7}
                required
                maxLength={15000}
              />
            </Field>
          )}
          {["role", "tag", "category", "section"].includes(kind) && (
            <Field
              label={
                kind === "role"
                  ? "Название роли"
                  : kind === "tag"
                    ? "Название тега"
                    : "Название"
              }
            >
              <input
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder={
                  {
                    role: "Например, старший администратор",
                    tag: "Например, Важное",
                    category: "Например, Главное",
                    section: "Например, Новости проекта",
                  }[kind]
                }
                required
                minLength={kind === "tag" ? 1 : 2}
                maxLength={kind === "tag" ? 40 : kind === "role" ? 60 : 80}
              />
            </Field>
          )}
          {["category", "section"].includes(kind) && (
            <>
              <Field label="Описание">
                <input
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  placeholder="Несколько слов о содержимом"
                  maxLength={250}
                />
              </Field>
              <Field
                label="Порядок в списке"
                hint="Чем меньше число, тем выше в списке."
              >
                <input
                  type="number"
                  value={form.position}
                  onChange={(e) => set("position", Number(e.target.value))}
                  min="0"
                  max="1000"
                  required
                />
              </Field>
            </>
          )}
          {kind === "section" && (
            <>
              <Field label="Категория">
                <select
                  value={form.category_id}
                  onChange={(e) => set("category_id", e.target.value)}
                  required
                >
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="field">
                <span>Иконка раздела</span>
                <div className="icon-selector">
                  {Object.entries(ICONS).map(([id, Icon]) => (
                    <button
                      type="button"
                      key={id}
                      className={form.icon === id ? "selected" : ""}
                      onClick={() => set("icon", id)}
                      aria-label={id}
                    >
                      <Icon size={21} />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {(kind === "tag" || kind === "role") && (
            <>
              <div className="field">
                <span>Цвет {kind === "role" ? "роли и префикса" : "тега"}</span>
                <ColorPicker
                  value={form.color}
                  onChange={(c) => set("color", c)}
                />
              </div>
              {kind === "role" && (
                <Field
                  label="Префикс в обсуждениях"
                  hint="Короткая подпись рядом с именем участника."
                >
                  <input
                    value={form.prefix}
                    onChange={(e) => set("prefix", e.target.value)}
                    placeholder="Например, SENIOR"
                    maxLength={20}
                  />
                </Field>
              )}
              <div className="preview-box">
                <span>ПРЕДПРОСМОТР</span>
                {kind === "role" ? (
                  <div>
                    <Avatar small name="Участник команды" color={form.color} />
                    <strong>Участник команды</strong>
                    <Badge color={form.color}>
                      {form.prefix || form.name || "ПРЕФИКС"}
                    </Badge>
                  </div>
                ) : (
                  <Badge color={form.color}>
                    <span className="tag-dot" />
                    {form.name || "Название тега"}
                  </Badge>
                )}
              </div>
            </>
          )}
          {kind === "role" && (
            <div className="field">
              <span>
                Права доступа <small>{form.permissions.length} выбрано</small>
              </span>
              <div className="permission-grid">
                {Object.entries(PERMISSION_LABELS).map(
                  ([id, [label, desc]]) => (
                    <label
                      key={id}
                      className={`permission-item ${form.permissions.includes(id) ? "checked" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(id)}
                        onChange={() => toggle("permissions", id)}
                        disabled={!can(id)}
                      />
                      <span className="custom-checkbox">
                        {form.permissions.includes(id) && <Check size={12} />}
                      </span>
                      <span>
                        <strong>{label}</strong>
                        <small>{desc}</small>
                      </span>
                    </label>
                  ),
                )}
              </div>
            </div>
          )}
          {kind === "admin" && (
            <>
              {isEdit ? (
                <div className="edit-person">
                  <Avatar name={existing.display_name} color={existing.color} />
                  <div>
                    <strong>{existing.display_name}</strong>
                    <p>@{existing.vk_username}</p>
                  </div>
                </div>
              ) : (
                <>
                  <Field
                    label="Username ВКонтакте"
                    hint="Короткое имя из ссылки vk.com/username, без полной ссылки."
                  >
                    <div className="input-icon">
                      <span>@</span>
                      <input
                        value={form.username}
                        onChange={(e) => set("username", e.target.value)}
                        placeholder="username"
                        required
                        minLength={3}
                        maxLength={64}
                      />
                    </div>
                  </Field>
                  <Field
                    label="Имя участника"
                    hint="Необязательно. Обновится из ВК при первом входе."
                  >
                    <input
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                      placeholder="Имя Фамилия"
                      maxLength={80}
                    />
                  </Field>
                </>
              )}
              <Field label="Роль участника">
                <select
                  value={form.role_id}
                  onChange={(e) => set("role_id", e.target.value)}
                  required
                >
                  {data.roles
                    .filter((r) => r.id !== "owner")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </Field>
              {isEdit && (
                <label className="toggle-line">
                  <span>
                    <strong>Доступ к пространству</strong>
                    <small>При отключении все сессии будут завершены</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => set("active", e.target.checked)}
                  />
                  <span className="toggle" />
                </label>
              )}
              <div className="inline-info">
                <Mail size={16} />
                {isEdit
                  ? "После изменения доступа участнику потребуется войти заново."
                  : "После добавления участник сможет запросить код входа на сайте."}
              </div>
            </>
          )}
          {error && (
            <div className="inline-error">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            disabled={busy}
          >
            Отмена
          </button>
          <button
            className={`btn ${kind === "confirm" ? "danger" : "primary"}`}
            disabled={busy}
          >
            {busy ? (
              <Spinner />
            ) : kind === "confirm" ? (
              <Trash2 size={16} />
            ) : (
              <Check size={16} />
            )}{" "}
            {kind === "confirm"
              ? "Да, удалить"
              : kind === "topic" && !isEdit
                ? "Опубликовать тему"
                : isEdit
                  ? "Сохранить изменения"
                  : "Создать"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

createRoot(document.getElementById("root")).render(<App />);
