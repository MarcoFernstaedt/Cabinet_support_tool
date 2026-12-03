// A fresh database per test file on a real SQL Server, migrated by the owner account (sa in tests), used through
// a login that has only the cabinet_app role (as in production).
import { createHash, randomBytes } from "node:crypto";
import sql from "mssql";
import { migrate, connectOwner, readMigrations } from "../src/db/migrate.js";
import { createPool, Pool } from "../src/db/db.js";
import { NotificationFeed } from "../src/db/notifications.js";

export const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? "sqlserver://sa:Dev-Only-Pass-1%21@localhost:1433/master?trustServerCertificate=true";
const APP_USER = "cabinet_app_test";
const APP_PASSWORD = "test-only-not-a-secret";

export interface TestDatabase { name: string; ownerUrl: string; appUrl: string; app: Pool; drop(): Promise<void>; }

const feeds = new Map<string, NotificationFeed>();
/** One started notification feed per test database (stopped when the database is dropped). */
export async function startFeed(db: TestDatabase): Promise<NotificationFeed> {
  let feed = feeds.get(db.name);
  if (!feed) { feed = new NotificationFeed(db.app, 50); await feed.start(); feeds.set(db.name, feed); }
  return feed;
}

function urlFor(base: string, database: string, user?: string, password?: string): string {
  const u = new URL(base);
  u.pathname = "/" + database;
  if (user) { u.username = user; u.password = encodeURIComponent(password ?? ""); }
  return u.toString();
}

// Bump when the template build below changes: the name is keyed on the migrations alone, so a template left on disk by an
// older build would otherwise be reused and hide the difference.
const TEMPLATE_BUILD_VERSION = 1;
const MIGRATION_HASH = createHash("sha256").update("v" + TEMPLATE_BUILD_VERSION + ":").update(JSON.stringify(readMigrations())).digest("hex").slice(0, 12);
const TEMPLATE = `cabinet_test_tmpl_${MIGRATION_HASH}`;
interface Template { backup: string; dataLogical: string; logLogical: string; dataDir: string }
let templatePromise: Promise<Template> | null = null;

async function ensureLogin(admin: sql.ConnectionPool): Promise<void> {
  await admin.request().query(`IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = '${APP_USER}') CREATE LOGIN ${APP_USER} WITH PASSWORD = '${APP_PASSWORD}', CHECK_POLICY = OFF`);
}

async function buildTemplate(): Promise<Template> {
  const admin = await connectOwner(ADMIN_URL);
  try {
    const lock = (await admin.request().input("r", `test-template:${MIGRATION_HASH}`).query(
      "DECLARE @x int; EXEC @x = sp_getapplock @Resource=@r, @LockMode='Exclusive', @LockOwner='Session', @LockTimeout=120000; SELECT @x AS x")).recordset[0].x;
    if (lock < 0) throw new Error("could not lock the test template");
    try {
      await ensureLogin(admin);
      const dataDir = (await admin.request().query(
        "SELECT COALESCE(CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(512)), LEFT(f.physical_name, LEN(f.physical_name) - CHARINDEX('\\', REVERSE(f.physical_name)) + 1)) AS dir FROM sys.master_files f WHERE f.database_id = DB_ID('master') AND f.type = 0")).recordset[0].dir;
      const backup = `${dataDir}${TEMPLATE}.bak`;
      const ready = (await admin.request().input("bak", backup).query(
        `DECLARE @fe int; EXEC master.dbo.xp_fileexist @bak, @fe OUTPUT;
         SELECT CASE WHEN DB_ID('${TEMPLATE}') IS NOT NULL AND @fe = 1 THEN 1 ELSE 0 END AS ready`)).recordset[0].ready;
      if (!ready) {
        await admin.request().query(`IF DB_ID('${TEMPLATE}') IS NOT NULL BEGIN ALTER DATABASE ${TEMPLATE} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${TEMPLATE}; END`);
        await admin.request().query(`CREATE DATABASE ${TEMPLATE}`);
        const owner = await connectOwner(urlFor(ADMIN_URL, TEMPLATE));
        try {
          await migrate(owner);
          await owner.request().query(`CREATE USER ${APP_USER} FOR LOGIN ${APP_USER}; ALTER ROLE cabinet_app ADD MEMBER ${APP_USER}`);
        } finally { await owner.close(); }
        await admin.request().input("bak", backup).query(`BACKUP DATABASE ${TEMPLATE} TO DISK = @bak WITH FORMAT, INIT, COPY_ONLY`);
      }
      const files = (await admin.request().query(`SELECT name, type FROM sys.master_files WHERE database_id = DB_ID('${TEMPLATE}')`)).recordset;
      return { backup, dataDir, dataLogical: files.find(f => f.type === 0).name, logLogical: files.find(f => f.type === 1).name };
    } finally {
      await admin.request().input("r", `test-template:${MIGRATION_HASH}`).query("EXEC sp_releaseapplock @Resource=@r, @LockOwner='Session'").catch(() => undefined);
    }
  } finally { await admin.close(); }
}

export async function createTestDatabase(opts: { fresh?: boolean } = {}): Promise<TestDatabase> {
  const name = "cabinet_test_" + randomBytes(6).toString("hex");
  if (opts.fresh) {
    const admin = await connectOwner(ADMIN_URL);
    await admin.request().query(`CREATE DATABASE ${name}`);
    await ensureLogin(admin);
    await admin.close();
    const owner = await connectOwner(urlFor(ADMIN_URL, name));
    await migrate(owner);
    await owner.request().query(`CREATE USER ${APP_USER} FOR LOGIN ${APP_USER}; ALTER ROLE cabinet_app ADD MEMBER ${APP_USER}`);
    await owner.close();
  } else {
    if (!templatePromise) {
      templatePromise = buildTemplate();
      // A failed build must not be remembered: one lock timeout would fail every database in this process.
      templatePromise.catch(() => { templatePromise = null; });
    }
    const t = await templatePromise;
    const admin = await connectOwner(ADMIN_URL);
    try {
      await admin.request().input("bak", t.backup).input("mdf", `${t.dataDir}${name}.mdf`).input("ldf", `${t.dataDir}${name}_log.ldf`)
        .query(`RESTORE DATABASE ${name} FROM DISK = @bak WITH MOVE '${t.dataLogical}' TO @mdf, MOVE '${t.logLogical}' TO @ldf, RECOVERY, REPLACE`);
      await admin.request().query(`ALTER DATABASE ${name} SET MULTI_USER; USE ${name}; ALTER USER ${APP_USER} WITH LOGIN = ${APP_USER};`).catch(() => undefined);
    } finally { await admin.close(); }
  }
  const ownerUrl = urlFor(ADMIN_URL, name);
  const appUrl = urlFor(ADMIN_URL, name, APP_USER, APP_PASSWORD);
  const app = await createPool(appUrl);
  return {
    name, ownerUrl, appUrl, app,
    async drop() {
      feeds.get(name)?.stop(); feeds.delete(name);
      await app.end();
      const c = await connectOwner(ADMIN_URL);
      await c.request().query(`IF DB_ID('${name}') IS NOT NULL BEGIN ALTER DATABASE ${name} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${name}; END`);
      await c.close();
    },
  };
}

/** Runs fn with a connection as the database owner (for backdating rows and tampering that the application's account cannot do). */
export async function asOwner<T>(db: TestDatabase, fn: (c: Pool) => Promise<T>): Promise<T> {
  const pool = await createPool(db.ownerUrl, 2);
  try { return await fn(pool); } finally { await pool.end(); }
}

export type { sql };
