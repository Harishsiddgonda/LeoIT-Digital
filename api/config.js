const { sendJson } = require("./_lib/http");

function envString(name, fallback) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  return sendJson(res, 200, {
    brandName: envString("BUSINESS_NAME", "LeoIT Digital"),
    phone: envString("BUSINESS_PHONE", "+91 96328 73237"),
    whatsapp: envString("BUSINESS_WHATSAPP", "919632873237"),
    email: envString("BUSINESS_EMAIL", "contact@example.com"),
    hours: envString("BUSINESS_HOURS", "Monday–Friday, 9am–5pm"),
    social: {
      linkedin: envString("BUSINESS_LINKEDIN_URL", "https://www.linkedin.com/"),
      instagram: envString("BUSINESS_INSTAGRAM_URL", "https://www.instagram.com/"),
      facebook: envString("BUSINESS_FACEBOOK_URL", "https://www.facebook.com/"),
    },
  });
};
