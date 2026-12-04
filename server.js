import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import { buildGraph, findPath, describe, fmtTime, label } from "./lib/graph.js";
import { hashPassword, verifyPassword, sanitizeUserForClient, createSessionToken, verifySessionToken } from "./lib/auth.js";
import { validateRouteRequest, validateAskRequest, validateUserProfile, isSafeKey, sanitizeString } from "./lib/validate.js";

const app = express();

// Disable technology disclosure header
app.disable("x-powered-by");

// Standard HTTP Security Headers via Helmet
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        connectSrc: ["'self'", "https://*.supabase.co"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// Restrictive Cross-Origin Resource Sharing (CORS) with exact origin whitelist
const allowedOrigins = new Set([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  ...(process.env.RENDER_EXTERNAL_URL ? [process.env.RENDER_EXTERNAL_URL] : []),
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean) : [])
]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error("CORS origin violation");
      corsErr.status = 403;
      return callback(corsErr, false);
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

// Trust proxy for secure headers behind reverse proxy / hosting platforms
app.set("trust proxy", 1);

// DoS Protection: Restrict request body size
app.use(express.json({ limit: "50kb" }));
app.use(express.static("public"));

// Rate Limiters for API Protection
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 400, // 400 requests per 15 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this device, please try again later." }
});

const aiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "AI rate limit reached. Please wait a few seconds and try again." }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 auth attempts per 15 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many authentication attempts. Please try again later." }
});

app.use("/api/", apiLimiter);

// Whitelisted File Access (Guards against path injection S2083)
const ALLOWED_DATA_FILES = {
  "campus.json": path.resolve("data/campus.json"),
  "academics.json": path.resolve("data/academics.json"),
  "users.json": path.resolve("data/users.json")
};

function read(fileName) {
  const resolvedPath = ALLOWED_DATA_FILES[fileName];
  if (!resolvedPath) {
    throw new Error(`Unauthorized file access attempted: ${fileName}`);
  }
  return JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
}

const campus = read("campus.json");
const academics = read("academics.json");
const graph = buildGraph(campus);
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";
const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

// Persistent User Store with Supabase Cloud Sync Support
const USERS_FILE = path.resolve("data/users.json");
let memoryUsers = null;

/**
 * Loads registered user profiles from disk or isolated in-memory storage during tests.
 * @returns {Record<string, object>} Dictionary of user profiles keyed by username.
 */
function loadServerUsers() {
  if (process.env.NODE_ENV === "test") {
    if (!memoryUsers) {
      try {
        memoryUsers = fs.existsSync(USERS_FILE) ? JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) : {};
      } catch {
        memoryUsers = {};
      }
    }
    return memoryUsers;
  }
  try {
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, "utf8")) || {};
    }
  } catch (err) {
    console.error("Error reading users.json:", err.message);
  }
  return {};
}

/**
 * Persists updated user profiles to disk (or in-memory in test mode).
 * @param {Record<string, object>} users - Dictionary of user profiles.
 */
function saveServerUsers(users) {
  if (process.env.NODE_ENV === "test") {
    memoryUsers = users;
    return;
  }
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), "utf8");
  } catch (err) {
    console.error("Error writing users.json:", err.message);
  }
}

// Optional Supabase Cloud Database Integration
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;

/**
 * Asynchronously synchronizes a user profile to Supabase database if configured.
 * @param {object} profile - The user profile record to sync.
 */
async function syncUserToSupabase(profile) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Prefer: "resolution=merge-duplicates"
      },
      body: JSON.stringify({
        username: profile.username,
        name: profile.name,
        branch: profile.branch,
        group: profile.group,
        data: sanitizeUserForClient(profile),
        updated_at: new Date().toISOString()
      })
    });
    if (!res.ok) {
      console.warn("Supabase sync warning:", await res.text());
    }
  } catch (e) {
    console.warn("Supabase network error:", e.message);
  }
}

