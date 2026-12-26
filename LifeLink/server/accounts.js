import {
  randomBytes,
  randomInt,
  randomUUID,
  createHmac,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import nodemailer from "nodemailer";
import isEmail from "validator/lib/isEmail.js";
import { check, field } from "./core.js";
import { strong } from "../src/password.js";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const hash = async (password, salt) => {
  check(
    typeof password === "string" && password.length <= 128,
    "Invalid password",
  );
  return (
    await promisify(scrypt)(password, salt, 64, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 192 * 1024 * 1024,
    })
  ).toString("hex");
};
export function mailer(env) {
  if (env.TEST_MEMORY === "1" || env.LOCAL_TEST_ONLY === "yes")
    return {
      test: true,
      send: async (email, code) =>
        console.log("TEST mailbox", email, "code", code),
    };
  const {
    SMTP_HOST: host,
    SMTP_PORT: port,
    SMTP_USER: user,
    SMTP_PASS: pass,
    SMTP_FROM: from,
  } = env;
  if (!host || !user || !pass || !from || !["465", "587"].includes(port))
    return null;
  const smtp = nodemailer.createTransport({
    host,
    port: +port,
    secure: port === "465",
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 12000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    test: false,
    verify: () => smtp.verify(),
    send: async (email, code, purpose) => {
      const reason =
        purpose === "reset" ? "reset your password" : "verify your email";
      const info = await smtp.sendMail({
        from: { name: "LifeLink", address: from },
        to: email,
        subject: "Your LifeLink verification code",
        text:
          "Use " +
          code +
          " to " +
          reason +
          ". This code expires in 10 minutes. Never share it. Ignore this email if you did not request it.",
      });
      check(info.accepted.length === 1, "Email could not be delivered.");
    },
  };
}
export async function accounts(db, key, mail, now = Date.now) {
  await db.exec(`CREATE TABLE IF NOT EXISTS accounts(id uuid primary key,email text unique,salt text,hash text,verified boolean default false,code text,expires timestamptz,purpose text);
 ALTER TABLE accounts ADD COLUMN IF NOT EXISTS sent timestamptz;
 ALTER TABLE accounts ADD COLUMN IF NOT EXISTS attempts int DEFAULT 0;
 CREATE TABLE IF NOT EXISTS sessions(token text primary key,account uuid,expires timestamptz);
 DELETE FROM sessions WHERE expires<=now();`);
  const proof = (email, purpose, code) =>
    createHmac("sha256", key)
      .update(JSON.stringify(["otp-v2", email, purpose, code]))
      .digest("hex");
  let tries = [];
  return async function authenticate(b, token) {
    const a = b.action;
    if (a === "logout") {
      await db.query("DELETE FROM sessions WHERE token=$1", [digest(token)]);
      return {};
    }
    if (
      !["register", "forgot", "verify", "reset", "resend", "login"].includes(a)
    ) {
      const result = await db.query(
        "SELECT account FROM sessions JOIN accounts ON account=id WHERE token=$1 AND sessions.expires>now() AND verified",
        [digest(token)],
      );
      check(result.rows.length, "Please sign in again.", 401);
      return result.rows[0].account;
    }
    const email = field(b.email, 254).toLowerCase();
    check(
      isEmail(email, { allow_utf8_local_part: false, require_tld: true }) &&
        !email.includes('"'),
      "Enter a valid email address.",
    );
    tries = tries.filter((t) => now() - t < 60000);
    check(tries.length < 32, "Please wait one minute.", 429);
    tries.push(now());
    if (a === "register" || a === "reset")
      check(
        strong(b.password),
        "Use 12–72 characters including uppercase, lowercase, number and symbol.",
      );
    const out = await db.transaction(async (tx) => {
      const q = async (sql, ...args) => (await tx.query(sql, args)).rows;
      const u = (
        await q("SELECT * FROM accounts WHERE email=$1 FOR UPDATE", email)
      )[0];
      let id = u?.id || randomUUID();
      if (["register", "forgot", "resend"].includes(a)) {
        check(
          mail,
          "Email delivery is not configured. See the setup guide.",
          503,
        );
        const purpose = a === "forgot" ? "reset" : "verify";
        if (a === "register")
          check(
            !u?.verified,
            "Use sign in or password recovery for this address.",
          );
        if (a === "resend")
          check(u && !u.verified, "Start registration again.");
        if (u?.sent)
          check(
            now() - new Date(u.sent).getTime() >= 60000,
            "Wait 60 seconds before requesting another code.",
            429,
          );
        if (a === "forgot" && !u?.verified) return { next: purpose };
        const salt = randomBytes(24).toString("hex");
        if (a === "register") {
          const passwordHash = await hash(b.password, salt);
          await q(
            "INSERT INTO accounts(id,email,salt,hash) VALUES ($1,$2,$3,$4) ON CONFLICT(email) DO UPDATE SET salt=$3, hash=$4",
            id,
            email,
            salt,
            passwordHash,
          );
        }
        let code;
        do {
          code = String(randomInt(100000, 1000000));
        } while (proof(email, purpose, code) === u?.code);
        await q(
          "UPDATE accounts SET purpose=$2,code=$3,expires=$4,sent=$5,attempts=0 WHERE id=$1",
          id,
          purpose,
          proof(email, purpose, code),
          new Date(now() + 600000).toISOString(),
          new Date(now()).toISOString(),
        );
        try {
          await mail.send(email, code, purpose);
        } catch {
          check(
            false,
            "Delivery failed. Check SMTP settings or try again later.",
            503,
          );
        }
        return { next: purpose };
      }
      if (a === "login") {
        const attempt = await hash(
          b.password,
          u?.salt || randomBytes(24).toString("hex"),
        );
        check(
          u?.verified &&
            timingSafeEqual(Buffer.from(attempt), Buffer.from(u.hash)),
          "Check your sign-in details and email verification.",
        );
      } else {
        check(
          u?.code &&
            u.purpose === a &&
            new Date(u.expires).getTime() > now() &&
            u.attempts < 5,
          "Code expired or unavailable. Request a new one.",
        );
        if (
          typeof b.code !== "string" ||
          !/^\d{6}$/.test(b.code) ||
          !timingSafeEqual(
            Buffer.from(proof(email, a, b.code)),
            Buffer.from(u.code),
          )
        ) {
          await q("UPDATE accounts SET attempts=attempts+1 WHERE id=$1", id);
          return { invalid: true };
        }
        const salt = randomBytes(24).toString("hex");
        await q(
          "UPDATE accounts SET verified=true,code=null,purpose=null,sent=null,expires=null,hash=$2,salt=$3 WHERE id=$1",
          id,
          a === "reset" ? await hash(b.password, salt) : u.hash,
          a === "reset" ? salt : u.salt,
        );
        await q("DELETE FROM sessions WHERE account=$1", id);
      }
      const value = randomBytes(32).toString("hex");
      await q(
        "INSERT INTO sessions VALUES ($1,$2,now()+interval '8 hours')",
        digest(value),
        id,
      );
      return { token: value };
    });
    check(
      !out.invalid,
      "Incorrect code. After five attempts request a new code.",
    );
    return out;
  };
}
