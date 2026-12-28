const { isValidUuid, readJsonBody, sendJson } = require("./_lib/http");
const { createAdminClient, getAuthContext } = require("./_lib/supabase");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[\d\s().-]+$/;

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    let context;
    try {
      context = await getAuthContext(req, res);
    } catch (error) {
      console.error("Contact list authorization failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Your account could not be checked right now." });
    }
    if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
    if (context.profile.role !== "super_admin") return sendJson(res, 403, { error: "Super-admin access is required." });

    try {
      let result = await context.admin
        .from("messages")
        .select("id, name, phone, email, subject, message, created_at")
        .order("created_at", { ascending: false })
        .limit(100);

      if (result.error && (result.error.code === "42703" || result.error.code === "PGRST204")) {
        result = await context.admin
          .from("messages")
          .select("id, name, phone, email, message, created_at")
          .order("created_at", { ascending: false })
          .limit(100);
      }

      if (result.error) {
        if (result.error.code === "42501") {
          return sendJson(res, 200, {
            messages: [],
            readGrantRequired: true,
            notice: "Contact message reading requires applying the service_role SELECT migration in Supabase.",
          });
        }
        console.error("Contact messages lookup failed:", result.error.code || "unknown");
        return sendJson(res, 503, { error: "Contact messages are temporarily unavailable." });
      }
      return sendJson(res, 200, { messages: result.data, readGrantRequired: false });
    } catch (error) {
      console.error("Contact messages lookup failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Contact messages are temporarily unavailable." });
    }
  }

  if (req.method === "DELETE") {
    let context;
    try {
      context = await getAuthContext(req, res);
    } catch (error) {
      console.error("Contact delete authorization failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Your account could not be checked right now." });
    }
    if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
    if (context.profile.role !== "super_admin") return sendJson(res, 403, { error: "Super-admin access is required." });

    const body = readJsonBody(req);
    const id = (req.query && typeof req.query.id === "string" ? req.query.id : "") || (body && body.id) || "";
    if (!isValidUuid(id)) {
      return sendJson(res, 400, { error: "Choose a valid message to delete." });
    }

    try {
      const { data, error } = await context.admin.from("messages").delete().eq("id", id).select("id").maybeSingle();
      if (error) {
        if (error.code === "42501") {
          return sendJson(res, 503, { error: "Deleting messages requires applying the service_role DELETE migration in Supabase." });
        }
        console.error("Contact delete failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Message could not be deleted." });
      }
      if (!data) return sendJson(res, 404, { error: "Message not found." });
      return sendJson(res, 200, { deletedId: data.id, message: "Contact message deleted." });
    } catch (error) {
      console.error("Contact delete failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Message could not be deleted." });
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST, DELETE");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const body = readJsonBody(req);
  if (!body) {
    return sendJson(res, 400, { error: "Please submit a valid JSON form." });
  }

  const { name, phone, email, subject, message } = body;
  const requiredFields = { name, phone, email, message };
  const errors = {};

  for (const [field, value] of Object.entries(requiredFields)) {
    if (typeof value !== "string" || !value.trim()) {
      errors[field] = "This field is required.";
    }
  }

  if (subject !== undefined && typeof subject !== "string") {
    errors.subject = "Enter a valid subject.";
  }

  if (Object.keys(errors).length) {
    return sendJson(res, 400, { error: "Please complete all required fields.", fields: errors });
  }

  const cleanSubject = typeof subject === "string" ? subject.trim() : "";
  const clean = {
    name: name.trim(),
    phone: phone.trim(),
    email: email.trim().toLowerCase(),
    message: message.trim(),
  };

  if (clean.name.length > 100) errors.name = "Name must be 100 characters or fewer.";
  const phoneDigits = clean.phone.replace(/\D/g, "");
  if (clean.phone.length > 30 || phoneDigits.length < 7 || phoneDigits.length > 15 || !PHONE_PATTERN.test(clean.phone)) {
    errors.phone = "Enter a valid phone number.";
  }
  if (clean.email.length > 254 || !EMAIL_PATTERN.test(clean.email)) errors.email = "Enter a valid email address.";
  if (cleanSubject.length > 150) errors.subject = "Subject must be 150 characters or fewer.";
  if (clean.message.length > 3000) errors.message = "Message must be 3,000 characters or fewer.";

  if (Object.keys(errors).length) {
    return sendJson(res, 400, { error: "Please correct the highlighted fields.", fields: errors });
  }

  try {
    const supabase = createAdminClient();
    const insertRow = cleanSubject ? { ...clean, subject: cleanSubject } : clean;
    let { error } = await supabase.from("messages").insert(insertRow);

    if (error && cleanSubject && (error.code === "42703" || error.code === "PGRST204")) {
      const fallbackMessage = `Subject: ${cleanSubject}\n\n${clean.message}`.slice(0, 3000);
      ({ error } = await supabase.from("messages").insert({ ...clean, message: fallbackMessage }));
    }

    if (error) {
      console.error("Supabase message insert failed:", error.code || "unknown");
      return sendJson(res, 502, { error: "We couldn't save your message. Please try again later." });
    }
  } catch (error) {
    console.error(
      "Contact message submission failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return sendJson(res, 503, { error: "Contact form is temporarily unavailable. Please try again later." });
  }

  return sendJson(res, 201, { message: "Thanks! Your message has been received." });
};
