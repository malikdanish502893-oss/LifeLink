import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { run } from "../server/core.js";
const db = new PGlite();
await db.exec(readFileSync("schema.sql", "utf8"));
const key = randomBytes(32);
const [admin, donor, owner, other] = Array.from({ length: 4 }, () =>
  randomUUID(),
);
const call = (id, action = "state", target, fields = {}, mfa = true) =>
  db.transaction((tx) =>
    run(tx, { id, mfa }, key, { action, target, ...fields }),
  );
const req = {
  city: "Islamabad",
  area: "H-12",
  bg: "B+",
  urgency: "High",
  hospital: "Demo centre",
  units: 2,
  deadline: new Date(Date.now() + 86400000).toISOString(),
};
const person = {
  name: "Test donor",
  city: req.city,
  area: req.area,
  bg: req.bg,
  available: true,
  alerts: true,
  phone: "03000000000",
};
const get = async () =>
  (await call(owner)).requests.find((r) => r.status === "Pending").id;
const contacts = async () => (await call(owner)).contacts;
let id;
await test("Coordinator requires MFA", async () => {
  await call(admin);
  await db.query("update life.people set admin=true where id=$1", [admin]);
  assert.deepEqual(await call(admin, "state", null, {}, false), { mfa: true });
});
await test("Phone ciphertext and owner round trip", async () => {
  await call(donor, "profile", null, person);
  assert.equal((await call(donor)).me.phone, person.phone);
  assert.ok(
    !(
      await db.query("select phone from life.people where id=$1", [donor])
    ).rows[0].phone.includes(person.phone),
  );
});
await test("Reject zero units", () =>
  assert.rejects(call(owner, "create", null, { ...req, units: 0 })));
await test("Pending requests private", async () => {
  await call(owner, "create", null, req);
  id = await get();
  assert.equal((await call(donor)).requests.length, 0);
});
await test("Reject foreign edit", () =>
  assert.rejects(call(other, "edit", id, req)));
await test("Reject unauthorized approval", () =>
  assert.rejects(call(other, "approve", id)));
await test("Owner can edit pending request", async () => {
  await call(owner, "edit", id, { ...req, units: 3 });
  assert.equal((await call(owner)).requests[0].units, 3);
});
await test("Approve and notify matching donor", async () => {
  await call(admin, "approve", id);
  assert.equal((await call(donor)).notices.length, 1);
});
await test("Nonmatching account excluded", async () => {
  assert.equal((await call(other)).requests.length, 0);
  await assert.rejects(call(other, "accept", id));
});
await test("Availability and alert deduplication", async () => {
  await call(donor, "availability");
  await assert.rejects(call(donor, "accept", id));
  await call(donor, "availability");
  assert.equal((await call(donor)).notices.length, 1);
});
await test("Accept with phone hidden", async () => {
  await call(donor, "accept", id);
  assert.equal((await contacts())[0].phone, "");
});
await test("Duplicate acceptance blocked", () =>
  assert.rejects(call(donor, "accept", id)));
await test("Non-admin and missing consent block release", async () => {
  await assert.rejects(call(owner, "introduce", id, { donor }));
  await assert.rejects(call(admin, "introduce", id, { donor }));
});
await test("Consent limited to requester", async () => {
  await call(donor, "consent", id, { share: true });
  assert.equal((await contacts())[0].phone, "");
  assert.equal((await contacts())[0].name, null);
  assert.ok(
    (await call(admin)).notices.some((n) => n.kind === "ready-" + donor),
  );
  await call(admin, "introduce", id, { donor });
  await assert.rejects(call(admin, "introduce", id, { donor }));
  assert.equal((await contacts())[0].name, person.name);
  assert.equal((await contacts())[0].phone, person.phone);
  assert.ok(
    (await call(owner)).notices.some((n) => n.kind === "intro-" + donor),
  );
  assert.equal((await call(other)).contacts.length, 0);
});
await test("Consent revoked", async () => {
  await call(donor, "consent", id, { share: false });
  assert.equal((await contacts())[0].phone, "");
});
await test("Withdraw reopens", async () => {
  await call(donor, "withdraw", id);
  assert.equal((await call(owner)).requests[0].status, "Active");
});
await test("Report, feedback and audit log", async () => {
  await call(donor, "report", id, { message: "Review" });
  await call(other, "feedback", null, { message: "OK" });
  const d = await call(admin);
  assert.equal(d.messages.length, 2);
  assert.ok(d.events.length);
});
await test("Verify donation ledger", async () => {
  await call(donor, "donation", null, { date: "2025-04-02", place: "Campus" });
  assert.equal((await call(donor)).donations.length, 1);
});
await test("Close hides contact, blocks new response", async () => {
  await call(donor, "accept", id, { share: true });
  await call(admin, "introduce", id, { donor });
  await call(owner, "fulfill", id);
  assert.equal((await contacts())[0].phone, "");
  await assert.rejects(call(donor, "accept", id));
});
await test("Reject with reason", async () => {
  await call(owner, "create", null, req);
  id = await get();
  await call(admin, "reject", id, { message: "Duplicate" });
  assert.equal(
    (await call(owner)).requests.find((r) => r.id === id).reason,
    "Duplicate",
  );
});
await test("Expired request blocked", async () => {
  await call(owner, "create", null, req);
  id = await get();
  await call(admin, "approve", id);
  await db.query(
    "update life.requests set deadline=now()-interval '1 hour' where id=$1",
    [id],
  );
  await assert.rejects(call(donor, "accept", id));
  assert.equal(
    (await call(owner)).requests.find((r) => r.id === id).status,
    "Expired",
  );
});
await test("Cancel and suspend, restore", async () => {
  await call(owner, "create", null, req);
  await call(owner, "cancel", await get());
  await call(admin, "suspend", donor);
  await assert.rejects(call(donor));
  await call(admin, "restore", donor);
  assert.equal((await call(donor)).me.available, false);
});
await test("Only the coordinator can read member history", async () => {
  const user = await call(admin, "member", donor);
  assert.ok(user.offers.length && user.history.length && user.activity.length);
  assert.ok((await call(admin, "member", owner)).submissions.length);
  assert.equal(user.profile.phone, undefined);
  await assert.rejects(call(other, "member", owner));
});
await test("Only one admin can be assigned", () =>
  assert.rejects(
    db.query("UPDATE life.people SET admin=true WHERE id=$1", [owner]),
  ));
await test("Pending inbox notices persist without duplicates", async () => {
  await call(owner, "create", null, req);
  const target = await get();
  await call(admin);
  const inbox = (await call(admin)).notices.filter(
    (n) => n.request === target && n.kind === "pending",
  );
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].seen, false);
  await call(admin, "read");
  assert.ok((await call(admin)).notices.every((n) => n.seen));
});
await db.close();
