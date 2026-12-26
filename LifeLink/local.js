import { execFile } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { accounts, mailer } from "./server/accounts.js";
import { createServer } from "node:http";
import fs from "node:fs";
import { run, check, field } from "./server/core.js";
if (fs.existsSync(".env") && !process.env.TEST_MEMORY)
  process.loadEnvFile(".env");
if (process.argv[2] === "classroom") process.env.LOCAL_TEST_ONLY = "yes";
const port = Number(process.env.PORT || 5173);
const classroom =
  process.env.LOCAL_TEST_ONLY === "yes" || process.argv.includes("--classroom");
if (classroom) process.env.LOCAL_TEST_ONLY = "yes";
const root = process.env.TEST_MEMORY
  ? "memory://"
  : classroom
    ? ".local/practice-pg"
    : ".local/v2-pg";
fs.mkdirSync(".local", { recursive: true, mode: 0o700 });
if (!process.env.TEST_MEMORY) {
  const lock = ".local/active.pid";
  if (fs.existsSync(lock)) {
    const pid = Number(fs.readFileSync(lock, "utf8"));
    try {
      process.kill(pid, 0);
      throw Error(
        "Stop the running server with Ctrl+C before opening records or assigning an admin.",
      );
    } catch (e) {
      if (e.code !== "ESRCH") throw e;
    }
    fs.unlinkSync(lock);
  }
  fs.writeFileSync(lock, String(process.pid), { flag: "wx" });
  process.on("exit", () => fs.rmSync(lock, { force: true }));
}
if (
  !fs.existsSync(".local/key") &&
  (fs.existsSync(".local/practice-pg/PG_VERSION") ||
    fs.existsSync(".local/v2-pg/PG_VERSION"))
)
  throw Error("Restore the original .local key before opening this database.");
if (!fs.existsSync(".local/key"))
  fs.writeFileSync(".local/key", randomBytes(32), { mode: 0o600, flag: "wx" });
const key = fs.readFileSync(".local/key");
const db = new PGlite(root);
await db.exec(fs.readFileSync("schema.sql", "utf8"));
const mail = mailer(process.env);
const authenticate = await accounts(db, key, mail);
if (process.argv[2] === "records") {
  const data = await db.transaction(async (tx) => {
    const users = (
      await tx.query(
        `SELECT a.id,a.email,a.verified,a.hash AS password_scrypt,p.name,p.city,p.area,p.bg,p.available,p.alerts,p.admin,p.state,p.phone AS phone_encrypted FROM public.accounts a LEFT JOIN life.people p ON p.id=a.id ORDER BY a.email`,
      )
    ).rows;
    const all = {
      mode: classroom ? "classroom" : "email",
      generated: new Date().toISOString(),
      users,
    };
    for (const table of [
      "requests",
      "responses",
      "donations",
      "notices",
      "messages",
      "events",
    ])
      all[table] = (await tx.query("SELECT * FROM life." + table)).rows;
    for (const u of users)
      u.roles = [
        u.admin && "administrator",
        u.bg && "donor",
        all.requests.some((r) => r.owner === u.id) && "requester",
      ].filter(Boolean);
    return all;
  });
  fs.writeFileSync(".local/records.json", JSON.stringify(data, null, 2), {
    mode: 0o600,
  });
  console.log(
    "Private snapshot written to .local/records.json. Never share or commit it.",
  );
  await db.close();
  process.exit(0);
}
if (process.argv[2] === "admin") {
  const promoted = await db.query(
    "UPDATE life.people SET admin=true,available=false WHERE id IN(SELECT id FROM accounts WHERE verified AND email=$1) AND state='active' AND city<>'' AND NOT EXISTS(SELECT 1 FROM life.people WHERE admin AND id<>(SELECT id FROM accounts WHERE email=$1)) RETURNING id",
    [String(process.argv[3]).toLowerCase()],
  );
  console.log(
    promoted.rows.length
      ? "Coordinator access assigned. Sign in again."
      : "Cannot assign. One admin is allowed. Check that this email has a verified, active, completed profile.",
  );
  await db.close();
  process.exit(promoted.rows.length ? 0 : 1);
}
if (!mail)
  console.log(
    "Email delivery needs configuration. See README.md or use npm run classroom for offline testing.",
  );
async function api(b, token) {
  if (b.action === "config")
    return {
      local: true,
      delivery: mail?.test ? "terminal" : mail ? "email" : "missing",
    };
  const result = await authenticate(b, token);
  if (typeof result !== "string") return result;
  return db.transaction((tx) => run(tx, { id: result, mfa: true }, key, b));
}
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  );
  try {
    check(
      ["localhost:" + port, "127.0.0.1:" + port].includes(req.headers.host),
      "Invalid host",
      403,
    );
    if (req.url === "/api") {
      res.setHeader("Content-Type", "application/json");
      check(
        req.method === "POST" &&
          req.headers["content-type"] === "application/json" &&
          (!req.headers.origin ||
            req.headers.origin === "http://" + req.headers.host),
        "Invalid origin",
        403,
      );
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        check(raw.length <= 8192);
      }
      const data = await api(
        JSON.parse(raw),
        req.headers.authorization?.slice(7) || "",
      );
      res.end(JSON.stringify(data));
    } else {
      const path = req.url.split("?")[0];
      const file = path === "/" ? "/index.html" : path;
      check(
        /^\/(assets\/[-\w.]+|index.html)$/.test(file) &&
          fs.existsSync("dist" + file),
        "Not found",
        404,
      );
      res.setHeader(
        "Content-Type",
        {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          woff2: "font/woff2",
        }[file.split(".").pop()] || "application/octet-stream",
      );
      res.end(fs.readFileSync("dist" + file));
    }
  } catch (e) {
    if (!e.status) console.error(e.code || e.name);
    res.statusCode = e.status || 500;
    res.end(
      JSON.stringify({
        error: e.status ? e.message : "Could not process request.",
      }),
    );
  }
});
server.listen(port, "127.0.0.1", () => {
  const url = "http://127.0.0.1:" + port;
  console.log("LifeLink ready at " + url + "");
  if (process.env.OPEN_BROWSER === "1" && process.platform === "win32")
    execFile("explorer.exe", [url], () => {});
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, async () => {
    server.close();
    await db.close();
    process.exit();
  });
