import "bootstrap/dist/css/bootstrap-reboot.min.css";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
import "@fontsource-variable/fraunces/index.css";
import { strong } from "./password.js";
import isEmail from "validator/lib/isEmail.js";
const art = `<svg class="art" viewBox="0 0 490 340" aria-hidden="true">
<g transform="translate(244 167) rotate(-10)">
${Array.from({ length: 17 }, (_, j) => `<path transform="scale(${1 - j * 0.049})" d="M0 154 C-58 111 -197 43 -184 -55 C-172 -142 -62 -156 0 -85 C55 -149 162 -150 182 -57 C202 39 59 124 0 154Z" stroke="${["#ff785e", "#f04a50", "#ff9a75", "#ffcf9f"][Math.floor(j / 5)]}" stroke-width="${3 / (1 - j * 0.049)}" fill="none"/>`).join("")}
</g><path d="M0 177h111l14-21 17 42 21-84 19 110 19-47h24m39 0h55l12-20 19 45 14-25h126" stroke="#fff1d8" fill="none" stroke-width="3" stroke-linejoin="round"/>
<g fill="#fff1d8"><circle cx="244" cy="177" r="12"/><path d="M408 30l5 20 20 5-20 5-5 20-5-20-20-5 20-5zm-332 192 4 14 14 4-14 4-4 14-4-14-14-4 14-4z"/></g></svg>`;
import {
  createElement,
  LayoutDashboard,
  HeartHandshake,
  ClipboardList,
  History,
  Bell,
  UserRound,
  LogOut,
  Plus,
  MapPin,
  Clock3,
  Droplet,
  ArrowRight,
  ShieldCheck,
  HeartPulse,
  Users,
  MessagesSquare,
  ChevronRight,
  X,
  Menu,
  Activity,
  RefreshCw,
  Hospital,
  Check,
} from "lucide";
const icons = {
  Overview: LayoutDashboard,
  Matches: HeartHandshake,
  Requests: ClipboardList,
  History,
  Inbox: Bell,
  Profile: UserRound,
  Logout: LogOut,
  Plus,
  MapPin,
  Clock3,
  Droplet,
  ArrowRight,
  ShieldCheck,
  HeartPulse,
  Users,
  Feedback: MessagesSquare,
  ChevronRight,
  X,
  Menu,
  Activity,
  RefreshCw,
  Hospital,
  Check,
};
const i = (k) => createElement(icons[k]).outerHTML;
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dialog = $("dialog");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const date = (d) =>
  new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const inputDate = (d) =>
  new Date(+new Date(d) - new Date(d).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const btn = (act, label, icon = "", cl = "", target = "") =>
  `<button type="button" class="${cl}" data-act="${act}" data-id="${target}" aria-label="${esc(label || icon)}">${icon ? i(icon) : ""}${esc(label)}</button>`;
const field = (
  label,
  name,
  value = "",
  type = "text",
  attrs = 'required maxlength="80"',
) =>
  `<label>${label}<input autocomplete="${type === "password" ? "new-password" : name === "code" ? "one-time-code" : "off"}" data-key="${name}" type="${type}" name="ll_${crypto.randomUUID()}" value="${esc(value)}" ${attrs}></label>`;
const select = (label, name, options, value) =>
  `<label>${label}<select name="${name}">${options.map((o) => `<option value="${o}" ${value === o ? "selected" : ""}>${o || "Requester only"}</option>`).join("")}</select></label>`;
const tick = (name, label, on = false) =>
  `<label class="tick"><input type="checkbox" name="${name}" ${on ? "checked" : ""}>${label}</label>`;
const form = (action, body, text, target = "") =>
  `<form autocomplete="off" data-form="${action}" data-id="${target}">${body}<button class="primary">${text}</button></form>`;
const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const logo = `<strong class="logo">${i("HeartPulse")}Life<span>Link</span></strong>`;
let cfg,
  sb,
  state,
  page = "Overview",
  filter = "All",
  timer,
  busy = false,
  factor,
  version = 0;
function toast(msg) {
  $("#toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").textContent = ""), 5000);
}
function modal(title, html) {
  dialog.innerHTML = `<div class="row"><h2>${esc(title)}</h2>${btn("close", "", "X", "plain")}</div>${html}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
