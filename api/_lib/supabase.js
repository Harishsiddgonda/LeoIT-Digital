const { createClient } = require("@supabase/supabase-js");

const ACCESS_COOKIE = "leo_access";
const REFRESH_COOKIE = "leo_refresh";
const LEGACY_ACCESS_COOKIE = "nexa_access";
const LEGACY_REFRESH_COOKIE = "nexa_refresh";

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} environment variable.`);
  if (name === "SUPABASE_URL") {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error("SUPABASE_URL must be a valid URL.");
    }
    if (parsed.hostname === "supabase.com" && parsed.pathname.startsWith("/dashboard")) {
      throw new Error("SUPABASE_URL points to the Supabase Dashboard instead of the project API URL (https://<ref>.supabase.co).");
    }
  }
  return value;
}

function createAuthClient() {
  return createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_ANON_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
}

function createAdminClient() {
  return createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SECRET_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
}

function parseCookies(req) {
  const header = (req && req.headers && req.headers.cookie) || "";
  const cookies = {};

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;

    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = "";
    }
  }

  return cookies;
}

function isSecureRequest(req) {
  if (!req || !req.headers) return true;
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  if (protoHeader === "https") return true;
  if (protoHeader === "http") return false;
  const host = String(req.headers.host || "").toLowerCase();
  if (host.startsWith("localhost:") || host === "localhost" || host.startsWith("127.0.0.1:") || host === "127.0.0.1") {
    return Boolean(req.socket && req.socket.encrypted);
  }
  return true;
}

function cookie(name, value, maxAge, secure = true) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
  ];
  if (secure) parts.push("Secure");
  parts.push("SameSite=Lax");
  return parts.join("; ");
}

function setSessionCookies(res, session, req) {
  const secure = isSecureRequest(req);
  const accessAge = Math.max(60, Number(session.expires_in) || 3600);
  res.setHeader("Set-Cookie", [
    cookie(ACCESS_COOKIE, session.access_token, accessAge, secure),
    cookie(REFRESH_COOKIE, session.refresh_token, 60 * 60 * 24 * 30, secure),
    cookie(LEGACY_ACCESS_COOKIE, "", 0, secure),
    cookie(LEGACY_REFRESH_COOKIE, "", 0, secure),
  ]);
}

function clearSessionCookies(res, req) {
  const secure = isSecureRequest(req);
  res.setHeader("Set-Cookie", [
    cookie(ACCESS_COOKIE, "", 0, secure),
    cookie(REFRESH_COOKIE, "", 0, secure),
    cookie(LEGACY_ACCESS_COOKIE, "", 0, secure),
    cookie(LEGACY_REFRESH_COOKIE, "", 0, secure),
  ]);
}

async function getAuthContext(req, res) {
  const cookies = parseCookies(req);
  const accessToken = cookies[ACCESS_COOKIE] || cookies[LEGACY_ACCESS_COOKIE];
  const refreshToken = cookies[REFRESH_COOKIE] || cookies[LEGACY_REFRESH_COOKIE];
  const auth = createAuthClient();
  let user = null;

  if (accessToken) {
    const { data, error } = await auth.auth.getUser(accessToken);
    if (error && error.status !== 400 && error.status !== 401 && error.status !== 403) throw error;
    user = data.user;
  }

  if (!user && refreshToken) {
    const { data, error } = await auth.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error && error.status !== 400 && error.status !== 401) throw error;

    if (data.session) {
      setSessionCookies(res, data.session, req);
      user = data.session.user;
    }
  }

  if (!user) {
    if (accessToken || refreshToken) clearSessionCookies(res, req);
    return null;
  }

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("id, full_name, phone, company, address_line1, address_line2, city, state, postal_code, country, primary_interest_slug, role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!profile) throw new Error("The authenticated account does not have a customer profile.");

  return { admin, auth, profile, user };
}

module.exports = {
  clearSessionCookies,
  createAdminClient,
  createAuthClient,
  getAuthContext,
  setSessionCookies,
};
