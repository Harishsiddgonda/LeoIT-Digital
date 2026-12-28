const { isValidSlug, isValidUuid, readJsonBody, sendJson } = require("./_lib/http");
const { getAuthContext } = require("./_lib/supabase");

const PHONE_PATTERN = /^\+?[\d\s().-]+$/;
const VALID_ROLES = new Set(["customer", "super_admin"]);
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
  if (req.method !== "GET" && req.method !== "PATCH" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, PATCH, DELETE");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let context;
  try {
    context = await getAuthContext(req, res);
  } catch (error) {
    console.error("Customer management authorization failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }

  if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
  if (context.profile.role !== "super_admin") {
    return sendJson(res, 403, { error: "Super-admin access is required." });
  }

  if (req.method === "GET") {
    try {
      const [profilesRes, enquiriesRes, usersRes] = await Promise.all([
        context.admin
          .from("profiles")
          .select("id, full_name, phone, company, address_line1, address_line2, city, state, postal_code, country, primary_interest_slug, role, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        context.admin
          .from("enquiries")
          .select("customer_id"),
        context.admin.auth && context.admin.auth.admin && typeof context.admin.auth.admin.listUsers === "function"
          ? context.admin.auth.admin.listUsers({ page: 1, perPage: 200 }).catch(() => ({ data: { users: [] } }))
          : Promise.resolve({ data: { users: [] } }),
      ]);

      if (profilesRes.error) {
        console.error("Customer directory lookup failed:", profilesRes.error.code || "unknown");
        return sendJson(res, 503, { error: "Customer records are temporarily unavailable." });
      }

      const emailMap = new Map((usersRes.data?.users || []).map((u) => [u.id, u.email]));
      const enquiryCounts = new Map();
      for (const row of enquiriesRes.data || []) {
        enquiryCounts.set(row.customer_id, (enquiryCounts.get(row.customer_id) || 0) + 1);
      }

      const customers = (profilesRes.data || []).map((c) => ({
        ...c,
        email: emailMap.get(c.id) || "",
        enquiry_count: enquiryCounts.get(c.id) || 0,
      }));

      return sendJson(res, 200, { customers });
    } catch (error) {
      console.error("Customer directory lookup failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Customer records are temporarily unavailable." });
    }
  }

  if (req.method === "PATCH") {
    const body = readJsonBody(req);
    if (!body || !isValidUuid(body.id)) {
      return sendJson(res, 400, { error: "Choose a valid customer account." });
    }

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

    if (Object.prototype.hasOwnProperty.call(body, "role")) {
      if (typeof body.role !== "string" || !VALID_ROLES.has(body.role)) {
        fields.role = "Role must be customer or super_admin.";
      } else if (body.id === context.user.id && body.role !== "super_admin") {
        return sendJson(res, 400, { error: "You cannot remove your own super-admin role." });
      } else {
        updates.role = body.role;
      }
    }

    if (Object.keys(fields).length) {
      return sendJson(res, 400, { error: "Please correct the highlighted fields.", fields });
    }
    if (!Object.keys(updates).length) {
      return sendJson(res, 400, { error: "Provide at least one customer field to update." });
    }

    try {
      let previousRole = null;
      if (Object.prototype.hasOwnProperty.call(updates, "role")) {
        const existingRes = await context.admin
          .from("profiles")
          .select("role")
          .eq("id", body.id)
          .maybeSingle();
        previousRole = existingRes?.data?.role || null;
      }

      const { data, error } = await context.admin
        .from("profiles")
        .update(updates)
        .eq("id", body.id)
        .select("id, full_name, phone, company, address_line1, address_line2, city, state, postal_code, country, primary_interest_slug, role, created_at")
        .maybeSingle();

      if (error) {
        console.error("Customer update failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Customer record could not be updated." });
      }
      if (!data) return sendJson(res, 404, { error: "Customer not found." });

      if (Object.prototype.hasOwnProperty.call(updates, "role") && previousRole !== data.role) {
        try {
          const auditTable = context.admin.from("admin_audit_logs");
          if (auditTable && typeof auditTable.insert === "function") {
            await auditTable.insert({
              actor_user_id: context.user.id,
              target_user_id: data.id,
              action: "role_updated",
              previous_role: previousRole,
              new_role: data.role,
              source: "admin_dashboard",
            });
          }
        } catch {
          // Non-fatal if audit log table is not yet present
        }
      }

      return sendJson(res, 200, { customer: data, message: "Customer record updated." });
    } catch (error) {
      console.error("Customer update failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Customer record could not be updated." });
    }
  }

  // DELETE customer account (super_admin only, cannot delete self)
  const body = readJsonBody(req);
  const id = (req.query && typeof req.query.id === "string" ? req.query.id : "") || (body && body.id) || "";
  if (!isValidUuid(id)) {
    return sendJson(res, 400, { error: "Choose a valid customer account to delete." });
  }
  if (id === context.user.id) {
    return sendJson(res, 400, { error: "You cannot delete your own active super-admin account." });
  }

  try {
    if (context.admin.auth && context.admin.auth.admin && typeof context.admin.auth.admin.deleteUser === "function") {
      const { error } = await context.admin.auth.admin.deleteUser(id);
      if (error) {
        console.error("Customer auth delete failed:", error.message || "unknown");
        return sendJson(res, 503, { error: "Customer account could not be deleted." });
      }
    } else {
      const { error } = await context.admin.from("profiles").delete().eq("id", id);
      if (error) {
        return sendJson(res, 503, { error: "Customer account could not be deleted." });
      }
    }

    return sendJson(res, 200, { deletedId: id, message: "Customer account deleted." });
  } catch (error) {
    console.error("Customer delete failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Customer account could not be deleted." });
  }
};
