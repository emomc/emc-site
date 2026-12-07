import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { execute, queryRows, toIso, toIsoOrNull, toSqlDate } from "@/lib/db";
import type { QqProfile } from "@/lib/qq-login";

const scrypt = promisify(scryptCallback);
const verificationWindowMs = 10 * 60 * 1000;

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: string;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  role: "super" | "user";
  qqUid: string;
  qqNickname: string;
  avatarUrl: string;
  passwordLogin: boolean;
};

export type PendingRegistration = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
  bindUserId: string;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  email_verified_at: Date | string | null;
  password_reset_token_hash: string | null;
  password_reset_expires_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  role?: string | null;
  qq_uid?: string | null;
  qq_nickname?: string | null;
  avatar_url?: string | null;
  password_login?: number | boolean | null;
};

type PendingRow = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  token_hash: string;
  expires_at: Date | string;
  created_at: Date | string;
  bind_user_id?: string | null;
};

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: string;
  createdAt: string;
  role: "super" | "user";
  avatarUrl: string;
  qqBound: boolean;
  qqNickname: string;
  passwordLogin: boolean;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function mapUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email || "",
    passwordHash: row.password_hash,
    emailVerifiedAt: toIso(row.email_verified_at),
    passwordResetTokenHash: row.password_reset_token_hash,
    passwordResetExpiresAt: toIsoOrNull(row.password_reset_expires_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    role: row.role === "super" ? "super" : "user",
    qqUid: row.qq_uid || "",
    qqNickname: row.qq_nickname || "",
    avatarUrl: row.avatar_url || "",
    passwordLogin: row.password_login == null ? true : Number(row.password_login) === 1,
  };
}

function mapPending(row: PendingRow): PendingRegistration {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    tokenHash: row.token_hash,
    expiresAt: toIso(row.expires_at),
    createdAt: toIso(row.created_at),
    bindUserId: row.bind_user_id || "",
  };
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function createVerificationToken() {
  return randomBytes(32).toString("hex");
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return "scrypt$" + salt + "$" + derivedKey.toString("hex");
}

async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, salt, storedKey] = storedHash.split("$");
  if (algorithm !== "scrypt" || !salt || !storedKey) return false;
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  const expectedKey = Buffer.from(storedKey, "hex");
  return expectedKey.length === derivedKey.length && timingSafeEqual(expectedKey, derivedKey);
}

export function validateRegistration(input: { name: string; email: string; password: string }) {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (name.length < 2 || name.length > 40) return { ok: false as const, message: "昵称需要为 2 到 40 个字符。" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false as const, message: "请输入有效的邮箱地址。" };
  if (password.length < 8 || password.length > 72) return { ok: false as const, message: "密码需要为 8 到 72 个字符。" };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return { ok: false as const, message: "密码需要同时包含字母和数字。" };

  return { ok: true as const, name, email, password };
}

export function validatePassword(password: string) {
  if (password.length < 8 || password.length > 72) {
    return { ok: false as const, message: "密码需要为 8 到 72 个字符。" };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { ok: false as const, message: "密码需要同时包含字母和数字。" };
  }
  return { ok: true as const, password };
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
    role: user.role,
    avatarUrl: user.avatarUrl,
    qqBound: Boolean(user.qqUid),
    qqNickname: user.qqNickname,
    passwordLogin: user.passwordLogin,
  };
}

