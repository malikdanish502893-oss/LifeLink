import test from "node:test";
import assert from "node:assert/strict";
import { accounts, mailer } from "../server/accounts.js";
import { strong } from "../src/password.js";
import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
test("Password needs all four character groups and minimum length", () => {
  for (const p of [
    "Ab1!",
    "long-pass-123!",
    "LONG-PASS-123!",
    "Long-Pass-Only",
    "LongPassword123",
    "Long Password123",
  ])
    assert.ok(!strong(p));
  assert.ok(strong("Test-Student-2026"));
});
test("No default SMTP sender and no implicit terminal fallback", () => {
  assert.equal(mailer({}), null);
});
test("Email syntax, expiry, cooldown, replacement, attempts and replay", async () => {
  const db = new PGlite();
  let time = Date.now(),
    code;
  const auth = await accounts(
    db,
    randomBytes(32),
    { send: async (email, value) => (code = value) },
    () => time,
  );
  const send = (action, args = {}) =>
    auth(
      {
        action,
        email: "student@example.test",
        password: "Test-Student-2026",
        ...args,
      },
      "",
    );
  try {
    await assert.rejects(send("demo"), /sign in/);
    await assert.rejects(
      send("register", { email: "invalid@abc" }),
      /valid email/,
    );
    await assert.rejects(
      send("register", { password: "onlylowercase" }),
      /uppercase/,
    );
    await send("register");
    assert.match(code, /^[0-9]{6}$/);
    const old = code;
    await assert.rejects(send("resend"), /60 seconds/);
    time += 61000;
    await send("resend");
    assert.notEqual(code, old);
    await assert.rejects(send("verify", { code: old }), /Incorrect/);
    time += 601000;
    await assert.rejects(send("verify", { code }), /expired/);
    await send("resend");
    for (let i = 0; i < 5; i++)
      await assert.rejects(send("verify", { code: "000000" }), /Incorrect/);
    await assert.rejects(send("verify", { code }), /expired/);
    time += 61000;
    await send("resend");
    assert.ok((await send("verify", { code })).token);
    await assert.rejects(send("verify", { code }), /expired/);
  } finally {
    await db.close();
  }
});
test("Mail failure rolls back pending sign-up", async () => {
  const db = new PGlite();
  try {
    const auth = await accounts(db, randomBytes(32), {
      send: async () => {
        throw Error("SMTP failure");
      },
    });
    await assert.rejects(
      auth(
        {
          action: "register",
          password: "Long-Password9",
          email: "recovery@example.test",
        },
        "",
      ),
      /Delivery failed/,
    );
    assert.equal((await db.query("SELECT * FROM accounts")).rows.length, 0);
  } finally {
    await db.close();
  }
});
