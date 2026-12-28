const crypto = require("node:crypto");
const path = require("node:path");
const { isValidUuid, readJsonBody, sendJson } = require("./_lib/http");
const { createAdminClient, getAuthContext } = require("./_lib/supabase");

const BUCKET = "leoit-downloads";
const MAX_FILE_BYTES = 4 * 1024 * 1024;

const CATEGORIES = new Set([
  "Company Profile",
  "Product Brochures",
  "Service Brochures",
  "Software Downloads",
  "User Manuals",
  "Technical Documentation",
  "Product Guides",
]);

const STATUSES = new Set(["active", "inactive"]);

const ALLOWED_FILE_TYPES = {
  ".pdf": {
    label: "PDF",
    mimes: new Set(["application/pdf"]),
    verify: (buf) => buf.subarray(0, 5).toString("ascii") === "%PDF-",
  },
  ".doc": {
    label: "DOC",
    mimes: new Set(["application/msword"]),
    verify: (buf) => buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0,
  },
  ".docx": {
    label: "DOCX",
    mimes: new Set(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
    verify: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  ".xlsx": {
    label: "XLSX",
    mimes: new Set(["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]),
    verify: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  ".pptx": {
    label: "PPTX",
    mimes: new Set(["application/vnd.openxmlformats-officedocument.presentationml.presentation"]),
    verify: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  ".zip": {
    label: "ZIP",
    mimes: new Set(["application/zip", "application/x-zip-compressed", "application/octet-stream"]),
    verify: (buf) => buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b,
  },
  ".txt": {
    label: "TXT",
    mimes: new Set(["text/plain"]),
    verify: (buf) => !buf.includes(0x00),
  },
  ".md": {
    label: "MD",
    mimes: new Set(["text/markdown", "text/plain"]),
    verify: (buf) => !buf.includes(0x00),
  },
  ".csv": {
    label: "CSV",
    mimes: new Set(["text/csv", "text/plain", "application/vnd.ms-excel"]),
    verify: (buf) => !buf.includes(0x00),
  },
  ".png": {
    label: "PNG",
    mimes: new Set(["image/png"]),
    verify: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a,
  },
  ".jpg": {
    label: "JPEG",
    mimes: new Set(["image/jpeg"]),
    verify: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  ".jpeg": {
    label: "JPEG",
    mimes: new Set(["image/jpeg"]),
    verify: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
};

const PUBLIC_FIELDS =
  "id, name, category, description, file_name, file_type, file_size, status, download_count, created_at, updated_at";
const ADMIN_FIELDS =
  "id, name, category, description, storage_path, file_name, file_type, mime_type, file_size, status, download_count, last_downloaded_at, created_at, updated_at";

function isMissingDownloadsTable(error) {
  return Boolean(error && (error.code === "PGRST205" || error.code === "42P01"));
}

function sanitizeFileName(rawName) {
  const base = path.basename(String(rawName || "document")).replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return base.slice(0, 100) || "document";
}

function validateUploadedFile(fileName, mimeType, buffer) {
  const safeName = sanitizeFileName(fileName);
  const ext = path.extname(safeName).toLowerCase();
  const spec = ALLOWED_FILE_TYPES[ext];
  if (!spec) {
    return { error: "Unsupported file type. Permitted types: PDF, DOC, DOCX, XLSX, PPTX, ZIP, TXT, MD, CSV, PNG, JPG." };
  }
  const normalizedMime = String(mimeType || "").split(";")[0].trim().toLowerCase();
  if (normalizedMime && !spec.mimes.has(normalizedMime) && normalizedMime !== "application/octet-stream") {
    return { error: `File content type (${normalizedMime}) does not match the ${spec.label} extension.` };
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { error: "Uploaded file cannot be empty." };
  }
  if (buffer.length > MAX_FILE_BYTES) {
    return { error: "File exceeds the 4 MB upload limit." };
  }
  if (!spec.verify(buffer)) {
    return { error: `File contents do not match a valid ${spec.label} file.` };
  }
  const resolvedMime = spec.mimes.has(normalizedMime) ? normalizedMime : [...spec.mimes][0];
  return { safeName, fileType: spec.label, mimeType: resolvedMime };
}

async function readMultipartFormData(req) {
  if (req && typeof req.formData === "function") {
    return req.formData();
  }
  const contentType = String((req && req.headers && req.headers["content-type"]) || "");
  if (!contentType.includes("multipart/form-data")) return null;

  let rawBuffer;
  if (Buffer.isBuffer(req.body)) {
    rawBuffer = req.body;
  } else if (typeof req.body === "string") {
    rawBuffer = Buffer.from(req.body, "latin1");
  } else if (req && typeof req.on === "function") {
    rawBuffer = await new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on("data", (chunk) => {
        total += chunk.length;
        if (total > MAX_FILE_BYTES + 1024 * 1024) {
          const err = new Error("Payload too large");
          err.statusCode = 413;
          reject(err);
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  } else {
    return null;
  }

  const request = new Request("http://localhost/api/downloads", {
    method: "POST",
    headers: { "content-type": contentType },
    body: rawBuffer,
  });
  return request.formData();
}

async function ensureBucket(admin) {
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) return;
  if (!buckets.some((b) => b.name === BUCKET)) {
    await admin.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 10 * 1024 * 1024 });
  }
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    const downloadId = req.query && typeof req.query.download === "string" ? req.query.download : "";
    if (downloadId) {
      if (!isValidUuid(downloadId)) {
        return sendJson(res, 400, { error: "Choose a valid download item." });
      }
      try {
        const admin = createAdminClient();
        const { data: doc, error } = await admin
          .from("downloads")
          .select("id, name, storage_path, file_name, status, download_count")
          .eq("id", downloadId)
          .maybeSingle();

        if (error) {
          if (isMissingDownloadsTable(error)) {
            return sendJson(res, 503, { error: "Downloads table migration has not been applied yet." });
          }
          console.error("Download lookup failed:", error.code || "unknown");
          return sendJson(res, 503, { error: "Download is temporarily unavailable." });
        }
        if (!doc) return sendJson(res, 404, { error: "Document not found." });

        if (doc.status !== "active") {
          const context = await getAuthContext(req, res).catch(() => null);
          if (!context || context.profile.role !== "super_admin") {
            return sendJson(res, 404, { error: "Document not found." });
          }
        }

        const { data: signed, error: signErr } = await admin.storage
          .from(BUCKET)
          .createSignedUrl(doc.storage_path, 60, { download: doc.file_name });

        if (signErr || !signed?.signedUrl) {
          console.error("Signed URL failed:", signErr?.message || "unknown");
          return sendJson(res, 502, { error: "Could not generate a secure download link." });
        }

        if (doc.status === "active") {
          const rpc = await admin.rpc("increment_download_count", { target_id: doc.id });
          if (rpc.error) {
            await admin
              .from("downloads")
              .update({
                download_count: (doc.download_count || 0) + 1,
                last_downloaded_at: new Date().toISOString(),
              })
              .eq("id", doc.id);
          }
        }

        if (req.query && req.query.format === "json") {
          return sendJson(res, 200, { url: signed.signedUrl, file_name: doc.file_name });
        }
        res.status(302);
        res.setHeader("Location", signed.signedUrl);
        res.setHeader("Cache-Control", "no-store");
        res.end();
        return;
      } catch (error) {
        console.error("Download delivery failed:", error instanceof Error ? error.message : "Unknown error");
        return sendJson(res, 503, { error: "Download is temporarily unavailable." });
      }
    }

    try {
      const includeAll = req.query && req.query.all === "1";
      if (includeAll) {
        const context = await getAuthContext(req, res);
        if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
        if (context.profile.role !== "super_admin") {
          return sendJson(res, 403, { error: "Super-admin access is required." });
        }
      }

      const admin = createAdminClient();
      let query = admin
        .from("downloads")
        .select(includeAll ? ADMIN_FIELDS : PUBLIC_FIELDS)
        .order("created_at", { ascending: false })
        .limit(200);

      if (!includeAll) query = query.eq("status", "active");
      const { data, error } = await query;

      if (error) {
        if (isMissingDownloadsTable(error)) {
          return sendJson(res, 200, {
            downloads: [],
            migrationRequired: true,
            notice: "Apply supabase/migrations/20261225_downloads_module.sql in Supabase SQL Editor to enable Downloads.",
          });
        }
        console.error("Downloads list failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Downloads are temporarily unavailable." });
      }

      const downloads = data || [];
      if (includeAll) {
        const stats = {
          totalDocuments: downloads.length,
          activeDocuments: downloads.filter((d) => d.status === "active").length,
          inactiveDocuments: downloads.filter((d) => d.status === "inactive").length,
          totalDownloads: downloads.reduce((sum, d) => sum + (Number(d.download_count) || 0), 0),
        };
        return sendJson(res, 200, { downloads, stats, migrationRequired: false });
      }

      return sendJson(res, 200, { downloads, migrationRequired: false });
    } catch (error) {
      console.error("Downloads lookup failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Downloads are temporarily unavailable." });
    }
  }

  if (req.method !== "POST" && req.method !== "PATCH" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return sendJson(res, 405, { error: "Method not allowed." });
  }

  let context;
  try {
    context = await getAuthContext(req, res);
  } catch (error) {
    console.error("Downloads authorization failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Your account could not be checked right now." });
  }
  if (!context) return sendJson(res, 401, { error: "Please sign in to continue." });
  if (context.profile.role !== "super_admin") {
    return sendJson(res, 403, { error: "Super-admin access is required." });
  }

  const admin = context.admin || createAdminClient();

  if (req.method === "POST") {
    let formData;
    try {
      formData = await readMultipartFormData(req);
    } catch (error) {
      if (error && error.statusCode === 413) {
        return sendJson(res, 413, { error: "Uploaded file exceeds the 4 MB upload limit." });
      }
      return sendJson(res, 400, { error: "Submit a valid multipart file upload." });
    }
    if (!formData) {
      return sendJson(res, 400, { error: "Submit a multipart/form-data request with a file." });
    }

    const name = typeof formData.get("name") === "string" ? formData.get("name").trim() : "";
    const category = typeof formData.get("category") === "string" ? formData.get("category").trim() : "";
    const description = typeof formData.get("description") === "string" ? formData.get("description").trim() : "";
    const status = typeof formData.get("status") === "string" ? formData.get("status").trim() : "active";
    const file = formData.get("file");

    if (!name || name.length > 160) {
      return sendJson(res, 400, { error: "Enter a document name up to 160 characters." });
    }
    if (!CATEGORIES.has(category)) {
      return sendJson(res, 400, { error: "Choose a valid document category." });
    }
    if (!description || description.length > 1000) {
      return sendJson(res, 400, { error: "Enter a description up to 1,000 characters." });
    }
    if (!STATUSES.has(status)) {
      return sendJson(res, 400, { error: "Status must be active or inactive." });
    }
    if (!file || typeof file.arrayBuffer !== "function") {
      return sendJson(res, 400, { error: "Attach a document file to upload." });
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const validated = validateUploadedFile(file.name, file.type, fileBuffer);
    if (validated.error) {
      return sendJson(res, 400, { error: validated.error });
    }

    const storagePath = `documents/${crypto.randomUUID()}-${validated.safeName}`;

    try {
      await ensureBucket(admin);
      const { error: uploadError } = await admin.storage
        .from(BUCKET)
        .upload(storagePath, fileBuffer, {
          contentType: validated.mimeType,
          upsert: false,
        });

      if (uploadError) {
        console.error("Storage upload failed:", uploadError.message || "unknown");
        return sendJson(res, 502, { error: "Could not upload the file to Supabase Storage." });
      }

      const { data: inserted, error: dbError } = await admin
        .from("downloads")
        .insert({
          name,
          category,
          description,
          storage_path: storagePath,
          file_name: validated.safeName,
          file_type: validated.fileType,
          mime_type: validated.mimeType,
          file_size: fileBuffer.length,
          status,
        })
        .select(ADMIN_FIELDS)
        .single();

      if (dbError) {
        await admin.storage.from(BUCKET).remove([storagePath]).catch(() => {});
        if (isMissingDownloadsTable(dbError)) {
          return sendJson(res, 503, { error: "Run supabase/migrations/20261225_downloads_module.sql in Supabase SQL Editor first." });
        }
        console.error("Download metadata insert failed:", dbError.code || "unknown");
        return sendJson(res, 503, { error: "Document metadata could not be saved." });
      }

      return sendJson(res, 201, { download: inserted, message: "Document uploaded successfully." });
    } catch (error) {
      await admin.storage.from(BUCKET).remove([storagePath]).catch(() => {});
      console.error("Document upload failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Document upload failed. Please try again." });
    }
  }

  if (req.method === "PATCH") {
    const body = readJsonBody(req);
    if (!body || !isValidUuid(body.id)) {
      return sendJson(res, 400, { error: "Choose a valid document." });
    }

    const updates = { updated_at: new Date().toISOString() };
    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 160) return sendJson(res, 400, { error: "Enter a document name up to 160 characters." });
      updates.name = name;
    }
    if (Object.prototype.hasOwnProperty.call(body, "category")) {
      if (typeof body.category !== "string" || !CATEGORIES.has(body.category)) {
        return sendJson(res, 400, { error: "Choose a valid document category." });
      }
      updates.category = body.category;
    }
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      const desc = typeof body.description === "string" ? body.description.trim() : "";
      if (!desc || desc.length > 1000) return sendJson(res, 400, { error: "Enter a description up to 1,000 characters." });
      updates.description = desc;
    }
    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      if (typeof body.status !== "string" || !STATUSES.has(body.status)) {
        return sendJson(res, 400, { error: "Status must be active or inactive." });
      }
      updates.status = body.status;
    }

    if (Object.keys(updates).length <= 1) {
      return sendJson(res, 400, { error: "Provide at least one document field to update." });
    }

    try {
      const { data, error } = await admin
        .from("downloads")
        .update(updates)
        .eq("id", body.id)
        .select(ADMIN_FIELDS)
        .maybeSingle();

      if (error) {
        if (isMissingDownloadsTable(error)) {
          return sendJson(res, 503, { error: "Run supabase/migrations/20261225_downloads_module.sql in Supabase SQL Editor first." });
        }
        console.error("Download update failed:", error.code || "unknown");
        return sendJson(res, 503, { error: "Document could not be updated." });
      }
      if (!data) return sendJson(res, 404, { error: "Document not found." });

      return sendJson(res, 200, { download: data, message: "Document updated." });
    } catch (error) {
      console.error("Download update failed:", error instanceof Error ? error.message : "Unknown error");
      return sendJson(res, 503, { error: "Document could not be updated." });
    }
  }

  // DELETE
  const body = readJsonBody(req);
  const id = (req.query && typeof req.query.id === "string" ? req.query.id : "") || (body && body.id) || "";
  if (!isValidUuid(id)) {
    return sendJson(res, 400, { error: "Choose a valid document to delete." });
  }

  try {
    const { data: existing, error: fetchErr } = await admin
      .from("downloads")
      .select("id, storage_path")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      if (isMissingDownloadsTable(fetchErr)) {
        return sendJson(res, 503, { error: "Run supabase/migrations/20261225_downloads_module.sql in Supabase SQL Editor first." });
      }
      console.error("Download delete lookup failed:", fetchErr.code || "unknown");
      return sendJson(res, 503, { error: "Document could not be deleted." });
    }
    if (!existing) return sendJson(res, 404, { error: "Document not found." });

    const { error: delErr } = await admin.from("downloads").delete().eq("id", id);
    if (delErr) {
      console.error("Download DB delete failed:", delErr.code || "unknown");
      return sendJson(res, 503, { error: "Document could not be deleted." });
    }

    const { error: storageErr } = await admin.storage.from(BUCKET).remove([existing.storage_path]);
    if (storageErr) {
      console.error("Storage file removal warning:", storageErr.message || "unknown");
    }

    return sendJson(res, 200, { deletedId: id, message: "Document deleted." });
  } catch (error) {
    console.error("Download delete failed:", error instanceof Error ? error.message : "Unknown error");
    return sendJson(res, 503, { error: "Document could not be deleted." });
  }
};
