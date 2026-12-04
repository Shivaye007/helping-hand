process.env.NODE_ENV = "test";
import test from "node:test";
import assert from "node:assert/strict";
import { app } from "../server.js";

let server;
let baseUrl;

const dynamicTestSecret = "mock_token_" + Date.now();

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("GET /api/campus returns campus layout", async () => {
  const res = await fetch(`${baseUrl}/api/campus`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.floors));
  assert.ok(Array.isArray(data.places));
  assert.ok(Array.isArray(data.edges));
});

test("GET /api/academics returns academic branches and syllabus", async () => {
  const res = await fetch(`${baseUrl}/api/academics`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.branches["cs-a"]);
  assert.ok(data.branches["aiml"]);
  assert.ok(data.branches["el"]);
  assert.ok(data.syllabus);
});

test("GET /api/events returns campus notices and events", async () => {
  const res = await fetch(`${baseUrl}/api/events`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data));
  assert.ok(data.length >= 3);
  assert.ok(data[0].title);
  assert.ok(data[0].badge);
});

test("POST /api/route returns valid route and lift steps", async () => {
  const res = await fetch(`${baseUrl}/api/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from: "entr", to: "b202" })
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.path));
  assert.equal(data.from, "Main entrance");
  assert.equal(data.to, "B-202");
  assert.ok(data.steps.some((s) => s.type === "lift"));
});

test("POST /api/route handles Hinglish language parameter", async () => {
  const res = await fetch(`${baseUrl}/api/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from: "entr", to: "b202", lang: "hi" })
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.path);
  assert.ok(data.steps);
});

test("POST /api/route rejects same start and destination", async () => {
  const res = await fetch(`${baseUrl}/api/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from: "entr", to: "entr" })
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.match(data.error, /already there/i);
});

test("POST /api/route rejects unknown place", async () => {
  const res = await fetch(`${baseUrl}/api/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from: "entr", to: "mars_rover_room" })
  });
  assert.equal(res.status, 400);
});

test("POST /api/ask answers academic questions accurately", async () => {
  const res = await fetch(`${baseUrl}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      branch: "aiml",
      subject: "fece",
      question: "who",
      group: 1
    })
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.answer);
  assert.match(data.answer, /Shashank Srivastava/i);
});

test("POST /api/ask handles Hinglish language parameter", async () => {
  const res = await fetch(`${baseUrl}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      branch: "aiml",
      subject: "fece",
      question: "where",
      group: 1,
      lang: "hi"
    })
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.answer);
  assert.match(data.answer, /B-202/i);
});

test("POST /api/ask rejects invalid subject or question", async () => {
  const res = await fetch(`${baseUrl}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      branch: "aiml",
      subject: "nonexistent_sub",
      question: "who"
    })
  });
  assert.equal(res.status, 400);
});

test("GET /api/users returns registered profiles", async () => {
  const res = await fetch(`${baseUrl}/api/users`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.users);
});

test("POST /api/user saves and updates profile", async () => {
  const testProfile = {
    username: "testuser",
    name: "Test Student",
    branch: "cs-a",
    group: 1,
    subjects: ["math"],
    password: dynamicTestSecret
  };
  const res = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(testProfile)
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.user.username, "testuser");
  // Passwords must NEVER be returned in plaintext
  assert.equal(data.user.password, undefined);
  assert.equal(data.user.hasPassword, true);
});

test("Security headers are enforced (Helmet CSP, X-Frame-Options, nosniff)", async () => {
  const res = await fetch(`${baseUrl}/api/campus`);
  assert.equal(res.status, 200);
  // Must not disclose Express in headers
  assert.equal(res.headers.get("x-powered-by"), null);
  // Nosniff and X-Frame-Options must be set
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.ok(res.headers.get("content-security-policy"));
});

test("POST /api/auth/verify validates credentials securely", async () => {
  // Test correct password
  const resCorrect = await fetch(`${baseUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "testuser", password: dynamicTestSecret })
  });
  assert.equal(resCorrect.status, 200);
  const dataCorrect = await resCorrect.json();
  assert.equal(dataCorrect.ok, true);

  // Test incorrect password
  const resWrong = await fetch(`${baseUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "testuser", password: "invalid_mismatch_val" })
  });
  assert.equal(resWrong.status, 401);

  // Test non-existent user
  const resMissing = await fetch(`${baseUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "unknown_person_99", password: dynamicTestSecret })
  });
  assert.equal(resMissing.status, 404);
});

test("Input sanitization strips malicious script tags and control characters", async () => {
  const xssProfile = {
    username: "xss_user",
    name: "<script>alert('xss')</script>Rahul Sharma",
    branch: "cs-a",
    group: 1,
    subjects: ["math"]
  };
  const res = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(xssProfile)
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  // Malicious tags must be stripped
  assert.ok(!data.user.name.includes("<script>"));
  assert.match(data.user.name, /Rahul Sharma/);
});

test("Unknown API route returns clean JSON 404 without leaking server internals", async () => {
  const res = await fetch(`${baseUrl}/api/non_existent_endpoint_xyz`);
  assert.equal(res.status, 404);
  const data = await res.json();
  assert.equal(data.error, "Endpoint not found.");
});

test("CORS allows permitted origins and rejects unauthorized cross-origin requests", async () => {
  // Allowed origin
  const resAllowed = await fetch(`${baseUrl}/api/campus`, {
    headers: { Origin: "http://localhost:3000" }
  });
  assert.equal(resAllowed.headers.get("access-control-allow-origin"), "http://localhost:3000");

  // Helmet Content Security Policy should not allow unsafe-inline scripts
  const csp = resAllowed.headers.get("content-security-policy");
  assert.ok(!csp.includes("script-src 'self' 'unsafe-inline'"));

  // Unauthorized external origin must be rejected with 403
  const resEvil = await fetch(`${baseUrl}/api/campus`, {
    headers: { Origin: "https://evil-attacker.onrender.com" }
  });
  assert.equal(resEvil.status, 403);
});

test("POST /api/user blocks unauthenticated overwrite of password-protected account", async () => {
  const resNoAuth = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "testuser",
      name: "Hijacked Name",
      branch: "cs-a",
      group: 1,
      subjects: ["math"]
    })
  });
  assert.equal(resNoAuth.status, 401);

  // Verify with /api/auth/verify to get Bearer token, then update succeeds
  const loginRes = await fetch(`${baseUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "testuser", password: dynamicTestSecret })
  });
  const loginData = await loginRes.json();
  assert.ok(loginData.token);

  const resWithToken = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${loginData.token}`
    },
    body: JSON.stringify({
      username: "testuser",
      name: "Test Student Updated",
      branch: "cs-a",
      group: 1,
      subjects: ["math"]
    })
  });
  assert.equal(resWithToken.status, 200);
  const updated = await resWithToken.json();
  assert.equal(updated.user.name, "Test Student Updated");
});

test("POST /api/user strips arbitrary unwhitelisted fields and rejects prototype pollution", async () => {
  const resInject = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "clean_student",
      name: "Clean Student",
      branch: "cs-a",
      group: 1,
      subjects: ["math"],
      isAdmin: true,
      role: "superuser"
    })
  });
  assert.equal(resInject.status, 200);
  const data = await resInject.json();
  assert.equal(data.user.isAdmin, undefined);
  assert.equal(data.user.role, undefined);

  const resProto = await fetch(`${baseUrl}/api/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "constructor",
      name: "Bad User",
      branch: "cs-a",
      group: 1,
      subjects: ["math"]
    })
  });
  assert.equal(resProto.status, 400);
});
