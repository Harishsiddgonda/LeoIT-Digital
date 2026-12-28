const { isValidSlug, isValidUuid, readJsonBody, sendJson } = require("./_lib/http");
const { getAuthContext } = require("./_lib/supabase");

const VALID_STATUSES = new Set(["new", "in_progress", "responded", "closed"]);

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST" && req.method !== "PATCH" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let context;
  try {
    context = await getAuthContext(req, res);
  } catch (error) {
    console.error("Enquiry authorization failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }
  if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });

  const isAdmin = context.profile.role === "super_admin";

  if (req.method === "GET") {
    const selectClause = isAdmin
      ? "id, customer_id, catalog_slug, message, status, created_at, profiles(full_name, company, phone), catalog_items(name, kind)"
      : "id, customer_id, catalog_slug, message, status, created_at, catalog_items(name, kind)";

    let query = context.admin
      .from("enquiries")
      .select(selectClause)
      .order("created_at", { ascending: false })
      .limit(isAdmin ? 200 : 50);

    if (!isAdmin) {
      query = query.eq("customer_id", context.user.id);
    }

    try {
      const { data, error } = await query;
      if (error) {
        console.error("Enquiry list lookup failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Your enquiries are temporarily unavailable." });
      }
      return sendJson(res, 200, { enquiries: data });
    } catch (error) {
      console.error("Enquiry list lookup failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Your enquiries are temporarily unavailable." });
    }
  }

  if (req.method === "PATCH") {
    if (!isAdmin) return sendJson(res, 403, { error: "Super-admin access is required." });

    const body = readJsonBody(req);
    if (!body || !isValidUuid(body.id)) {
      return sendJson(res, 400, { error: "Choose a valid enquiry." });
    }
    if (typeof body.status !== "string" || !VALID_STATUSES.has(body.status)) {
      return sendJson(res, 400, { error: "Choose a valid enquiry status." });
    }

    try {
      const { data, error } = await context.admin
        .from("enquiries")
        .update({ status: body.status })
        .eq("id", body.id)
        .select("id, customer_id, catalog_slug, message, status, created_at")
        .maybeSingle();

      if (error) {
        console.error("Enquiry status update failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "The enquiry status could not be updated." });
      }
      if (!data) return sendJson(res, 404, { error: "Enquiry not found." });

      return sendJson(res, 200, { enquiry: data, message: "Enquiry status updated." });
    } catch (error) {
      console.error("Enquiry status update failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "The enquiry status could not be updated." });
    }
  }

  if (req.method === "DELETE") {
    const body = readJsonBody(req);
    const id = (req.query && typeof req.query.id === "string" ? req.query.id : "") || (body && body.id) || "";
    if (!isValidUuid(id)) {
      return sendJson(res, 400, { error: "Choose a valid enquiry to delete." });
    }

    try {
      let query = context.admin.from("enquiries").delete().eq("id", id);
      if (!isAdmin) {
        query = query.eq("customer_id", context.user.id).eq("status", "new");
      }
      const { data, error } = await query.select("id").maybeSingle();
      if (error) {
        console.error("Enquiry delete failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Enquiry could not be deleted." });
      }
      if (!data) {
        return sendJson(res, isAdmin ? 404 : 403, {
          error: isAdmin ? "Enquiry not found." : "Only your own unreviewed ('new') enquiries can be withdrawn.",
        });
      }
      return sendJson(res, 200, { deletedId: data.id, message: "Enquiry deleted." });
    } catch (error) {
      console.error("Enquiry delete failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Enquiry could not be deleted." });
    }
  }

  const body = readJsonBody(req);
  const slug = body && typeof body.catalog_slug === "string" ? body.catalog_slug : "";
  const message = body && typeof body.message === "string" ? body.message.trim() : "";
  if (!isValidSlug(slug)) {
    return sendJson(res, 400, { error: "Choose a product or service." });
  }
  if (!message || message.length > 3000) {
    return sendJson(res, 400, { error: "Write a message up to 3,000 characters long." });
  }

  try {
    const { data: item, error: itemError } = await context.admin
      .from("catalog_items")
      .select("slug")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (itemError) {
      console.error("Enquiry product validation failed:", itemError.code || "unknown");
      return sendJson(res, 503, { error: "The enquiry could not be submitted right now." });
    }
    if (!item) return sendJson(res, 400, { error: "Choose an active product or service." });

    const { data, error } = await context.admin
      .from("enquiries")
      .insert({
        customer_id: context.user.id,
        catalog_slug: slug,
        message,
      })
      .select("id, catalog_slug, message, status, created_at")
      .single();

    if (error) {
      console.error("Enquiry save failed:", error.code || "unknown");
      return sendJson(res, 503, { error: "Your enquiry could not be saved. Please try again." });
    }
    return sendJson(res, 201, { enquiry: data, message: "Your enquiry has been sent." });
  } catch (error) {
    console.error("Enquiry save failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your enquiry could not be saved. Please try again." });
  }
};
