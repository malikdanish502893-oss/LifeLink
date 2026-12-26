import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
export function check(ok, msg = "Action unavailable", status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
export function field(value, max = 80, min = 1) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
    "Check the length of each field.",
  );
  return value.trim();
}
function seal(value, key, id) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(id));
  return Buffer.concat([
    iv,
    c.update(value),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64");
}
function open(value, key, id) {
  if (!value) return "";
  const data = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  c.setAAD(Buffer.from(id));
  c.setAuthTag(data.subarray(-16));
  return Buffer.concat([
    c.update(data.subarray(12, -16)),
    c.final(),
  ]).toString();
}
const live = ["Active", "In progress"];
const groups = "A+ A- B+ B- AB+ AB- O+ O-".split(" ");
export async function run(tx, identity, key, b) {
  const { id } = identity,
    { action: a, target: t } = b;
  const q = async (sql, ...args) => (await tx.query(sql, args)).rows;
  const one = async (...args) => (await q(...args))[0];
  await q("SET LOCAL search_path=life");
  await q(
    "UPDATE requests SET status='Expired' WHERE deadline<=now() AND status IN ('Pending','Active','In progress')",
  );
  let me = await one("SELECT * FROM people WHERE id=$1", id);
  if (!me) {
    await q(
      "INSERT INTO people(id,name,city) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
      id,
      identity.name || "Member",
      identity.city || "",
    );
    me = await one("SELECT * FROM people WHERE id=$1", id);
  }
  check(
    me.state === "active",
    "Account inactive. Contact your coordinator.",
    403,
  );
  if (me.admin && !identity.mfa) return { mfa: true };
  const log = async () =>
    q(
      "INSERT INTO events(actor,action,target) VALUES ($1,$2,$3)",
      id,
      a,
      b.target || id,
    );
  const notify = async (user, req, kind, msg) =>
    q(
      "INSERT INTO notices(recipient,request,kind,message) VALUES ($1,$2,$3,$4) ON CONFLICT(recipient,request,kind) DO UPDATE SET message=excluded.message,seen=false,created=now()",
      user,
      req,
      kind,
      msg,
    );
  if (t)
    check(
      typeof t === "string" &&
        /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(t),
      "Invalid reference",
    );
  if (a === "member") {
    check(me.admin, "Administrator only", 403);
    const profile = await one(
      "SELECT id,name,city,area,state,bg,available,alerts FROM people WHERE id=$1",
      t,
    );
    check(profile, "Member unavailable", 404);
    const submissions = await q(
      "SELECT id,bg,units,hospital,status,created,reason FROM requests WHERE owner=$1 ORDER BY created DESC",
      t,
    );
    const offers = await q(
      "SELECT r.id,r.hospital,r.bg,r.status,s.decision,s.updated,s.shared_at FROM responses s JOIN requests r ON r.id=s.request WHERE s.donor=$1 ORDER BY s.updated DESC",
      t,
    );
    const history = await q(
      "SELECT place,donated FROM donations WHERE donor=$1 ORDER BY donated DESC",
      t,
    );
    const activity = await q(
      "SELECT action,created,target FROM events WHERE actor=$1 OR target=$1 ORDER BY created DESC",
      t,
    );
    await log();
    return { profile, submissions, offers, history, activity };
  }
  if (a === "introduce") {
    check(me.admin, "Administrator only", 403);
    const req = await one(
      "SELECT * FROM requests WHERE id=$1 AND status='In progress' AND owner<>$2 AND deadline>clock_timestamp() FOR UPDATE",
      t,
      id,
    );
    check(req, "Request is no longer open.");
    const sent = await one(
      `UPDATE responses s SET shared_at=now() FROM people p WHERE s.request=$1 AND s.donor=$2 AND s.donor=p.id AND p.state='active' AND p.phone IS NOT NULL AND s.decision='Accepted' AND s.consent AND s.allow_intro AND s.shared_at IS NULL RETURNING s.donor`,
      t,
      b.donor,
    );
    check(sent, "Donor consent unavailable or already shared.");
    await notify(
      req.owner,
      t,
      "intro-" + sent.donor,
      req.hospital + " • Donor details ready. Open this request.",
    );
    await notify(
      sent.donor,
      t,
      "shared",
      req.hospital + " • Your details were shared with the requester.",
    );
    await q(
      "INSERT INTO events(actor,action,target) VALUES ($1,$2,$3)",
      id,
      "Shared donor " + sent.donor.slice(0, 8),
      t,
    );
    return { ok: true };
  }
  const match = async () =>
    q(
      `INSERT INTO notices(recipient,request,kind,message)
 SELECT p.id,r.id,'invitation',r.bg||' requested at '||r.hospital
 FROM people p JOIN requests r ON p.bg=r.bg AND lower(p.city)=lower(r.city)
 WHERE NOT p.admin AND p.available AND p.alerts AND p.state='active' AND r.status IN ('Active','In progress') AND p.id<>r.owner
 AND NOT EXISTS(SELECT FROM responses s WHERE s.donor=p.id AND s.request=r.id)
 AND (p.id=$1 OR r.id=$2) ORDER BY lower(p.area)=lower(r.area) DESC ON CONFLICT DO NOTHING`,
      id,
      t || null,
    );
  if (a === "profile") {
    const phone = field(b.phone, 16, 0);
    check(
      !phone || /^\+?\d{7,15}$/.test(phone),
      "Enter 7–15 digits, with optional +.",
    );
    check(!b.bg || groups.includes(b.bg), "Invalid group");
    check(b.bg || !b.available, "Select a group before becoming available.");
    if (
      me.name !== field(b.name) ||
      me.bg !== b.bg ||
      phone !== open(me.phone, key, id)
    )
      await q(
        "UPDATE responses SET consent=false,allow_intro=false,shared_at=null WHERE donor=$1",
        id,
      );
    await q(
      "UPDATE people SET name=$2,city=$3,area=$4,phone=$5,bg=$6,available=$7,alerts=$8 WHERE id=$1",
      id,
      field(b.name),
      field(b.city),
      field(b.area, 80, 0),
      phone ? seal(phone, key, id) : null,
      b.bg || null,
      !!b.available,
      !!b.alerts,
    );
    await match();
  } else if (a === "availability") {
    check(me.bg, "Set your blood group in Profile first.");
    await q("UPDATE people SET available=NOT available WHERE id=$1", id);
    await match();
  } else if (a === "create" || a === "edit") {
    check(
      groups.includes(b.bg) &&
        ["Normal", "High", "Critical"].includes(b.urgency),
      "Choose a valid group and priority.",
    );
    check(
      Number.isInteger(+b.units) && b.units >= 1 && b.units <= 100,
      "Enter 1 to 100 units.",
    );
    const date = new Date(b.deadline);
    check(
      date > Date.now() && date - Date.now() < 32 * 86400000,
      "Choose a future deadline within 31 days.",
    );
    const params = [
      id,
      field(b.hospital, 150),
      field(b.city),
      field(b.area, 80, 0),
      b.bg,
      +b.units,
      b.urgency,
      date.toISOString(),
    ];
    if (a === "create") {
      check(
        (
          await one(
            "SELECT count(*) n FROM requests WHERE owner=$1 AND created>now()-interval '1 hour'",
            id,
          )
        ).n < 10,
        "Hourly request limit reached.",
      );
      const row = await one(
        "INSERT INTO requests(owner,hospital,city,area,bg,units,urgency,deadline) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        ...params,
      );
      b.target = row.id;
    } else
      check(
        await one(
          "UPDATE requests SET hospital=$2,city=$3,area=$4,bg=$5,units=$6,urgency=$7,deadline=$8 WHERE owner=$1 AND id=$9 AND status='Pending' RETURNING id",
          ...params,
          t,
        ),
      );
  } else if (
    [
      "approve",
      "reject",
      "cancel",
      "fulfill",
      "accept",
      "decline",
      "withdraw",
      "consent",
      "report",
    ].includes(a)
  ) {
    const r = await one("SELECT * FROM requests WHERE id=$1 FOR UPDATE", t);
    check(r, "Request unavailable", 404);
    const active = live.includes(r.status);
    const status = (s) => q("UPDATE requests SET status=$1 WHERE id=$2", s, t);
    if (["approve", "reject"].includes(a)) {
      check(me.admin && id !== r.owner, "Coordinator access required", 403);
      check(r.status === "Pending", "Already reviewed");
      if (a === "approve") {
        await status("Active");
        await match();
      } else
        await q(
          "UPDATE requests SET status='Rejected',reason=$2 WHERE id=$1",
          t,
          field(b.message, 300),
        );
      await notify(
        r.owner,
        t,
        "review",
        r.hospital +
          (a === "approve" ? " approved" : " declined by coordinator"),
      );
    } else if (["cancel", "fulfill"].includes(a)) {
      check(id === r.owner, "Only the requester can close this.", 403);
      check(active || (r.status === "Pending" && a === "cancel"));
      const end = a === "cancel" ? "Cancelled" : "Fulfilled";
      await status(end);
      await q(
        "UPDATE responses SET consent=false,allow_intro=false,shared_at=null WHERE request=$1",
        t,
      );
      for (const d of await q(
        "SELECT donor FROM responses WHERE request=$1 AND decision='Accepted'",
        t,
      ))
        await notify(d.donor, t, "closed", r.hospital + " • " + end);
    } else {
      check(active && r.owner !== id, "Request unavailable");
      const response = await one(
        "SELECT * FROM responses WHERE donor=$1 AND request=$2",
        id,
        t,
      );
      const eligible =
        me.available &&
        me.bg === r.bg &&
        me.city.toLowerCase() === r.city.toLowerCase();
      if (a === "report") {
        check(eligible || response);
        await q(
          "INSERT INTO messages(author,request,message) VALUES ($1,$2,$3)",
          id,
          t,
          field(b.message, 500),
        );
      } else {
        if (a === "consent" || a === "withdraw")
          check(response?.decision === "Accepted");
        else
          check(
            eligible && response?.decision !== "Accepted",
            "Check availability and previous response.",
          );
        const decision =
          a === "decline"
            ? "Declined"
            : a === "withdraw"
              ? "Withdrawn"
              : "Accepted";
        const share = decision === "Accepted" && b.share === true;
        check(!share || me.phone, "Save a phone number in Profile first.");
        await q(
          "INSERT INTO responses(request,donor,decision,consent,allow_intro) VALUES ($1,$2,$3,$4,$4) ON CONFLICT(request,donor) DO UPDATE SET decision=$3,consent=$4,allow_intro=$4,shared_at=CASE WHEN $4 THEN responses.shared_at END,updated=now()",
          t,
          id,
          decision,
          share,
        );
        if (share)
          await q(
            `INSERT INTO notices(recipient,request,kind,message)
 SELECT id,$1,$2,$3 FROM people WHERE admin ON CONFLICT(recipient,request,kind) DO UPDATE SET seen=false,created=now(),message=excluded.message`,
            t,
            "ready-" + id,
            r.hospital + " • Donor consent received. Review contact sharing.",
          );
        if (a !== "decline")
          await notify(
            r.owner,
            t,
            id,
            r.hospital +
              " • " +
              (a === "consent" ? "Contact preferences updated" : decision),
          );
        await status(
          (await one(
            "SELECT 1 FROM responses WHERE request=$1 AND decision='Accepted'",
            t,
          ))
            ? "In progress"
            : "Active",
        );
      }
    }
  } else if (a === "donation") {
    check(
      me.bg &&
        /^\d{4}-\d\d-\d\d$/.test(b.date) &&
        new Date(b.date) <= Date.now() &&
        new Date(b.date).toISOString().startsWith(b.date),
      "Check your donor profile and donation date.",
    );
    await q(
      "INSERT INTO donations(donor,place,donated) VALUES ($1,$2,$3)",
      id,
      field(b.place),
      b.date,
    );
  } else if (a === "read")
    await q("UPDATE notices SET seen=true WHERE recipient=$1", id);
  else if (a === "feedback")
    await q(
      "INSERT INTO messages(author,message) VALUES ($1,$2)",
      id,
      field(b.message, 500),
    );
  else if (["suspend", "restore", "deactivate"].includes(a)) {
    const target = a === "deactivate" ? id : t;
    check(a === "deactivate" || me.admin, "Administrator only", 403);
    check(
      await one(
        "UPDATE people SET state=$2,available=false WHERE id=$1 AND NOT admin AND state=$3 RETURNING id",
        target,
        a === "deactivate"
          ? "deactivated"
          : a === "restore"
            ? "active"
            : "suspended",
        a === "restore" ? "suspended" : "active",
      ),
    );
    if (a !== "restore") {
      await q(
        "UPDATE requests SET status='Cancelled' WHERE owner=$1 AND status IN ('Pending','Active','In progress')",
        target,
      );
      await q(
        "UPDATE responses SET consent=false,allow_intro=false,shared_at=null,decision='Withdrawn' WHERE donor=$1 AND decision='Accepted' AND request IN(SELECT id FROM requests WHERE status='In progress')",
        target,
      );
      await q(
        "UPDATE requests r SET status='Active' WHERE status='In progress' AND NOT EXISTS(SELECT FROM responses s WHERE s.request=r.id AND decision='Accepted')",
      );
    }
  } else check(a === "state", "Unknown operation");
  if (a !== "state") {
    await log();
    return { ok: true };
  }
  me.phone = open(me.phone, key, id);
  const requests = await q(
    `SELECT r.*,r.owner=$1 AS mine,s.decision,(s.consent AND s.allow_intro) AS consent,s.shared_at FROM requests r LEFT JOIN responses s ON s.request=r.id AND s.donor=$1
 WHERE r.owner=$1 OR $2 OR s.donor IS NOT NULL OR ($3 AND r.status IN ('Active','In progress') AND r.bg=$4 AND lower(r.city)=lower($5))
 ORDER BY (lower(r.area)=lower($6) AND r.area<>'') DESC,CASE urgency WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 ELSE 3 END,deadline`,
    id,
    me.admin,
    me.available,
    me.bg,
    me.city,
    me.area,
  );
  for (const r of requests) {
    if (!me.admin) delete r.owner;
    if (!r.mine && !me.admin) delete r.reason;
  }
  const contacts = await q(
    `SELECT s.request,p.id,CASE WHEN s.consent AND s.allow_intro AND s.shared_at IS NOT NULL AND r.status='In progress' THEN p.phone END phone, CASE WHEN s.consent AND s.allow_intro AND s.shared_at IS NOT NULL AND r.status='In progress' THEN p.name END name, (s.consent AND s.allow_intro AND r.status='In progress') waiting FROM responses s JOIN people p ON p.id=s.donor JOIN requests r ON r.id=s.request WHERE r.owner=$1 AND s.decision='Accepted' AND p.state='active'`,
    id,
  );
  for (const c of contacts) {
    c.phone = open(c.phone, key, c.id);
    c.ref = c.id.slice(0, 6);
    delete c.id;
  }
  if (me.admin)
    await q(
      `INSERT INTO notices(recipient,request,kind,message)
    SELECT $1,r.id,'pending',r.bg||' • '||r.hospital||' needs review' FROM requests r WHERE status='Pending' AND owner<>$1
    ON CONFLICT(recipient,request,kind) DO NOTHING`,
      id,
    );
  const introductions = me.admin
    ? await q(`SELECT s.request,s.donor,p.name,s.shared_at,(s.consent AND s.allow_intro AND p.phone IS NOT NULL) AS ready
    FROM responses s JOIN people p ON p.id=s.donor JOIN requests r ON r.id=s.request
    WHERE s.decision='Accepted' AND p.state='active' AND r.status='In progress' ORDER BY s.updated DESC`)
    : [];
  const notices = await q(
    "SELECT * FROM notices WHERE recipient=$1 ORDER BY created DESC LIMIT 100",
    id,
  );
  const donations = await q(
    "SELECT * FROM donations WHERE donor=$1 ORDER BY donated DESC",
    id,
  );
  const events = await q(
    "SELECT * FROM events WHERE actor=$1 OR $2 ORDER BY created DESC LIMIT 100",
    id,
    me.admin,
  );
  const users = me.admin
    ? await q(
        "SELECT p.id,p.name,p.state,p.admin,p.available,p.bg,p.city,p.area,EXISTS(SELECT FROM requests r WHERE r.owner=p.id) OR p.bg IS NULL AS requester,EXISTS(SELECT FROM responses s WHERE s.donor=p.id) OR p.bg IS NOT NULL AS donor FROM people p ORDER BY name",
      )
    : [];
  const messages = me.admin
    ? await q("SELECT * FROM messages ORDER BY created DESC LIMIT 100")
    : [];
  return {
    me,
    requests,
    contacts,
    introductions,
    notices,
    donations,
    events,
    users,
    messages,
  };
}
