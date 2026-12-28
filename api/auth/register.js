const { isValidSlug, readJsonBody, sendJson } = require("../_lib/http");
const { createAdminClient, createAuthClient, setSessionCookies } = require("../_lib/supabase");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

function validate(body) {
  const fields = {};
  const clean = {};

  for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
    const value = body[field];
    if (field === "address_line2" && (value === undefined || value === "")) {
      clean[field] = "";
      continue;
    }
    if (typeof value !== "string" || !value.trim()) {
      fields[field] = "This field is required.";
      continue;
    }
    clean[field] = value.trim();
    if (clean[field].length > maxLength) fields[field] = `Must be ${maxLength} characters or fewer.`;
  }

  if (typeof body.email !== "string" || !EMAIL_PATTERN.test(body.email.trim()) || body.email.trim().length > 254) {
    fields.email = "Enter a valid email address.";
  } else {
    clean.email = body.email.trim().toLowerCase();
  }

  const phoneDigits = (clean.phone || "").replace(/\D/g, "");
  if (clean.phone && (phoneDigits.length < 7 || phoneDigits.length > 15 || !PHONE_PATTERN.test(clean.phone))) {
    fields.phone = "Enter a valid phone number.";
  }

  if (!isValidSlug(body.primary_interest_slug)) {
    fields.primary_interest_slug = "Choose a product or service.";
  } else {
    clean.primary_interest_slug = body.primary_interest_slug;
  }

  if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 128) {
    fields.password = "Use a password between 12 and 128 characters.";
  }
  if (body.password !== body.password_confirmation) {
    fields.password_confirmation = "Passwords do not match.";
  }

  return { clean, fields };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  const body = readJsonBody(req);
  if (!body) return sendJson(res, 400, { error: "Please submit valid registration details." });

  const { clean, fields } = validate(body);
  if (Object.keys(fields).length) {
    return sendJson(res, 400, { error: "Please correct the registration details.", fields });
  }

  try {
    const admin = createAdminClient();
    const { data: interest, error: interestError } = await admin
      .from("catalog_items")
      .select("slug")
      .eq("slug", clean.primary_interest_slug)
      .eq("is_active", true)
      .maybeSingle();

    if (interestError) {
      console.error("Could not validate registration interest:", interestError.code || "unknown");
      return sendJson(res, 503, { error: "Registration is temporarily unavailable." });
    }
    if (!interest) {
      return sendJson(res, 400, { error: "Choose an active product or service.", fields: { primary_interest_slug: "Choose a listed option." } });
    }

    const auth = createAuthClient();
    const { data, error } = await auth.auth.signUp({
      email: clean.email,
      password: body.password,
      options: {
        data: {
          full_name: clean.full_name,
          phone: clean.phone,
          company: clean.company,
          address_line1: clean.address_line1,
          address_line2: clean.address_line2,
          city: clean.city,
          state: clean.state,
          postal_code: clean.postal_code,
          country: clean.country,
          primary_interest_slug: clean.primary_interest_slug,
        },
      },
    });

    if (error) {
      const msg = String(error.message || "").toLowerCase();
      if (error.status === 429 || error.code === "over_email_send_rate_limit") {
        return sendJson(res, 429, { error: "Too many confirmation emails have been sent. Please wait a few minutes and try again." });
      }
      if (error.code === "email_address_invalid") {
        return sendJson(res, 400, {
          error: "Enter a valid, deliverable email address.",
          fields: { email: "This email domain is not accepted." },
        });
      }
      if (error.code === "weak_password") {
        return sendJson(res, 400, {
          error: "Choose a stronger password between 12 and 128 characters.",
          fields: { password: "Use a stronger password." },
        });
      }
      if (
        error.code === "user_already_exists" ||
        msg.includes("already registered") ||
        msg.includes("already been registered") ||
        error.status === 422
      ) {
        return sendJson(res, 409, { error: "An account with this email already exists. Try signing in instead." });
      }
      return sendJson(res, 400, { error: "We couldn't create your account. Check your details or try signing in." });
    }

    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return sendJson(res, 409, { error: "An account with this email already exists. Try signing in instead." });
    }

    if (data.session) {
      setSessionCookies(res, data.session, req);
      return sendJson(res, 201, { authenticated: true, message: "Your customer account is ready." });
    }

    return sendJson(res, 201, {
      authenticated: false,
      message: "Registration received. Check your email to confirm your account before signing in.",
    });
  } catch (error) {
    console.error("Customer registration failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Registration is temporarily unavailable. Please try again later." });
  }
};
