const crypto = require("crypto");

const COOKIE_NAME = "rka_csrf_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const secret = process.env.CSRF_SECRET || crypto.randomBytes(32).toString("hex");

function readCookie(req, name) {
  const cookies = (req.headers.cookie || "").split(";");
  const cookie = cookies.find((part) => part.trim().startsWith(`${name}=`));
  if (!cookie) return null;
  return cookie.trim().slice(name.length + 1);
}

function signSession(timestamp, sessionId) {
  return crypto
    .createHmac("sha256", secret)
    .update(`session:${timestamp}:${sessionId}`)
    .digest("base64url");
}

function getSessionId(req) {
  const value = readCookie(req, COOKIE_NAME);
  if (!value) return null;

  const [timestampValue, sessionId, signature] = value.split(".");
  const timestamp = Number(timestampValue);
  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp > Date.now() ||
    Date.now() - timestamp > SESSION_TTL_MS ||
    !sessionId ||
    !signature
  ) {
    return null;
  }

  const expected = Buffer.from(signSession(timestampValue, sessionId));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    return null;
  }

  return sessionId;
}

function createCsrfToken(req, res) {
  let sessionId = getSessionId(req);
  if (!sessionId) {
    const timestamp = Date.now().toString();
    sessionId = crypto.randomBytes(32).toString("base64url");
    const signature = signSession(timestamp, sessionId);
    res.cookie(COOKIE_NAME, `${timestamp}.${sessionId}.${signature}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_MS,
    });
  }

  return crypto
    .createHmac("sha256", secret)
    .update(`csrf:${sessionId}`)
    .digest("base64url");
}

function isValidCsrfToken(req, token) {
  const sessionId = getSessionId(req);
  if (!sessionId || typeof token !== "string") return false;

  const expected = Buffer.from(
    crypto.createHmac("sha256", secret).update(`csrf:${sessionId}`).digest("base64url")
  );
  const actual = Buffer.from(token);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function csrfProtection(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const token = req.get("X-CSRF-Token") || req.body?.csrf_token;
  if (!isValidCsrfToken(req, token)) {
    return res.status(403).json({ error: "Token CSRF ausente o inválido." });
  }

  next();
}

module.exports = { createCsrfToken, csrfProtection };
