import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { db, query, one, demo, OWNER, PERMISSIONS } from "./db.js";
import { config } from "./runtime.js";

export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const normalizeUsername = (value) =>
  String(value || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
export const validUsername = (value) =>
  /^[a-z0-9_][a-z0-9_.]{2,63}$/.test(value);
export const has = (user, permission) =>
  !!user &&
  (user.vk_username === OWNER || user.permissions.includes(permission));
export const publicUser = (user) => ({
  username: user.vk_username,
  name: user.display_name || user.vk_username,
  roleId: user.role_id,
  role: user.role_name,
  color: user.color,
  prefix: user.prefix,
  permissions: user.permissions,
  isOwner: user.vk_username === OWNER,
});
export async function getUser(username) {
  const u = await one(
    "SELECT a.*,r.name AS role_name,r.color,r.prefix,r.permissions FROM panel_admins a LEFT JOIN panel_roles r ON r.id=a.role_id WHERE a.vk_username=? AND a.active=1",
    [username],
  );
  if (!u) return null;
  let permissions = [];
  try {
    permissions = JSON.parse(u.permissions || "[]");
  } catch {
    /* default deny */
  }
  return {
    ...u,
    permissions: u.vk_username === OWNER ? PERMISSIONS : permissions,
  };
}
export async function authenticate(req, res, next) {
  try {
    if (req.cookies.bee_session) {
      const session = await one(
        "SELECT username FROM panel_sessions WHERE token_hash=? AND expires_at>?",
        [hash(req.cookies.bee_session), Date.now()],
      );
      if (session) req.user = await getUser(session.username);
    }
    next();
  } catch (error) {
    next(error);
  }
}
export const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: "Войдите в аккаунт" });
export const permit = (permission) => (req, res, next) =>
  has(req.user, permission)
    ? next()
    : res.status(403).json({ error: "Недостаточно прав для этого действия" });
export async function session(res, username) {
  const token = randomBytes(32).toString("hex");
  const maxAge = 7 * 24 * 60 * 60 * 1000;
  await query(
    "INSERT INTO panel_sessions(token_hash,username,expires_at) VALUES(?,?,?)",
    [hash(token), username, Date.now() + maxAge],
  );
  res.cookie("bee_session", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge,
    path: "/",
  });
}
export async function vk(method, params) {
  if (!config.vkToken) throw new Error("VK_TOKEN is not configured");
  const response = await fetch(`https://api.vk.com/method/${method}`, {
    method: "POST",
    body: new URLSearchParams({
      ...params,
      access_token: config.vkToken,
      v: "5.199",
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`VK transport error ${response.status}`);
  const result = await response.json();
  if (result.error)
    throw new Error(`VK API error ${Number(result.error.error_code)}`);
  return result.response;
}
const pendingLogins = new Map();
export async function startLogin(username) {
  if (pendingLogins.has(username)) return pendingLogins.get(username);
  const pending = deliverLogin(username);
  pendingLogins.set(username, pending);
  try {
    return await pending;
  } finally {
    pendingLogins.delete(username);
  }
}
async function deliverLogin(username) {
  const challengeId = randomUUID();
  const user = await getUser(username);
  // Unknown and disabled accounts get the same public response without sending any message.
  if (!user) return challengeId;
  const recent = await one(
    "SELECT id FROM panel_challenges WHERE username=? AND expires_at>?",
    [username, Date.now() + 4 * 60 * 1000],
  );
  if (recent) return recent.id;
  const code = String(randomInt(100000, 1000000));
  const vkUsers = await vk("users.get", {
    user_ids: username,
    fields: "domain",
  });
  const vkUser = vkUsers?.[0];
  if (!vkUser || vkUser.deactivated || !vkUser.id)
    throw new Error("VK user not found");
  // If a VK username changes hands, never silently transfer an existing panel account.
  if (user.vk_id && String(user.vk_id) !== String(vkUser.id))
    throw new Error("VK account identity mismatch");
  await query("DELETE FROM panel_challenges WHERE username=? OR expires_at<?", [
    username,
    Date.now(),
  ]);
  await query(
    "INSERT INTO panel_challenges(id,username,code_hash,expires_at) VALUES(?,?,?,?)",
    [
      challengeId,
      username,
      hash(`${challengeId}:${code}`),
      Date.now() + 5 * 60 * 1000,
    ],
  );
  try {
    await vk("messages.send", {
      user_id: String(vkUser.id),
      random_id: String(randomInt(1, 2147483647)),
      message: `BEE Admin\nКод входа: ${code}\nДействует 5 минут. Никому не сообщайте этот код. Если это не вы, проигнорируйте сообщение.`,
    });
    await query(
      "UPDATE panel_admins SET vk_id=?,display_name=? WHERE vk_username=?",
      [
        String(vkUser.id),
        `${vkUser.first_name} ${vkUser.last_name}`.trim(),
        username,
      ],
    );
  } catch (error) {
    await query("DELETE FROM panel_challenges WHERE id=?", [challengeId]);
    throw error;
  }
  return challengeId;
}
export async function verifyCode(id, code) {
  const tx = await db.transaction("write");
  try {
    const c = (
      await tx.execute({
        sql: "SELECT * FROM panel_challenges WHERE id=?",
        args: [id],
      })
    ).rows[0];
    if (!c || c.expires_at < Date.now() || c.attempts >= 5) {
      await tx.rollback();
      return null;
    }
    const match = timingSafeEqual(
      Buffer.from(c.code_hash),
      Buffer.from(hash(`${id}:${code}`)),
    );
    if (!match) {
      await tx.execute({
        sql: "UPDATE panel_challenges SET attempts=attempts+1 WHERE id=?",
        args: [id],
      });
      await tx.commit();
      return null;
    }
    await tx.execute({
      sql: "DELETE FROM panel_challenges WHERE id=?",
      args: [id],
    });
    await tx.commit();
    return (await getUser(c.username)) ? c.username : null;
  } finally {
    tx.close();
  }
}