async function api(action, body = {}) {
  const token = sb
    ? (await sb.auth.getSession()).data.session?.access_token
    : sessionStorage.token;
  const res = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ ...body, action }),
  });
  const data = await res.json();
  if (!res.ok) {
    if ([401, 403].includes(res.status) && action === "state") {
      sessionStorage.clear();
      auth();
    }
    throw Error(data.error);
  }
  return data;
}
let challenge = "",
  cooldown = 0;
function clock() {
  const button = $("[data-act=resend]");
  if (!button) return;
  const seconds = Math.ceil((cooldown - Date.now()) / 1000);
  button.disabled = seconds > 0;
  button.textContent =
    seconds > 0 ? "Resend in " + seconds + "s" : "Resend code";
}
setInterval(clock, 1000);
function auth(mode = "login", email = "") {
  version++;
  state = null;
  dialog.close();
  dialog.innerHTML = "";
  const otp = ["verify", "reset"].includes(mode),
    register = mode === "register",
    login = mode === "login";
  const title = {
    login: "Welcome back",
    register: "Join LifeLink",
    forgot: "Reset your password",
    verify: "Check your inbox",
    reset: "Set a new password",
    mfa: "Verify administrator",
  }[mode];
  const blurb = otp
    ? (cfg.delivery === "terminal"
        ? "Find your six-digit test code in the server terminal."
        : "Enter the six-digit code sent to " + esc(email) + ".") +
      " The code expires in 10 minutes."
    : register
      ? "Create one account to donate or request blood."
      : login
        ? "Sign in to manage requests and donations."
        : mode === "forgot"
          ? "Enter your account email to receive a reset code."
          : "Enter the code from your authenticator.";
  const test = cfg.delivery === "terminal",
    missing = cfg.delivery === "missing";
  app.innerHTML = `<div class="gate"><div class="poster">${logo}<div><small>COMMUNITY BLOOD NETWORK</small><h1>Give blood.<br>Find <em>support.</em></h1></div>${art}<div class="promise">${i("ShieldCheck")}<div><b>Your contact, your choice</b><small>Share your number only when you choose to help.</small></div></div></div>
 <div class="access"><section>${logo}<h1>${otp && test ? "Enter test code" : title}</h1><p>${blurb}</p>
 ${test ? '<div class="warning">Classroom mode · Test codes appear in the terminal. No email is sent.</div>' : missing ? '<div class="warning">Email delivery needs setup. See README.md to connect a sender or start classroom mode.</div>' : ""}
 ${form(
   mode,
   (mode === "mfa" || otp
     ? ""
     : field(
         "Email address",
         "email",
         email,
         "email",
         'required maxlength="254" placeholder="you@example.com"',
       )) +
     (otp || mode === "mfa"
       ? field(
           "Six-digit code",
           "code",
           "",
           "text",
           'required pattern="[0-9]{6}" inputmode="numeric" maxlength="6" placeholder="000000"',
         )
       : "") +
     (["forgot", "verify", "mfa"].includes(mode)
       ? ""
       : field(
           mode === "reset" ? "New password" : "Password",
           "password",
           "",
           "password",
           'required minlength="12" maxlength="72" placeholder="Enter your password"',
         )) +
     (register || mode === "reset"
       ? "<small>Use 12–72 characters with an uppercase letter, lowercase letter, number and symbol.</small>"
       : "") +
     (login ? btn("forgot", "Forgot password?", "", "plain") : ""),
   {
     login: "Sign in",
     register: "Send verification code",
     forgot: "Send reset code",
     reset: "Update password",
     verify: "Verify email",
     mfa: "Verify code",
   }[mode] + i("ArrowRight"),
 )}
 <div class="foot">${login ? "New to LifeLink? " + btn("register", "Create account", "", "plain") : (otp ? btn("resend", "Resend code", "", "plain") : "") + btn("login", "Back to sign in", "", "plain")}</div></section></div></div>`;
  clock();
}
async function authenticate(a, b) {
  if (["register", "reset"].includes(a) && !strong(b.password))
    throw Error(
      "Use 12–72 characters with uppercase, lowercase, number and symbol.",
    );
  if (b.email) {
    b.email = b.email.trim().toLowerCase();
    if (
      !isEmail(b.email, { allow_utf8_local_part: false }) ||
      b.email.includes('"')
    )
      throw Error("Enter a valid email address.");
  }
  if (["verify", "reset"].includes(a)) b.email = challenge;
  if (a === "resend") b = { email: challenge };
  if (!sb) {
    const d = await api(a, b);
    if (d.next) {
      cooldown = Date.now() + 60000;
      challenge = b.email;
      if (
        a === "resend" ||
        (a === "forgot" && $("form").dataset.form === "reset")
      ) {
        clock();
        return toast("New code requested. Use the latest code.");
      }
      return auth(d.next, b.email);
    }
    sessionStorage.token = d.token;
  } else {
    let result;
    if (a === "register")
      result = await sb.auth.signUp({ email: b.email, password: b.password });
    if (a === "resend")
      result = await sb.auth.resend({ type: "signup", email: b.email });
    if (a === "login")
      result = await sb.auth.signInWithPassword({
        email: b.email,
        password: b.password,
      });
    if (a === "forgot") result = await sb.auth.resetPasswordForEmail(b.email);
    if (a === "verify" || a === "reset") {
      result = await sb.auth.verifyOtp({
        email: b.email,
        token: b.code,
        type: a === "verify" ? "email" : "recovery",
      });
      if (a === "reset" && !result.error)
        result = await sb.auth.updateUser({ password: b.password });
    }
    if (a === "mfa")
      result = await sb.auth.mfa.challengeAndVerify({
        factorId: factor,
        code: b.code,
      });
    if (result?.error) throw result.error;
    if (["forgot", "register", "resend"].includes(a)) {
      if (a === "register" && result.data.session) {
        await sb.auth.signOut();
        throw Error("Enable email confirmation in Supabase.");
      }
      challenge = b.email;
      cooldown = Date.now() + 60000;
      if (
        a === "resend" ||
        (a === "forgot" && $("form").dataset.form === "reset")
      ) {
        clock();
        return toast("New code requested.");
      }
      return auth(a === "forgot" ? "reset" : "verify", challenge);
    }
  }
  challenge = "";
  page = "Overview";
  filter = "All";
  await load();
}
async function load(poll = false) {
  const v = ++version,
    d = await api("state");
  if (v !== version) return;
  if (d.mfa) {
    const list = await sb.auth.mfa.listFactors();
    if (list.error) throw list.error;
    factor = list.data.totp[0]?.id;
    auth("mfa");
    if (!factor) {
      const r = await sb.auth.mfa.enroll({ factorType: "totp" });
      if (r.error) throw r.error;
      factor = r.data.id;
      const hint = document.createElement("p");
      hint.textContent =
        "Enter this setup key in your authenticator app: " + r.data.totp.secret;
      $("form").prepend(hint);
    }
    return;
  }
  if (
    poll &&
    (dialog.open || busy || JSON.stringify(state) === JSON.stringify(d))
  )
    return;
  state = d;
  if (!state.me.city) page = "Profile";
  render();
}
const live = (r) => ["Active", "In progress"].includes(r.status);
const matches = () =>
  state.requests.filter(
    (r) =>
      !r.mine &&
      live(r) &&
      (r.decision === "Accepted" ||
        (state.me.available &&
          state.me.bg === r.bg &&
          r.city.toLowerCase() === state.me.city.toLowerCase())),
  );
