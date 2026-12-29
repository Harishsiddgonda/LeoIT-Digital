const { isValidSlug, readJsonBody, sendJson } = require("./_lib/http");
const { createAdminClient, getAuthContext } = require("./_lib/supabase");

const CURRENCIES = new Set(["INR", "USD", "EUR", "GBP"]);
const KINDS = new Set(["product", "service"]);
const SELECT_FIELDS = "slug, name, kind, category, description, price_amount, currency, is_active, updated_at";

function validatePriceAndCurrency(amount, currency) {
  if (amount !== undefined && amount !== null && (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > 9999999999.99)) {
    return "Enter a valid non-negative price, or leave it blank for a quote.";
  }
  if (currency !== undefined && (typeof currency !== "string" || !CURRENCIES.has(currency))) {
    return "Choose a supported currency.";
  }
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    try {
      const includeInactive = req.query && req.query.all === "1";
      if (includeInactive) {
        const context = await getAuthContext(req, res);
        if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
        if (context.profile.role !== "super_admin") return sendJson(res, 403, { error: "Super-admin access is required." });
      }

      const admin = createAdminClient();
      const singleSlug = req.query && typeof req.query.slug === "string" ? req.query.slug : "";
      if (singleSlug) {
        if (!isValidSlug(singleSlug)) return sendJson(res, 400, { error: "Choose a valid catalog item." });
        let singleQuery = admin.from("catalog_items").select(SELECT_FIELDS).eq("slug", singleSlug);
        if (!includeInactive) singleQuery = singleQuery.eq("is_active", true);
        const { data, error } = await singleQuery.maybeSingle();
        if (error) {
          console.error("Catalog item lookup failed:", error.code || "unknown");
          return sendJson(res, 503, { error: "The catalog item is temporarily unavailable." });
        }
        if (!data) return sendJson(res, 404, { error: "Catalog item not found." });
        return sendJson(res, 200, { item: data });
      }

      let query = admin
        .from("catalog_items")
        .select(SELECT_FIELDS)
        .order("kind", { ascending: true })
        .order("category", { ascending: true })
        .order("name", { ascending: true });

      if (!includeInactive) query = query.eq("is_active", true);
      const { data, error } = await query;
      if (error) {
        console.error("Catalog lookup failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "The product and service list is temporarily unavailable." });
      }

      return sendJson(res, 200, { items: data });
    } catch (error) {
      console.error("Catalog request failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "The product and service list is temporarily unavailable." });
    }
  }

  if (req.method !== "PATCH" && req.method !== "POST" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let context;
  try {
    context = await getAuthContext(req, res);
  } catch (error) {
    console.error("Catalog authorization failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }
  if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
  if (context.profile.role !== "super_admin") return sendJson(res, 403, { error: "Super-admin access is required." });

  if (req.method === "DELETE") {
    const body = readJsonBody(req);
    const slug = (req.query && typeof req.query.slug === "string" ? req.query.slug : "") || (body && body.slug) || "";
    if (!isValidSlug(slug)) {
      return sendJson(res, 400, { error: "Choose a valid catalog item to delete." });
    }
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("catalog_items")
        .delete()
        .eq("slug", slug)
        .select("slug, name, kind")
        .maybeSingle();

      if (error) {
        if (error.code === "23503") {
          return sendJson(res, 409, {
            error: "This item is referenced by existing customer enquiries or profiles. Deactivate it instead of deleting.",
          });
        }
        console.error("Catalog delete failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "The catalog item could not be deleted." });
      }
      if (!data) return sendJson(res, 404, { error: "Catalog item not found." });
      return sendJson(res, 200, { deleted: data, message: `Deleted ${data.name}.` });
    } catch (error) {
      console.error("Catalog delete failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "The catalog item could not be deleted." });
    }
  }

  const body = readJsonBody(req);
  if (!body || !isValidSlug(body.slug)) {
    return sendJson(res, 400, { error: "Choose a valid product." });
  }

  if (req.method === "POST") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const kind = typeof body.kind === "string" ? body.kind : "product";
    const amount = body.price_amount === undefined ? null : body.price_amount;
    const currency = body.currency === undefined ? "INR" : body.currency;
    const isActive = body.is_active === undefined ? true : body.is_active;

    if (!KINDS.has(kind)) return sendJson(res, 400, { error: "Choose product or service." });
    if (!name || name.length > 150) return sendJson(res, 400, { error: "Enter a name up to 150 characters." });
    if (!category || category.length > 80) return sendJson(res, 400, { error: "Enter a category up to 80 characters." });
    if (!description || description.length > 500) return sendJson(res, 400, { error: "Enter a description up to 500 characters." });
    if (typeof isActive !== "boolean") return sendJson(res, 400, { error: "Active status must be true or false." });
    const priceError = validatePriceAndCurrency(amount, currency);
    if (priceError) return sendJson(res, 400, { error: priceError });

    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("catalog_items")
        .insert({
          slug: body.slug,
          name,
          kind,
          category,
          description,
          price_amount: amount,
          currency,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .select(SELECT_FIELDS)
        .single();

      if (error) {
        if (error.code === "23505") return sendJson(res, 409, { error: "A catalog item with this slug already exists." });
        console.error("Catalog item creation failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "The catalog item could not be created." });
      }
      return sendJson(res, 201, { item: data, message: "Catalog item created." });
    } catch (error) {
      console.error("Catalog item creation failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "The catalog item could not be created." });
    }
  }

  const updates = { updated_at: new Date().toISOString() };
  if (Object.prototype.hasOwnProperty.call(body, "price_amount") || Object.prototype.hasOwnProperty.call(body, "currency")) {
    const priceError = validatePriceAndCurrency(body.price_amount, body.currency);
    if (priceError) return sendJson(res, 400, { error: priceError });
    if (Object.prototype.hasOwnProperty.call(body, "price_amount")) updates.price_amount = body.price_amount;
    if (Object.prototype.hasOwnProperty.call(body, "currency")) updates.currency = body.currency;
  }

  if (Object.prototype.hasOwnProperty.call(body, "is_active")) {
    if (typeof body.is_active !== "boolean") {
      return sendJson(res, 400, { error: "Active status must be true or false." });
    }
    updates.is_active = body.is_active;
  }

  if (Object.prototype.hasOwnProperty.call(body, "name")) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 150) {
      return sendJson(res, 400, { error: "Enter a name up to 150 characters." });
    }
    updates.name = body.name.trim();
  }

  if (Object.prototype.hasOwnProperty.call(body, "category")) {
    if (typeof body.category !== "string" || !body.category.trim() || body.category.trim().length > 80) {
      return sendJson(res, 400, { error: "Enter a category up to 80 characters." });
    }
    updates.category = body.category.trim();
  }

  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 500) {
      return sendJson(res, 400, { error: "Enter a description up to 500 characters." });
    }
    updates.description = body.description.trim();
  }

  if (Object.keys(updates).length <= 1) {
    return sendJson(res, 400, { error: "Provide at least one catalog field to update." });
  }

  const requiresProductKind =
    (Object.prototype.hasOwnProperty.call(updates, "price_amount") && updates.price_amount !== null) ||
    Object.keys(updates).every((key) => key === "updated_at" || key === "price_amount" || key === "currency");

  try {
    const admin = createAdminClient();
    let query = admin.from("catalog_items").update(updates).eq("slug", body.slug);
    if (requiresProductKind) query = query.eq("kind", "product");

    const { data, error } = await query.select(SELECT_FIELDS).maybeSingle();

    if (error) {
      console.error("Product update failed:", error.code || "unknown");
      return sendJson(res, 503, { error: "The catalog item could not be saved." });
    }
    if (!data) return sendJson(res, 404, { error: "Product not found." });

    const priceOnly = Object.keys(updates).every((key) => key === "updated_at" || key === "price_amount" || key === "currency");
    return sendJson(res, 200, { item: data, message: priceOnly ? "Price saved." : "Product updated." });
  } catch (error) {
    console.error("Product update failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "The catalog item could not be saved." });
  }
};
