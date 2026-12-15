// Creates / updates the database tables and (on first run) the first admin account.
//
//   bun scripts/migrate.ts                       # uses DATABASE_* from .env
//   bun scripts/migrate.ts --admin you@site.org  # email for the first admin (default email@datafronteira.com)
//
// Safe to run again: tables use CREATE TABLE IF NOT EXISTS and the admin is only created when
// there are no users yet. The generated password is printed once — store it somewhere safe.
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

const env = process.env;
const conn = await mysql.createConnection({
  host: env.DATABASE_HOST || "localhost",
  port: Number(env.DATABASE_PORT || 3306),
  user: env.DATABASE_USER,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME,
  multipleStatements: true,
  charset: "utf8mb4",
});

const sql = readFileSync(path.join(import.meta.dir, "..", "db", "schema.sql"), "utf8");
await conn.query(sql);
console.log("✓ Tables are up to date.");

const [rows] = await conn.query("SELECT COUNT(*) AS n FROM users");
if ((rows as { n: number }[])[0].n === 0) {
  const i = process.argv.indexOf("--admin");
  const email = (i > 0 ? process.argv[i + 1] : "email@datafronteira.com").toLowerCase();
  // Readable but strong: 4 groups of random characters plus a digit.
  const password = randomBytes(12).toString("base64url").replace(/[-_]/g, "x").match(/.{1,4}/g)!.join("-") + "7";
  await conn.execute(
    "INSERT INTO users (id, email, password_hash, display_name, role) VALUES (?, ?, ?, ?, 'admin')",
    [randomUUID(), email, await bcrypt.hash(password, 12), "Administrator"],
  );
  console.log("\n✓ First admin account created");
  console.log("  Email:    " + email);
  console.log("  Password: " + password);
  console.log("  (Shown only once. Sign in at /auth and change it under My account.)\n");
}

await conn.end();
