import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
test("Session, verification, password reset and logout", async () => {
  const proc = spawn(process.execPath, ["local.js"], {
    env: { ...process.env, TEST_MEMORY: "1", PORT: "17493" },
  });
  let logs = "";
  proc.stdout.on("data", (s) => (logs += s));
  const wait = async (pattern) => {
    for (let i = 0; i < 300; i++) {
      if (pattern.test(logs)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error("Timed out waiting for test server");
  };
  const email = "test@example.test",
    password = "Fictional-test-pass1!",
    next = "Second-fictional-pass1!";
  const send = async (action, extra = {}, token = "") => {
    const res = await fetch("http://127.0.0.1:17493/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: "Bearer " + token,
      },
      body: JSON.stringify({ action, email, password, ...extra }),
    });
    return res.json();
  };
  try {
    await wait(/ready at/);
    assert.ok((await send("state")).error);
    assert.equal((await send("register")).next, "verify");
    await wait(/code /);
    const code = logs.trim().split(" ").pop();
    assert.ok((await send("login")).error);
    const { token } = await send("verify", { code });
    assert.ok(token);
    assert.ok((await send("verify", { code })).error);
    assert.ok((await send("state", {}, token)).me);
    logs = "";
    await send("forgot");
    await wait(/code /);
    assert.ok(
      (
        await send("reset", {
          code: logs.trim().split(" ").pop(),
          password: next,
        })
      ).token,
    );
    assert.ok((await send("state", {}, token)).error);
    assert.ok((await send("login")).error);
    const login = await send("login", { password: next });
    assert.ok(login.token);
    await send("logout", {}, login.token);
    assert.ok((await send("state", {}, login.token)).error);
  } finally {
    if (proc.exitCode === null) {
      proc.kill();
      await once(proc, "exit");
    }
  }
});
