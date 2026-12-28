const { isValidSlug, readJsonBody, sendJson } = require("./_lib/http");
const { getAuthContext } = require("./_lib/supabase");

const PHONE_PATTERN = /^\+?[\d\s().-]+$/;
const TEXT_LIMITS = {
  full_name: 100,
  phone: 30,
  company: 150,
  address_line1: 200,
  address_line2: 200,
  city: 100,
  state: 100,
  postal_code: 20,
  country: 100,
};

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "PATCH") {
    res.setHeader("Allow", "GET, PATCH");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let context;
  try {
    context = await getAuthContext(req, res);
  } catch (error) {
    console.error("Profile lookup authorization failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }
  if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });

  if (req.method === "GET") {
    return sendJson(res, 200, {
      user: { id: context.user.id, email: context.user.email },
      profile: context.profile,
    });
  }

  const body = readJsonBody(req);
  if (!body) return sendJson(res, 400, { error: "Please submit valid profile details." });

  const fields = {};
  const updates = {};

  for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const value = body[field];
    if (field === "address_line2" && (value === null || value === "")) {
      updates[field] = null;
      continue;
    }
    if (typeof value !== "string" || !value.trim()) {
      fields[field] = "This field is required.";
      continue;
    }
    const trimmed = value.trim();
    if (trimmed.length > maxLength) {
      fields[field] = `Must be ${maxLength} characters or fewer.`;
      continue;
    }
    updates[field] = trimmed;
  }

  if (updates.phone) {
    const digits = updates.phone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15 || !PHONE_PATTERN.test(updates.phone)) {
      fields.phone = "Enter a valid phone number.";
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, "primary_interest_slug")) {
    if (!isValidSlug(body.primary_interest_slug)) {
      fields.primary_interest_slug = "Choose a valid product or service.";
    } else {
      updates.primary_interest_slug = body.primary_interest_slug;
    }
  }

  if (Object.keys(fields).length) {
    return sendJson(res, 400, { error: "Please correct the highlighted fields.", fields });
  }
  if (!Object.keys(updates).length) {
    return sendJson(res, 400, { error: "Provide at least one profile field to update." });
  }

  try {
    if (updates.primary_interest_slug) {
      const { data: item, error: itemError } = await context.admin
        .from("catalog_items")
        .select("slug")
        .eq("slug", updates.primary_interest_slug)
        .eq("is_active", true)
        .maybeSingle();

      if (itemError) {
        console.error("Profile interest lookup failed:", itemError.code || "unknown");
        return sendJson(res, 503, { error: "Your profile could not be saved right now." });
      }
      if (!item) {
        return sendJson(res, 400, {
          error: "Choose an active product or service.",
          fields: { primary_interest_slug: "Choose an active catalog item." },
        });
      }
    }

    const { data, error } = await context.admin
      .from("profiles")
      .update(updates)
      .eq("id", context.user.id)
      .select("id, full_name, phone, company, address_line1, address_line2, city, state, postal_code, country, primary_interest_slug, role")
      .single();

    if (error) {
      console.error("Profile update failed:", error.code || "unknown");
      return sendJson(res, 503, { error: "Your profile could not be saved right now." });
    }

    return sendJson(res, 200, { profile: data, message: "Profile settings saved." });
  } catch (error) {
    console.error("Profile update failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your profile could not be saved right now." });
  }
};
