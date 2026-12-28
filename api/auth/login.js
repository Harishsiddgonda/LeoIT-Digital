const { readJsonBody, sendJson } = require("../_lib/http");
const { clearSessionCookies, createAdminClient, createAuthClient, setSessionCookies } = require("../_lib/supabase");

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

    if (error || !data.session || !data.user) {
      return sendJson(res, 401, { error: "Email or password is incorrect." });
    }

    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Profile lookup during sign-in failed:", profileError.code || "unknown");
      clearSessionCookies(res, req);
      return sendJson(res, 503, { error: "Sign-in is temporarily unavailable. Please try again later." });
    }
    if (!profile) {
      clearSessionCookies(res, req);
      return sendJson(res, 403, { error: "Your account profile could not be verified." });
    }

    setSessionCookies(res, data.session, req);
    return sendJson(res, 200, {
      message: "Signed in.",
      user: { id: data.user.id, email: data.user.email },
      profile: { id: profile.id, full_name: profile.full_name, role: profile.role },
      role: profile.role,
    });
  } catch (error) {
    console.error("Customer sign-in failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Sign-in is temporarily unavailable. Please try again later." });
  }
};
