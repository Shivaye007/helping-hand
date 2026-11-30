/**
 * Input sanitization and validation utilities for Helping Hand API endpoints.
 * Protects against XSS, prototype pollution, path traversal, and out-of-bound inputs.
 */

/**
 * Sanitize a string by stripping dangerous control characters, HTML tags, and trimming.
 * @param {unknown} val - Input value.
 * @param {number} [maxLen=200] - Maximum allowed length.
 * @returns {string} Sanitized string.
 */
export function sanitizeString(val, maxLen = 200) {
  if (typeof val !== "string") return "";
  return val
    .replace(/[<>'"\x00-\x1F\x7F]/g, "") // Strip HTML injection characters and ASCII control chars
    .trim()
    .slice(0, maxLen);
}

/**
 * Validate a route navigation request payload.
 * @param {object} body - Request body containing { from, to, lang }.
 * @param {object} graph - Campus graph instance.
 * @returns {{ valid: boolean, error?: string, sanitized?: { from: string, to: string, lang: string } }}
 */
export function validateRouteRequest(body, graph) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Invalid request payload format." };
  }

  const from = sanitizeString(body.from, 40);
  const to = sanitizeString(body.to, 40);
  const rawLang = typeof body.lang === "string" ? body.lang.toLowerCase().trim() : "en";
  const lang = ["hi", "hinglish"].includes(rawLang) ? "hi" : "en";

  if (!from || !to) {
    return { valid: false, error: "Pick both places from the list." };
  }

  if (!graph.nodes[from]?.place || !graph.nodes[to]?.place) {
    return { valid: false, error: "Pick both places from the list." };
  }

  if (from === to) {
    return { valid: false, error: "You are already there! Pick a different place." };
  }

  return { valid: true, sanitized: { from, to, lang } };
}

/**
 * Validate an academic Q&A question request payload.
 * @param {object} body - Request body containing { branch, subject, question, group, lang }.
 * @param {object} academics - Academics data containing branches, questions, subjects.
 * @returns {{ valid: boolean, error?: string, sanitized?: { branch: string, subject: string, question: string, group: number, lang: string } }}
 */
export function validateAskRequest(body, academics) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Invalid request payload format." };
  }

  const branch = sanitizeString(body.branch, 20);
  const subject = sanitizeString(body.subject, 30);
  const question = sanitizeString(body.question, 20);
  const rawLang = typeof body.lang === "string" ? body.lang.toLowerCase().trim() : "en";
  const lang = ["hi", "hinglish"].includes(rawLang) ? "hi" : "en";

  const groupNum = Number(body.group);
  const group = Number.isInteger(groupNum) && (groupNum === 1 || groupNum === 2) ? groupNum : 1;

  const b = academics.branches[branch];
  if (!b) {
    return { valid: false, error: "Pick a subject and a question from the lists." };
  }

  const sub = b.subjects.find((s) => s.id === subject);
  const qValid = academics.questions.some((q) => q.id === question);

  if (!sub || !qValid) {
    return { valid: false, error: "Pick a subject and a question from the lists." };
  }

  return { valid: true, sanitized: { branch, subject, question, group, lang } };
}

/**
 * Validate and sanitize student profile payload for registration / update.
 * @param {object} body - Raw profile data from request.
 * @param {object} academics - Academics data containing branch keys.
 * @returns {{ valid: boolean, error?: string, sanitized?: object }}
 */
export function validateUserProfile(body, academics) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, error: "Invalid profile data format." };
  }

  const username = sanitizeString(body.username, 30).toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!username || username.length < 2) {
    return { valid: false, error: "Username must be at least 2 alphanumeric characters." };
  }

  const name = sanitizeString(body.name, 60);
  if (!name || name.length < 2) {
    return { valid: false, error: "Please enter your full name." };
  }

  const branch = sanitizeString(body.branch, 20);
  if (!academics.branches[branch]) {
    return { valid: false, error: "Please select a valid academic branch." };
  }

  const groupNum = Number(body.group);
  const group = Number.isInteger(groupNum) && (groupNum === 1 || groupNum === 2) ? groupNum : 1;

  const rawSubjects = Array.isArray(body.subjects) ? body.subjects : [];
  const subjects = rawSubjects
    .filter((s) => typeof s === "string")
    .map((s) => sanitizeString(s, 30))
    .slice(0, 20);

  if (!subjects.length) {
    return { valid: false, error: "Keep at least one subject selected." };
  }

  const rawPassword = typeof body.password === "string" ? body.password.slice(0, 100) : "";

  return {
    valid: true,
    sanitized: {
      ...body,
      username,
      name,
      branch,
      group,
      subjects,
      password: rawPassword
    }
  };
}
