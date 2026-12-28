const { readJsonBody, sendJson } = require("../_lib/http");
const { createAuthClient, setSessionCookies } = require("../_lib/supabase");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const body = readJsonBody(req);
  const email = body && typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body && typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return sendJson(res, 400, { error: "Enter your email and password." });
  }

  try {
    const auth = createAuthClient();
    const { data, error } = await auth.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session) {
      return sendJson(res, 401, { error: "Email or password is incorrect." });
    }

    setSessionCookies(res, data.session, req);
    return sendJson(res, 200, { message: "Signed in." });
  } catch (error) {
    console.error("Customer sign-in failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Sign-in is temporarily unavailable. Please try again later." });
  }
};