export async function findUserByEmail(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const rows = await queryRows<UserRow>("SELECT * FROM users WHERE email = ? LIMIT 1", [normalized]);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findUserById(id: string) {
  const rows = await queryRows<UserRow>("SELECT * FROM users WHERE id = ? LIMIT 1", [id]);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function findPendingByEmail(email: string) {
  const rows = await queryRows<PendingRow>("SELECT * FROM pending_registrations WHERE email = ? LIMIT 1", [normalizeEmail(email)]);
  return rows[0] ? mapPending(rows[0]) : null;
}

export async function getVerificationStatus(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return { status: "none" as const, expiresAt: null as string | null };
  if (await findUserByEmail(normalized)) {
    return { status: "verified" as const, expiresAt: null as string | null };
  }
  const pending = await findPendingByEmail(normalized);
  if (!pending) return { status: "none" as const, expiresAt: null as string | null };
  if (Date.now() > new Date(pending.expiresAt).getTime()) {
    return { status: "expired" as const, expiresAt: pending.expiresAt };
  }
  return { status: "pending" as const, expiresAt: pending.expiresAt };
}

export async function clearAllAccounts() {
  await execute("DELETE FROM oauth_tokens");
  await execute("DELETE FROM oauth_codes");
  await execute("DELETE FROM pending_registrations");
  await execute("DELETE FROM users");
}

export async function createPendingRegistration(input: { name: string; email: string; password: string }) {
  const email = normalizeEmail(input.email);
  const token = createVerificationToken();
  const now = new Date();
  const pending: PendingRegistration = {
    id: randomUUID(),
    name: input.name.trim(),
    email,
    passwordHash: await hashPassword(input.password),
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + verificationWindowMs).toISOString(),
    createdAt: now.toISOString(),
    bindUserId: "",
  };

  await execute("DELETE FROM pending_registrations WHERE email = ?", [email]);
  await execute(
    "INSERT INTO pending_registrations (id, name, email, password_hash, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [pending.id, pending.name, pending.email, pending.passwordHash, pending.tokenHash, toSqlDate(pending.expiresAt), toSqlDate(pending.createdAt)],
  );
  return { pending, token };
}

export async function deletePendingByEmail(email: string) {
  await execute("DELETE FROM pending_registrations WHERE email = ?", [normalizeEmail(email)]);
}

export async function refreshPendingVerification(email: string) {
  const pending = await findPendingByEmail(email);
  if (!pending) return null;

  const token = createVerificationToken();
  pending.tokenHash = hashToken(token);
  pending.expiresAt = new Date(Date.now() + verificationWindowMs).toISOString();
  await execute("UPDATE pending_registrations SET token_hash = ?, expires_at = ? WHERE id = ?", [
    pending.tokenHash,
    toSqlDate(pending.expiresAt),
    pending.id,
  ]);
  return { pending, token };
}

export async function issuePasswordReset(userId: string) {
  const user = await findUserById(userId);
  if (!user) return null;

  const token = createVerificationToken();
  user.passwordResetTokenHash = hashToken(token);
  user.passwordResetExpiresAt = new Date(Date.now() + verificationWindowMs).toISOString();
  user.updatedAt = new Date().toISOString();
  await execute(
    "UPDATE users SET password_reset_token_hash = ?, password_reset_expires_at = ?, updated_at = ? WHERE id = ?",
    [user.passwordResetTokenHash, toSqlDate(user.passwordResetExpiresAt), toSqlDate(user.updatedAt), user.id],
  );
  return { user, token };
}

export async function resetPassword(token: string, password: string) {
  const tokenHash = hashToken(token);
  const rows = await queryRows<UserRow>("SELECT * FROM users WHERE password_reset_token_hash = ? LIMIT 1", [tokenHash]);
  const user = rows[0] ? mapUser(rows[0]) : null;
  if (!user) return { ok: false as const, reason: "invalid" as const };
  if (!user.passwordResetExpiresAt || Date.now() > new Date(user.passwordResetExpiresAt).getTime()) {
    return { ok: false as const, reason: "expired" as const };
  }

  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordLogin = true;
  user.updatedAt = new Date().toISOString();
  await execute(
    "UPDATE users SET password_hash = ?, password_login = 1, password_reset_token_hash = NULL, password_reset_expires_at = NULL, updated_at = ? WHERE id = ?",
    [user.passwordHash, toSqlDate(user.updatedAt), user.id],
  );
  return { ok: true as const, user };
}

export async function changePassword(userId: string, password: string) {
  const user = await findUserById(userId);
  if (!user) return null;

  user.passwordHash = await hashPassword(password);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.passwordLogin = true;
  user.updatedAt = new Date().toISOString();
  await execute(
    "UPDATE users SET password_hash = ?, password_login = 1, password_reset_token_hash = NULL, password_reset_expires_at = NULL, updated_at = ? WHERE id = ?",
    [user.passwordHash, toSqlDate(user.updatedAt), user.id],
  );
  return user;
}

export async function verifyEmailToken(token: string) {
  const tokenHash = hashToken(token);
  const rows = await queryRows<PendingRow>("SELECT * FROM pending_registrations WHERE token_hash = ? LIMIT 1", [tokenHash]);
  const pending = rows[0] ? mapPending(rows[0]) : null;
  if (!pending) return { ok: false as const, reason: "invalid" as const };
  if (Date.now() > new Date(pending.expiresAt).getTime()) {
    return { ok: false as const, reason: "expired" as const };
  }
  if (pending.bindUserId) return finishEmailBind(pending);

  const existing = await findUserByEmail(pending.email);
  if (existing) {
    await execute("DELETE FROM pending_registrations WHERE id = ?", [pending.id]);
    return { ok: true as const, user: existing, bound: false as const };
  }

  const now = new Date();
  const user: UserRecord = {
    id: pending.id,
    name: pending.name,
    email: pending.email,
    passwordHash: pending.passwordHash,
    emailVerifiedAt: now.toISOString(),
    passwordResetTokenHash: null,
    passwordResetExpiresAt: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    role: "user",
    qqUid: "",
    qqNickname: "",
    avatarUrl: "",
    passwordLogin: true,
  };
  await execute(
    "INSERT INTO users (id, name, email, password_hash, email_verified_at, password_reset_token_hash, password_reset_expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?)",
    [user.id, user.name, user.email, user.passwordHash, toSqlDate(user.emailVerifiedAt), toSqlDate(user.createdAt), toSqlDate(user.updatedAt)],
  );
  await execute("DELETE FROM pending_registrations WHERE id = ?", [pending.id]);
  return { ok: true as const, user, bound: false as const };
}

export async function authenticateUser(email: string, password: string) {
  const user = await findUserByEmail(email);
  if (!user || !user.passwordLogin || !(await verifyPassword(password, user.passwordHash))) return null;
  return user;
}

export async function matchPendingPassword(email: string, password: string) {
  const pending = await findPendingByEmail(email);
  if (!pending) return null;
  if (!(await verifyPassword(password, pending.passwordHash))) return null;
  return pending;
}

function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "errno" in error && Number((error as { errno?: number }).errno) === 1062;
}

