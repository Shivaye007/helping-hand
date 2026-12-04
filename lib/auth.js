import crypto from "crypto";

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Hash a plain text password using Node.js scrypt with a cryptographic salt.
 * @param {string} plainText - The raw password to hash.
 * @returns {string} Salted hash formatted as `salt:hash` (or empty string if no password).
 */
export function hashPassword(plainText) {
  if (!plainText || typeof plainText !== "string") return "";
  const trimmed = plainText.trim();
  if (!trimmed) return "";
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(trimmed, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

/**
 * Verify a plain text password against a stored salted hash using timing-safe comparison.
 * @param {string} plainText - The candidate plain text password.
 * @param {string} storedHash - The stored `salt:hash` string.
 * @returns {boolean} True if password matches or if neither is set; false otherwise.
 */
export function verifyPassword(plainText, storedHash) {
  // If no password was ever set for this account, allow access if none supplied
  if (!storedHash) return !plainText;
  if (!plainText || typeof plainText !== "string") return false;

  // Backward compatibility for legacy unsalted hashes if any
  if (!storedHash.includes(":")) {
    const candidateBuf = Buffer.from(plainText.trim());
    const storedBuf = Buffer.from(storedHash);
    if (candidateBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(candidateBuf, storedBuf);
  }

  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;

  const keyBuffer = Buffer.from(key, "hex");
  const derivedKey = crypto.scryptSync(plainText.trim(), salt, 64);
  if (keyBuffer.length !== derivedKey.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedKey);
}

/**
 * Strip sensitive credentials (such as password hashes) from a user profile object before sending to client.
 * @param {object} user - The raw user profile record.
 * @returns {object} Sanitized profile safe for public API response.
 */
export function sanitizeUserForClient(user) {
  if (!user) return null;
  const { password, ...safeUser } = user;
  return {
    ...safeUser,
    hasPassword: Boolean(password && String(password).trim().length > 0)
  };
}

/**
 * Create a short-lived HMAC-SHA256 signed session token for an authenticated user.
 * @param {string} username - Normalized username.
 * @returns {string} Signed token (`payloadB64.sigHex`).
 */
export function createSessionToken(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + TOKEN_TTL_MS })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

/**
 * Verify a signed session token and return the authenticated username if valid.
 * @param {string} token - Bearer token string.
 * @returns {string|null} Authenticated username or null if invalid/expired.
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.u || typeof data.exp !== "number" || Date.now() > data.exp) return null;
    return String(data.u);
  } catch {
    return null;
  }
}