// Campus events / noticeboard data
const events = [
  {
    id: "hack2026",
    title: "AITD CodeSprint 2026 - Hackathon",
    date: "Saturday, 10:00 AM",
    venue: "Seminar Hall & Computer Lab",
    where: "sem",
    badge: "Hackathon",
    desc: "24-hour inter-branch coding challenge. Cash prizes and internship referrals for winning teams!"
  },
  {
    id: "iot-workshop",
    title: "Hands-on IoT & Microcontrollers Workshop",
    date: "Wednesday, 3:00 PM",
    venue: "Workshop 1 (D-104)",
    badge: "Workshop",
    desc: "Learn breadboarding, ESP32 sensors, and MQTT protocols with the Electronics department faculty."
  },
  {
    id: "caed-sub",
    title: "CAED Lab Sheet 1 to 4 Submission",
    date: "Friday, 5:00 PM",
    venue: "Graphics Lab (D-102-103)",
    badge: "Lab Deadline",
    desc: "Final deadline for orthographic projections and isometric drawing sheets submission."
  },
  {
    id: "library-drive",
    title: "AKTU Book Bank & Digital Library Access Drive",
    date: "Daily, 10:00 AM - 4:00 PM",
    venue: "Central Library, 2nd Floor",
    where: "lib",
    badge: "Academic",
    desc: "Collect your semester book bundle and activate your National Digital Library of India (NDLI) credentials."
  }
];

/**
 * Rewords verified campus facts via Google Gemini API.
 * Returns null in test mode, on missing API key, or on request timeout.
 * @param {string} prompt - Prompt containing factual context.
 * @returns {Promise<string|null>} Reworded friendly text or null.
 */
