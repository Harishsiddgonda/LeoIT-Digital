const { sendJson } = require("../_lib/http");
const { getAuthContext } = require("../_lib/supabase");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  try {
    const context = await getAuthContext(req, res);
    if (!context) {
      if (req.query && req.query.optional === "1") {
        return sendJson(res, 200, { authenticated: false, user: null, profile: null });
      }
      return sendJson(res, 401, { error: "Please sign in to continue." });
    }

    return sendJson(res, 200, {
      authenticated: true,
      user: { id: context.user.id, email: context.user.email },
      profile: context.profile,
    });
  } catch (error) {
    console.error("Session lookup failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }
};
