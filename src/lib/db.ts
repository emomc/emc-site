import mysql from "mysql2/promise";

type QueryRow = Record<string, unknown>;

let pool: mysql.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function createPool() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || "emc";
  const password = process.env.DB_PASSWORD || "";
  const database = process.env.DB_NAME || "emc";
  if (!password) {
    throw new Error("Missing DB_PASSWORD");
  }
  return mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 8,
    enableKeepAlive: true,
    timezone: "Z",
  });
}

export function getPool() {
  if (!pool) pool = createPool();
  return pool;
}

async function ensureSchema() {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id CHAR(36) NOT NULL,
      name VARCHAR(40) NOT NULL,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      email_verified_at DATETIME(3) NULL,
      password_reset_token_hash CHAR(64) NULL,
      password_reset_expires_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'user',
      PRIMARY KEY (id),
      UNIQUE KEY uk_users_email (email),
      KEY idx_users_reset_token (password_reset_token_hash)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS pending_registrations (
      id CHAR(36) NOT NULL,
      name VARCHAR(40) NOT NULL,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      token_hash CHAR(64) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uk_pending_email (email),
      KEY idx_pending_token (token_hash)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS oauth_codes (
      code_hash CHAR(64) NOT NULL,
      client_id VARCHAR(64) NOT NULL,
      user_id CHAR(36) NOT NULL,
      redirect_uri VARCHAR(500) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      consumed TINYINT(1) NOT NULL DEFAULT 0,
      PRIMARY KEY (code_hash),
      KEY idx_oauth_codes_expiry (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      token_hash CHAR(64) NOT NULL,
      client_id VARCHAR(64) NOT NULL,
      user_id CHAR(36) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      PRIMARY KEY (token_hash),
      KEY idx_oauth_tokens_user (user_id),
      KEY idx_oauth_tokens_expiry (expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

export async function dbReady() {
  if (!schemaReady) {
    schemaReady = ensureSchema()
      .then(() => ensureUserAuthColumns())
      .then(() => ensureSuperAdmin())
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  await schemaReady;
  return getPool();
}

async function columnExists(column: string) {
  const [rows] = await getPool().query("SHOW COLUMNS FROM users LIKE ?", [column]);
  return Array.isArray(rows) && rows.length > 0;
}

async function indexExists(name: string) {
  const [rows] = await getPool().query("SHOW INDEX FROM users WHERE Key_name = ?", [name]);
  return Array.isArray(rows) && rows.length > 0;
}

async function ensureUserAuthColumns() {
  const db = getPool();
  const [emailColumns] = await db.query("SHOW COLUMNS FROM users LIKE 'email'");
  const emailColumn = Array.isArray(emailColumns) ? (emailColumns[0] as { Null?: string } | undefined) : undefined;
  if (emailColumn?.Null === "NO") {
    await db.query("ALTER TABLE users MODIFY COLUMN email VARCHAR(191) NULL");
  }
  if (!(await columnExists("qq_uid"))) {
    await db.query("ALTER TABLE users ADD COLUMN qq_uid VARCHAR(64) NULL");
  }
  if (!(await indexExists("uk_users_qq_uid"))) {
    await db.query("ALTER TABLE users ADD UNIQUE KEY uk_users_qq_uid (qq_uid)");
  }
  if (!(await columnExists("qq_nickname"))) {
    await db.query("ALTER TABLE users ADD COLUMN qq_nickname VARCHAR(64) NULL");
  }
  if (!(await columnExists("avatar_url"))) {
    await db.query("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500) NULL");
  }
  if (!(await columnExists("password_login"))) {
    await db.query("ALTER TABLE users ADD COLUMN password_login TINYINT(1) NOT NULL DEFAULT 1");
  }
  const [bindColumns] = await db.query("SHOW COLUMNS FROM pending_registrations LIKE 'bind_user_id'");
  if (!Array.isArray(bindColumns) || bindColumns.length === 0) {
    await db.query("ALTER TABLE pending_registrations ADD COLUMN bind_user_id CHAR(36) NULL");
    await db.query("ALTER TABLE pending_registrations ADD KEY idx_pending_bind_user (bind_user_id)");
  }
}

async function ensureSuperAdmin() {
  const db = getPool();
  const [columns] = await db.query("SHOW COLUMNS FROM users LIKE 'role'");
  if (!Array.isArray(columns) || columns.length === 0) {
    await db.query("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user'");
  }
  const [rows] = await db.query("SELECT id FROM users WHERE role = 'super' LIMIT 1");
  if (Array.isArray(rows) && rows.length === 0) {
    await db.query("UPDATE users SET role = 'super' ORDER BY created_at ASC LIMIT 1");
  }
}

type SqlValue = string | number | boolean | Date | Buffer | null;

export async function queryRows<T extends QueryRow>(sql: string, params: SqlValue[] = []) {
  const db = await dbReady();
  const [rows] = await db.execute(sql, params);
  return rows as T[];
}

export async function execute(sql: string, params: SqlValue[] = []) {
  const db = await dbReady();
  const [result] = await db.execute(sql, params);
  return result;
}

export function toIso(value: unknown) {
  if (value == null || value === "") return "";
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export function toIsoOrNull(value: unknown) {
  if (value == null || value === "") return null;
  const iso = toIso(value);
  return iso || null;
}

export function toSqlDate(value: string | Date | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}
