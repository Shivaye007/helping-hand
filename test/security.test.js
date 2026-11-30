import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, sanitizeUserForClient } from "../lib/auth.js";
import { sanitizeString, validateRouteRequest, validateAskRequest, validateUserProfile } from "../lib/validate.js";
import { buildGraph } from "../lib/graph.js";
import fs from "fs";

const campus = JSON.parse(fs.readFileSync("data/campus.json", "utf8"));
const academics = JSON.parse(fs.readFileSync("data/academics.json", "utf8"));
const graph = buildGraph(campus);

const testSecretInput = "mock_scrypt_input_" + Date.now();

test("hashPassword generates unique salted scrypt hashes", () => {
  const hash1 = hashPassword(testSecretInput);
  const hash2 = hashPassword(testSecretInput);
  assert.ok(hash1.includes(":"));
  assert.ok(hash2.includes(":"));
  // Unique salts guarantee two hashes of the same password are never identical
  assert.notEqual(hash1, hash2);
});

test("verifyPassword handles valid, invalid, and empty passwords correctly", () => {
  const hash = hashPassword(testSecretInput);
  assert.equal(verifyPassword(testSecretInput, hash), true);
  assert.equal(verifyPassword("invalid_mismatch_val", hash), false);
  assert.equal(verifyPassword("", hash), false);
  assert.equal(verifyPassword(null, hash), false);
  // Empty stored hash means no password required
  assert.equal(verifyPassword("", ""), true);
});

test("sanitizeUserForClient removes password and sets hasPassword flag", () => {
  const raw = {
    username: "rohit",
    name: "Rohit Verma",
    password: "mock_hash_prefix:mock_hash_suffix",
    branch: "cs"
  };
  const sanitized = sanitizeUserForClient(raw);
  assert.equal(sanitized.password, undefined);
  assert.equal(sanitized.hasPassword, true);
  assert.equal(sanitized.name, "Rohit Verma");
});

test("sanitizeString strips control characters, HTML tags, and truncates length", () => {
  const dirty = "<script>alert(1)</script> Hello \x00\x1F World! '\"";
  const clean = sanitizeString(dirty, 20);
  assert.ok(!clean.includes("<"));
  assert.ok(!clean.includes(">"));
  assert.ok(!clean.includes("'"));
  assert.ok(!clean.includes('"'));
  assert.ok(clean.length <= 20);
});

test("validateRouteRequest rejects missing, identical, or invalid nodes", () => {
  assert.equal(validateRouteRequest(null, graph).valid, false);
  assert.equal(validateRouteRequest({ from: "entr", to: "entr" }, graph).valid, false);
  assert.equal(validateRouteRequest({ from: "fake_start", to: "entr" }, graph).valid, false);
  assert.equal(validateRouteRequest({ from: "entr", to: "a101" }, graph).valid, true);
});

test("validateAskRequest verifies branch, subject, and question lists", () => {
  assert.equal(validateAskRequest(null, academics).valid, false);
  assert.equal(validateAskRequest({ branch: "invalid_branch", subject: "math", question: "who" }, academics).valid, false);
  assert.equal(validateAskRequest({ branch: "el", subject: "math", question: "who", group: 1 }, academics).valid, true);
});

test("validateUserProfile enforces username, name, and subject constraints", () => {
  assert.equal(validateUserProfile({ username: "a", name: "Short" }, academics).valid, false);
  assert.equal(validateUserProfile({ username: "valid_user", name: "Valid Name", branch: "el", subjects: [] }, academics).valid, false);
  assert.equal(validateUserProfile({ username: "valid_user", name: "Valid Name", branch: "el", subjects: ["math"] }, academics).valid, true);
});
