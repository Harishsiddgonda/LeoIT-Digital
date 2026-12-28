const { sendJson } = require("../_lib/http");
const { clearSessionCookies } = require("../_lib/supabase");

module.exports = function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  clearSessionCookies(res, req);
  return sendJson(res, 200, { message: "Signed out." });
};