async function finishEmailBind(pending: PendingRegistration) {
  const user = await findUserById(pending.bindUserId);
  if (!user) {
    await execute("DELETE FROM pending_registrations WHERE id = ?", [pending.id]);
    return { ok: false as const, reason: "invalid" as const };
  }
  const taken = await findUserByEmail(pending.email);
  if (taken && taken.id !== user.id) {
    await execute("DELETE FROM pending_registrations WHERE id = ?", [pending.id]);
    return { ok: false as const, reason: "invalid" as const };
  }
  const now = new Date().toISOString();
  await execute(
    "UPDATE users SET email = ?, password_hash = ?, email_verified_at = ?, password_login = 1, updated_at = ? WHERE id = ?",
    [pending.email, pending.passwordHash, toSqlDate(now), toSqlDate(now), user.id],
  );
  await execute("DELETE FROM pending_registrations WHERE id = ?", [pending.id]);
  const updated = await findUserById(user.id);
  if (!updated) return { ok: false as const, reason: "invalid" as const };
  return { ok: true as const, user: updated, bound: true as const };
}

export async function createEmailBind(userId: string, email: string, password: string) {
  const user = await findUserById(userId);
  if (!user) return { ok: false as const, message: "账号不存在。" };
  if (user.email) return { ok: false as const, message: "当前账号已经绑定邮箱。" };
  const taken = await findUserByEmail(email);
  if (taken) return { ok: false as const, message: "这个邮箱已经绑定了其他账号。" };

  const token = createVerificationToken();
  const now = new Date();
  const pending: PendingRegistration = {
    id: randomUUID(),
    name: user.name,
    email,
    passwordHash: await hashPassword(password),
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + verificationWindowMs).toISOString(),
    createdAt: now.toISOString(),
    bindUserId: user.id,
  };
  await execute("DELETE FROM pending_registrations WHERE email = ? OR bind_user_id = ?", [email, user.id]);
  await execute(
    "INSERT INTO pending_registrations (id, name, email, password_hash, token_hash, expires_at, created_at, bind_user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [pending.id, pending.name, pending.email, pending.passwordHash, pending.tokenHash, toSqlDate(pending.expiresAt), toSqlDate(pending.createdAt), pending.bindUserId],
  );
  return { ok: true as const, pending, token };
}