const empty = (text) => `<p class="empty">${text}</p>`;
const heading = (title, extra = "") =>
  `<div class="row"><h2>${title}</h2>${extra}</div>`;
const item = (title, sub, extra = "") =>
  `<article><div><b>${esc(title)}</b><small>${esc(sub)}</small></div><div class="actions">${extra}</div></article>`;
function cards(rows) {
  return rows.length
    ? `<div class="cards">${rows.map((r) => `<section class="card"><div class="row"><strong class="group">${r.bg}</strong><span class="pill ${r.urgency}">${r.urgency}</span></div><h3>${esc(r.hospital)}</h3><p>${i("MapPin")}${esc([r.area, r.city].filter(Boolean).join(", "))}</p><p>${i("Droplet")}${r.units} unit${r.units > 1 ? "s" : ""} requested</p><p>${i("Clock3")}By ${date(r.deadline)}</p><footer><b>${r.decision || r.status}</b>${btn("details", "View details", "ChevronRight", "plain", r.id)}</footer></section>`).join("")}</div>`
    : empty("No requests to show yet.");
}
function render() {
  const {
      me: m,
      requests: rs,
      notices,
      events,
      users,
      donations,
      messages,
    } = state,
    admin = m.admin;
  const unread = notices.filter((n) => !n.seen).length;
  const tabs = admin
    ? [
        "Overview",
        "Requests",
        "Users",
        "Inbox",
        "Feedback",
        "History",
        "Profile",
      ]
    : [
        "Overview",
        "Matches",
        "Requests",
        "History",
        "Inbox",
        "Profile",
        "Feedback",
      ];
  const mine = rs.filter((r) => r.mine),
    queue = rs.filter((r) => r.status === "Pending" && !r.mine),
    near = matches(),
    open = near.filter((r) => !r.decision);
  const metric = (icon, label, value) =>
    `<section class="stat">${i(icon)}<div><small>${label}</small><strong>${value}</strong></div></section>`;
  const view = admin ? queue : m.bg ? open : mine;
  const progress = mine.filter((r) => live(r) || r.status === "Pending").length;
  const ready = admin
    ? rs.filter((r) =>
        state.introductions.some(
          (c) => c.request === r.id && c.ready && !c.shared_at,
        ),
      )
    : [];
  const overview = `<div class="hero"><div><small>${i("MapPin")}${esc(m.city || "Set your location")}</small><h1>${admin ? "Review queue" : "Hello, " + esc(m.name.split(" ")[0]) + "!"}</h1><p>${admin ? queue.length + " pending · " + ready.length + " ready for contact sharing" : open.length ? open.length + " new " + m.bg + " request" + (open.length === 1 ? "" : "s") + " near you." : m.bg ? "Your community appreciates your support." : "Join the donor network or request blood."}</p>${admin ? btn("pending", "Review pending", "Requests", "primary") : btn("new", "Request blood", "Plus", "primary")}${!m.bg && !admin ? btn("Profile", "Become a donor", "", "plain") : ""}</div>${art}</div>
 <div class="stats">${admin ? metric("Users", "Members", users.length) + metric("Matches", "Available donors", users.filter((u) => u.available).length) + metric("Check", "Fulfilled", rs.filter((r) => r.status === "Fulfilled").length) : metric("Requests", "Open requests", progress) + metric("Matches", m.bg ? "Nearby matches" : "Responses", m.bg ? near.length : state.contacts.length) + metric("HeartPulse", m.bg ? "Donations" : "Fulfilled", m.bg ? donations.length : mine.filter((r) => r.status === "Fulfilled").length)}</div>
 ${heading(admin ? "Pending review" : m.bg ? "Nearby requests" : "Your requests", btn(admin ? "pending" : !m.bg ? "Requests" : "Matches", "View all", "ArrowRight", "plain"))}${cards(view.slice(0, 3))}`;
  let content = admin
    ? (unread
        ? btn(
            "Inbox",
            unread +
              " unread notification" +
              (unread === 1 ? "" : "s") +
              " · Open inbox",
            "Inbox",
            "noticeBar",
          )
        : "") +
      overview +
      (ready.length ? heading("Ready to share") + cards(ready) : "")
    : overview;
  if (["Requests", "Matches"].includes(page)) {
    const list = page === "Matches" ? near : admin ? rs : mine;
    const filters =
      page === "Matches"
        ? ["All", "Critical", "Accepted", "Declined", "Withdrawn"]
        : ["All", "Pending", "Active", "In progress", "Fulfilled", "Closed"];
    content =
      heading(
        page === "Matches"
          ? "Matching requests"
          : admin
            ? "All requests"
            : "My requests",
        page === "Requests" && !admin
          ? btn("new", "Request blood", "Plus", "primary")
          : "",
      ) +
      `<div class="actions">${filters.map((f) => btn("filter", f, "", filter === f ? "selected" : "", f)).join("")}</div>` +
      cards(
        list.filter(
          (r) =>
            filter === "All" ||
            [r.urgency, r.status, r.decision].includes(filter) ||
            (filter === "Closed" && !live(r) && r.status !== "Pending"),
        ),
      );
  }
  if (page === "Inbox")
    content =
      heading("Notifications", btn("read", "Mark all read", "Check")) +
      `<section>${notices.map((n) => item((n.seen ? "" : "● ") + n.message, date(n.created), rs.some((r) => r.id === n.request) ? btn("details", "Open", "", "", n.request) : "")).join("") || empty("You’re up to date.")}</section>`;
  if (page === "History")
    content =
      (admin
        ? ""
        : heading(
            "Self-reported donations",
            m.bg ? btn("donation", "Record donation", "Plus") : "",
          ) +
          "<section>" +
          donations
            .map((d) => item(d.place, String(d.donated).slice(0, 10)))
            .join("") +
          "</section>") +
      heading(admin ? "Audit log" : "Recent activity") +
      "<section>" +
      events
        .map((e) =>
          item(
            e.action + " · " + e.target.slice(0, 8),
            date(e.created) + (admin ? " · Actor " + e.actor.slice(0, 8) : ""),
          ),
        )
        .join("") +
      "</section>";
  if (page === "Users" && admin) {
    const members = users.filter(
      (u) =>
        !u.admin &&
        (filter === "All" || (filter === "Donors" ? u.donor : u.requester)),
    );
    content =
      heading(
        "Members",
        '<div class="actions">' +
          ["All", "Donors", "Requesters"]
            .map((f) => btn("filter", f, "", filter === f ? "selected" : "", f))
            .join("") +
          "</div>",
      ) +
      "<section>" +
      (members
        .map((u) =>
          item(
            u.name,
            [
              u.donor ? "Donor" : "",
              u.requester ? "Requester" : "",
              u.bg,
              u.city,
              u.state,
              u.id.slice(0, 8),
            ]
              .filter(Boolean)
              .join(" · "),
            btn("member", "View history", "History", "", u.id) +
              (u.state === "deactivated"
                ? ""
                : u.state === "active"
                  ? btn("suspend", "Suspend", "", "", u.id)
                  : btn("restore", "Restore", "", "", u.id)),
          ),
        )
        .join("") || empty("No members in this group yet.")) +
      "</section>";
  }
  if (page === "Feedback")
    content =
      heading(admin ? "Reports & feedback" : "Send feedback") +
      "<section>" +
      (admin
        ? messages
            .map((m) =>
              item(
                m.message,
                date(m.created) + " · " + m.author.slice(0, 8),
                m.request
                  ? btn("details", "Reported request", "", "", m.request)
                  : "",
              ),
            )
            .join("") || empty("No feedback yet.")
        : messageForm("feedback")) +
      "</section>";
  if (page === "Profile")
    content =
      heading("Profile & privacy") +
      "<section>" +
      form(
        "profile",
        field("Name", "name", m.city ? m.name : "") +
          field("City", "city", m.city) +
          field("Area", "area", m.area, "text", 'maxlength="80"') +
          field(
            "Private phone · changing it revokes sharing",
            "phone",
            m.phone,
            "tel",
            'maxlength="16"',
          ) +
          (admin
            ? ""
            : select("Self-reported blood group", "bg", ["", ...groups], m.bg) +
              tick("available", "Available to donate", m.available) +
              tick("alerts", "Receive matching alerts", m.alerts)),
        "Save profile",
      ) +
      (admin ? "" : btn("deactivate", "Deactivate account", "", "plain")) +
      "</section>";
  app.innerHTML = `<aside>${logo}<nav>${tabs.map((k) => btn(k, k === "Requests" && !admin ? "My requests" : k === "History" && admin ? "Audit log" : k, k, page === k ? "selected" : "")).join("")}</nav>${btn("Logout", "Sign out", "Logout", "plain")}</aside><main><header>${btn("menu", "", "Menu", "plain mobile")}<b>${page}</b><div class="actions">${!admin && m.bg ? btn("availability", m.available ? "Available" : "Unavailable", "", m.available ? "on" : "") : ""}${btn("refresh", "", "RefreshCw", "plain")}${btn("Inbox", unread ? String(unread) : "", "Inbox", "plain")}${btn("Profile", m.name.slice(0, 1).toUpperCase(), "", "avatar")}</div></header>${content}<small class="note">${i("ShieldCheck")}Coordination only. A blood centre must assess eligibility and compatibility. Use fictional data for classroom testing.</small></main>`;
}
function messageForm(a, target = "") {
  return form(
    a,
    field(
      "Message · omit personal or medical details",
      "message",
      "",
      "text",
      'required maxlength="300"',
    ),
    "Submit",
    target,
  );
}
function request(r = {}) {
  modal(
    r.id ? "Edit request" : "Request blood",
    form(
      r.id ? "edit" : "create",
      select("Requested blood group", "bg", groups, r.bg) +
        field("Hospital · no patient details", "hospital", r.hospital) +
        field("City", "city", r.city || "") +
        field("Area", "area", r.area ?? "", "text", 'maxlength="80"') +
        field(
          "Units requested",
          "units",
          r.units || 1,
          "number",
          'required min="1" max="100"',
        ) +
        select(
          "Priority",
          "urgency",
          ["Normal", "High", "Critical"],
          r.urgency,
        ) +
        field(
          "Needed by · local time",
          "deadline",
          inputDate(r.deadline || Date.now() + 86400000),
          "datetime-local",
          "required",
        ),
      "Submit for review",
      r.id,
    ),
  );
}
function details(r) {
  const { me, contacts } = state,
    t = r.id,
    active = live(r);
  const action = (a, l) => btn(a, l, "", "", t);
  let html = `<p>${r.bg} · ${r.units} unit(s) · ${r.urgency} · ${r.status}</p><p>${esc(r.area)} ${esc(r.city)} · By ${date(r.deadline)}</p><small>Ref ${t.slice(0, 8)} · ${esc(r.reason)}</small>`;
  if (r.mine) {
    html += contacts
      .filter((c) => c.request === t)
      .map((c) =>
        item(
          c.name || "Volunteer " + c.ref,
          c.phone ||
            (c.waiting
              ? "Waiting for admin to share contact"
              : "Contact private"),
        ),
      )
      .join("");
    html +=
      (r.status === "Pending" ? action("edit", "Edit") : "") +
      (active ? action("fulfill", "Mark fulfilled") : "") +
      (active || r.status === "Pending"
        ? action("cancel", "Cancel request")
        : "");
  } else if (me.admin) {
    const owner = state.users.find((u) => u.id === r.owner);
    html += item(
      owner?.name || "Member",
      "Requester · " + r.owner.slice(0, 8),
      btn("member", "View history", "", "", r.owner),
    );
    if (r.status === "Pending")
      html += action("approve", "Approve") + action("reject", "Reject");
    if (active) {
      const volunteers = state.introductions.filter((c) => c.request === t);
      html +=
        "<h3>Accepted donors</h3>" +
        (volunteers
          .map((c) =>
            item(
              c.name,
              c.shared_at
                ? "Shared " + date(c.shared_at)
                : c.ready
                  ? "Permission granted"
                  : "Contact private",
              btn("member", "History", "", "", c.donor) +
                (c.ready && !c.shared_at
                  ? btn(
                      "introduce",
                      "Share name & phone",
                      "",
                      "primary",
                      t + ":" + c.donor,
                    )
                  : ""),
            ),
          )
          .join("") || empty("Waiting for a donor to accept."));
    }
  } else if (!me.admin && active) {
    const accepted = r.decision === "Accepted";
    html += form(
      accepted ? "consent" : "accept",
      me.phone
        ? tick(
            "share",
            "Let the administrator send my name and phone to this requester. I can revoke access while the request is open.",
            r.consent,
          )
        : "<p>Add a phone in Profile to enable contact sharing.</p>",
      accepted ? "Update consent" : "Accept request",
      t,
    );
    html += accepted
      ? action("withdraw", "Withdraw")
      : action("decline", "Decline");
    html += action("report", "Report");
  }
  modal(r.hospital, html);
}
async function handle(a, t, b) {
  if (a === "close") return dialog.close();
  if (a === "menu") return $("aside").classList.toggle("shown");
  if (a === "Logout") {
    if (sb) await sb.auth.signOut();
    else await api("logout");
    sessionStorage.clear();
    return auth();
  }
  if (a === "resend")
    return authenticate(
      $("form").dataset.form === "reset" ? "forgot" : "resend",
      { email: challenge },
    );
  if (["login", "register", "forgot", "reset", "verify", "mfa"].includes(a))
    return b ? authenticate(a, b) : auth(a);
  if (a === "pending") {
    page = "Requests";
    filter = "Pending";
    render();
    return;
  }
  if (a === "member") {
    const {
      profile: p,
      submissions,
      offers,
      history,
      activity,
    } = await api("member", { target: t });
    const list = (title, rows, format) =>
      "<h3>" +
      title +
      " (" +
      rows.length +
      ")</h3>" +
      (rows.map(format).join("") || "<small>None recorded</small>");
    const open = (r) => btn("details", "Open", "", "", r.id);
    return modal(
      p.name,
      "<p>" +
        esc(
          [
            p.city,
            p.area,
            p.bg,
            p.state,
            p.bg ? (p.available ? "Available" : "Unavailable") : "",
            p.id.slice(0, 8),
          ]
            .filter(Boolean)
            .join(" · "),
        ) +
        "</p>" +
        list("Requests", submissions, (r) =>
          item(
            r.hospital,
            r.bg +
              " · " +
              r.units +
              " units · " +
              r.status +
              " · " +
              date(r.created),
            open(r),
          ),
        ) +
        list("Donor responses", offers, (r) =>
          item(
            r.hospital,
            r.decision + " · " + r.status + " · " + date(r.updated),
            open(r),
          ),
        ) +
        list("Self-reported donations", history, (r) =>
          item(r.place, String(r.donated).slice(0, 10)),
        ) +
        list("Account activity", activity, (r) =>
          item(r.action, date(r.created) + " · " + r.target.slice(0, 8)),
        ),
    );
  }
  if (a === "introduce") {
    const [target, donor] = t.split(":");
    if (!confirm("Send this donor’s name and phone to this requester?")) return;
    await api("introduce", { target, donor });
    dialog.close();
    await load();
    return toast("Contact shared with the requester");
  }
  if (a === "refresh") return load();
  if (a === "filter") {
    filter = t;
    return render();
  }
  if (icons[a]) {
    page = a;
    filter = "All";
    render();
    return window.scrollTo(0, 0);
  }
  const r = state.requests.find((r) => r.id === t);
  if (!b) {
    if (a === "details") return details(r);
    if (a === "new" || a === "edit") return request(r);
    if (["reject", "report"].includes(a))
      return modal(
        a === "reject" ? "Reason for rejection" : "Report request",
        messageForm(a, t),
      );
    if (a === "donation")
      return modal(
        "Record donation",
        form(
          a,
          field("Donation centre", "place") +
            field("Date", "date", "", "date", "required"),
          "Save donation",
        ),
      );
    if (
      [
        "suspend",
        "cancel",
        "deactivate",
        "fulfill",
        "withdraw",
        "approve",
      ].includes(a) &&
      !confirm("Confirm " + a + "?")
    )
      return;
  }
  if (b?.deadline) b.deadline = new Date(b.deadline).toISOString();
  if (b) b.share = !!b.share;
  await api(a, { ...b, target: t || undefined });
  dialog.close();
  if (a === "deactivate") return handle("Logout");
  if (["create", "edit", "profile"].includes(a)) {
    page = a === "profile" ? "Overview" : "Requests";
    filter = "All";
  }
  await load();
  toast("Saved successfully");
}
async function dispatch(a, t, b) {
  if (busy) return;
  busy = true;
  const submit = document.querySelector("form button.primary");
  if (submit) submit.disabled = true;
  try {
    await handle(a, t, b);
  } catch (e) {
    if (dialog.open) {
      dialog.querySelector(".error")?.remove();
      const p = document.createElement("p");
      p.className = "error";
      p.textContent = e.message;
      dialog.append(p);
    } else toast(e.message);
  } finally {
    busy = false;
    if (submit) submit.disabled = false;
  }
}
document.onclick = (e) => {
  const el = e.target.closest("[data-act]");
  if (!e.target.closest("aside")) $("aside")?.classList.remove("shown");
  if (el) dispatch(el.dataset.act, el.dataset.id);
};
document.onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  dispatch(
    f.dataset.form,
    f.dataset.id,
    Object.fromEntries(
      [...f.elements]
        .filter((x) => x.name && (x.type !== "checkbox" || x.checked))
        .map((x) => [x.dataset.key || x.name, x.value]),
    ),
  );
};
async function init() {
  cfg = await api("config");
  if (!cfg.local) {
    const { createClient } = await import("@supabase/supabase-js");
    sb = createClient(cfg.url, cfg.publishable);
    const session = (await sb.auth.getSession()).data.session;
    if (!session) return auth();
  } else if (!sessionStorage.token) {
    return auth();
  }
  await load();
}
init().catch((e) => {
  if (cfg) auth();
  else
    app.textContent =
      "Server unavailable. Start the application with npm start.";
  toast(e.message);
});
setInterval(() => {
  if (
    state &&
    !busy &&
    !dialog.open &&
    page !== "Profile" &&
    page !== "Feedback" &&
    !document.hidden
  )
    load(true).catch((e) => toast(e.message));
}, 15000);
