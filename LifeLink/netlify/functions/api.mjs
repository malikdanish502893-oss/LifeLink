import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { check, run } from "../../server/core.js";
let pool;
export default async function (req) {
  const reply = (data, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const {
      SUPABASE_URL: url,
      SUPABASE_PUBLISHABLE_KEY: publishable,
      DATABASE_URL,
      CONTACT_KEY,
    } = process.env;
    check(
      url &&
        publishable &&
        DATABASE_URL &&
        /^[0-9a-f]{64}$/i.test(CONTACT_KEY || ""),
      "Missing server configuration",
      503,
    );
    check(
      req.method === "POST" &&
        req.headers.get("content-type") === "application/json",
    );
    const text = await req.text();
    check(text.length < 8192);
    const data = JSON.parse(text);
    if (data.action === "config") return reply({ url, publishable });
    const token = req.headers.get("authorization")?.slice(7);
    check(token, "Sign in required", 401);
    const client = createClient(url, publishable, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error,
    } = await client.auth.getUser(token);
    check(
      !error && user?.email_confirmed_at,
      "Verify your email and sign in.",
      401,
    );
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
    pool ??= new pg.Pool({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: true },
      max: 2,
      connectionTimeoutMillis: 8000,
    });
    const conn = await pool.connect();
    try {
      await conn.query("BEGIN");
      const out = await run(
        conn,
        { id: user.id, mfa: claims.aal === "aal2" },
        Buffer.from(CONTACT_KEY, "hex"),
        data,
      );
      await conn.query("COMMIT");
      return reply(out);
    } catch (e) {
      await conn.query("ROLLBACK");
      throw e;
    } finally {
      conn.release();
    }
  } catch (e) {
    return reply(
      {
        error: e.status
          ? e.message
          : "Operation failed. Check server configuration.",
      },
      e.status || 500,
    );
  }
}
export const config = { path: "/api" };
