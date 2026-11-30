import crypto from "crypto";

/**
 * Hash a plain text password using Node.js scrypt with a cryptographic salt.
 * @param {string} plainText - The raw password to hash.
 * @returns {string} Salted hash formatted as `salt:hash` (or empty string if no password).
 */
export function hashPassword(plainText) {
  if (!plainText || typeof plainText !== "string") return "";
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(plainText.trim(), salt, 64).toString("hex");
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