export async function reword(prompt) {
  if (!ai || process.env.NODE_ENV === "test") return null;
  try {
    const res = await Promise.race([
      ai.models.generateContent({ model: MODEL, contents: prompt }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Gemini request timeout")), 4000))
    ]);
    return res.text.replace(/[*_#`]/g, "").trim();
  } catch (err) {
    console.error("Gemini error:", err.message);
    return null;
  }
}

// ─── API Routes ────────────────────────────────────────────────────────

app.get("/api/campus", (req, res) => res.json(campus));
app.get("/api/academics", (req, res) => res.json(academics));
app.get("/api/events", (req, res) => res.json(events));

// User Profiles: Credentials stripped for privacy
app.get("/api/users", (req, res) => {
  const rawUsers = loadServerUsers();
  const safeUsers = {};
  for (const [k, u] of Object.entries(rawUsers)) {
    safeUsers[k] = sanitizeUserForClient(u);
  }
  res.json({ users: safeUsers, supabaseEnabled: Boolean(SUPABASE_URL && SUPABASE_KEY) });
});

// Secure Password Verification Endpoint
app.post("/api/auth/verify", authLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const key = sanitizeString(username, 30).toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!isSafeKey(key)) return res.status(400).json({ error: "Username is required." });

  const rawUsers = loadServerUsers();
  if (!Object.hasOwn(rawUsers, key)) {
    return res.status(404).json({ error: "User not found." });
  }
  const user = rawUsers[key];

  const ok = verifyPassword(typeof password === "string" ? password : "", user.password || "");
  if (!ok) return res.status(401).json({ error: "Incorrect passcode. Please try again." });

  res.json({ ok: true, user: sanitizeUserForClient(user), token: createSessionToken(key) });
});

// Profile Registration & Updates: Passwords cryptographically hashed
app.post("/api/user", authLimiter, async (req, res) => {
  const validation = validateUserProfile(req.body, academics);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { currentPassword, password: newPassword, ...safeFields } = validation.sanitized;
  const key = safeFields.username;
  const users = loadServerUsers();
  const existingUser = Object.hasOwn(users, key) ? users[key] : null;

  // Guard existing password-protected accounts against unauthenticated overwrites
  if (existingUser && existingUser.password) {
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const tokenUser = verifySessionToken(bearer);
    const hasValidToken = tokenUser === key;
    const hasValidPassword =
      verifyPassword(currentPassword || "", existingUser.password) ||
      verifyPassword(newPassword || "", existingUser.password);

    if (!hasValidToken && !hasValidPassword) {
      return res.status(401).json({ error: "Authentication required to update this profile." });
    }
  }

  const hashedPassword = newPassword
    ? hashPassword(newPassword)
    : existingUser?.password || "";

  users[key] = {
    ...safeFields,
    password: hashedPassword,
    username: key,
    updatedAt: new Date().toISOString()
  };

  saveServerUsers(users);
  syncUserToSupabase(users[key]).catch(() => {});

  res.json({ ok: true, user: sanitizeUserForClient(users[key]), token: createSessionToken(key) });
});

// Turn-by-Turn Route Navigation
app.post("/api/route", aiLimiter, async (req, res) => {
  const validation = validateRouteRequest(req.body, graph);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { from, to, lang } = validation.sanitized;
  const p = findPath(graph, from, to);
  if (!p) {
    return res.status(404).json({ error: "No walking route found between these places." });
  }

  const steps = describe(graph, p.path);
  const isHinglish = lang === "hi";
  const prompt = isHinglish
    ? `You are "Helping Hand", a friendly, upbeat campus guide mascot for first-year college students at AITD Kanpur. ` +
      `Rewrite these walking steps in warm, natural college Hinglish (Hindi written in Roman script, e.g. "Main lobby se lift lo aur seedhe 2nd floor par utar jao..."). Keep it short and easy to follow. Do NOT add, remove or rename any place.\n\n` +
      steps.map((s) => s.text).join("\n")
    : `You are "Helping Hand", a friendly campus guide for first-year students at AITD Kanpur. ` +
      `Rewrite these steps as short, warm, numbered directions in plain text. Do NOT add, remove or rename any place.\n\n` +
      steps.map((s) => s.text).join("\n");

  const friendly = await reword(prompt);
  res.json({
    path: p.path,
    time: fmtTime(p.secs),
    from: label(graph.nodes[from]),
    to: label(graph.nodes[to]),
    steps,
    friendly
  });
});

/**
 * Extracts factual answers from academic branch schedules and syllabi.
 * @param {object} b - Branch specification.
 * @param {object} sub - Subject definition.
 * @param {string} q - Question type ('who'|'when'|'where'|'credits').
 * @param {number} group - Student lab group (1 or 2).
 * @returns {string} Factual statement.
 */
export function facts(b, sub, q, group) {
  const times = Object.fromEntries(b.periods.map((p) => [p[0], p]));
  const slots = [];
  for (const [day, list] of Object.entries(b.days)) {
    for (const [p, span, id, g] of list) {
      if (id === sub.id && (!g || g === group)) {
        slots.push(`${day} ${times[p][1]} to ${times[p + span - 1][2]}${g ? ` (Group ${g})` : ""}`);
      }
    }
  }
  const named = `${sub.name}${sub.code ? ` (${sub.code})` : ""}`;
  if (q === "who") return `${named} is taught by ${sub.teacher || "a faculty member who is not listed in the timetable"}.`;
  if (q === "when") return slots.length ? `${named} runs on: ${slots.join("; ")}.` : `${named} is not in the timetable for this group.`;
  if (q === "where") return `${named} is held at ${sub.venue || "a venue not listed in the timetable"}.`;
  const cr = /^\d/.test(sub.credits) ? `${sub.credits} credits` : "no credits (non-credit)";
  return sub.credits
    ? `${named}: ${cr}, ${sub.ltp} (lecture-tutorial-practical hours per week), assessed as ${sub.marks}.`
    : `${named} has no credits or marks listed in the scheme.`;
}

// Academic Doubts Q&A
app.post("/api/ask", aiLimiter, async (req, res) => {
  const validation = validateAskRequest(req.body, academics);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const { branch, subject, question, group, lang } = validation.sanitized;
  const b = academics.branches[branch];
  const sub = b.subjects.find((s) => s.id === subject);
  const plain = facts(b, sub, question, group);

  const isHinglish = lang === "hi";
  const prompt = isHinglish
    ? `You are "Helping Hand", a friendly, caring academic helper for first-year ${b.name} students at AITD Kanpur. ` +
      `Explain the following fact in natural, encouraging college Hinglish (Hindi written in Roman script) in one or two short sentences. Do not invent any new facts.\n\n${plain}`
    : `You are "Helping Hand", a friendly academic helper for first-year ${b.name} students at AITD Kanpur. ` +
      `Say the following in one or two short, warm sentences. Do not add any new facts.\n\n${plain}`;

  const nice = await reword(prompt);
  res.json({ answer: nice || plain });
});

// Centralized 404 Route Handler
app.use((req, res) => {
  res.status(404).json({ error: "Endpoint not found." });
});

// Safe Error-Handling Middleware (Never leaks stack traces)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  const status = err.status || 500;
  if (status >= 500) {
    console.error("Internal Server Error:", err.message);
  }
  res.status(status).json({
    error: status === 403 ? "Forbidden: Origin not allowed." : "An unexpected server error occurred. Please try again."
  });
});

export { app, graph, campus, academics, events };

const PORT = process.env.PORT || 3000;
const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun && process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => console.log(`Helping Hand running at http://localhost:${PORT}`));
}