export async function findUserByQqUid(qqUid: string) {
  if (!qqUid) return null;
  const rows = await queryRows<UserRow>("SELECT * FROM users WHERE qq_uid = ? LIMIT 1", [qqUid]);
  return rows[0] ? mapUser(rows[0]) : null;
}

async function writeQqProfile(userId: string, profile: QqProfile, currentAvatar: string) {
  const now = new Date().toISOString();
  await execute("UPDATE users SET qq_uid = ?, qq_nickname = ?, avatar_url = ?, updated_at = ? WHERE id = ?", [
    profile.socialUid,
    profile.nickname,
    profile.avatarUrl || currentAvatar || null,
    toSqlDate(now),
    userId,
  ]);
  return findUserById(userId);
}

export async function loginOrCreateQqUser(profile: QqProfile) {
  const existing = await findUserByQqUid(profile.socialUid);
  if (existing) return writeQqProfile(existing.id, profile, existing.avatarUrl);

  const now = new Date();
  const id = randomUUID();
  try {
    await execute(
      "INSERT INTO users (id, name, email, password_hash, email_verified_at, created_at, updated_at, role, qq_uid, qq_nickname, avatar_url, password_login) VALUES (?, ?, NULL, ?, NULL, ?, ?, 'user', ?, ?, ?, 0)",
      [
        id,
        profile.nickname,
        await hashPassword(randomBytes(24).toString("hex")),
        toSqlDate(now.toISOString()),
        toSqlDate(now.toISOString()),
        profile.socialUid,
        profile.nickname,
        profile.avatarUrl || null,
      ],
    );
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const raced = await findUserByQqUid(profile.socialUid);
    if (!raced) throw error;
    return writeQqProfile(raced.id, profile, raced.avatarUrl);
  }
  return findUserById(id);
}

export async function bindQqAccount(userId: string, profile: QqProfile) {
  const user = await findUserById(userId);
  if (!user) return { ok: false as const, message: "账号不存在。" };
  if (user.qqUid && user.qqUid !== profile.socialUid) {
    return { ok: false as const, message: "当前账号已经绑定了另一个 QQ。" };
  }
  const existing = await findUserByQqUid(profile.socialUid);
  if (existing && existing.id !== userId) {
    return { ok: false as const, message: "这个 QQ 已经绑定了其他 EMC 账号。" };
  }
  try {
    const updated = await writeQqProfile(userId, profile, user.avatarUrl);
    if (!updated) return { ok: false as const, message: "账号不存在。" };
    return { ok: true as const, user: updated };
  } catch (error) {
    if (isDuplicateKey(error)) return { ok: false as const, message: "这个 QQ 已经绑定了其他 EMC 账号。" };
    throw error;
  }
}

export async function unbindQqAccount(userId: string) {
  const user = await findUserById(userId);
  if (!user) return { ok: false as const, message: "账号不存在。" };
  if (!user.qqUid) return { ok: false as const, message: "当前账号没有绑定 QQ。" };
  if (!user.email || !user.passwordLogin) {
    return { ok: false as const, message: "请先绑定邮箱并设置密码，再解除 QQ。" };
  }
  await execute("UPDATE users SET qq_uid = NULL, qq_nickname = NULL, updated_at = ? WHERE id = ?", [toSqlDate(new Date().toISOString()), userId]);
  return { ok: true as const };
}
