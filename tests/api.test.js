const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const supabaseModulePath = require.resolve("../api/_lib/supabase");

async function withSupabaseMocks(mocks, handlerPath, run) {
  const resolvedHandlerPath = path.resolve(__dirname, "..", handlerPath);
  const previousSupabaseModule = require.cache[supabaseModulePath];
  require.cache[supabaseModulePath] = {
    id: supabaseModulePath,
    filename: supabaseModulePath,
    loaded: true,
    exports: mocks,
  };
  delete require.cache[resolvedHandlerPath];

  try {
    return await run(require(resolvedHandlerPath));
  } finally {
    delete require.cache[resolvedHandlerPath];
    if (previousSupabaseModule) require.cache[supabaseModulePath] = previousSupabaseModule;
    else delete require.cache[supabaseModulePath];
  }
}

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    end(body) {
      this.body = body ? JSON.parse(body) : null;
    },
  };
}

function registrationBody(overrides = {}) {
  return {
    full_name: "Test Customer",
    email: "customer@example.com",
    phone: "+1 555 123 4567",
    company: "Example Ltd",
    address_line1: "123 Example Street",
    address_line2: "",
    city: "Example City",
    state: "Example State",
    postal_code: "12345",
    country: "Example Country",
    primary_interest_slug: "edunovae",
    password: "long-test-password",
    password_confirmation: "long-test-password",
    ...overrides,
  };
}

test("all HTML pages and package metadata are rebranded to LeoIT Digital", () => {
  const rootDir = path.resolve(__dirname, "..");
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
  assert.equal(pkg.name, "leoit-digital-site");
  assert.match(pkg.description, /LeoIT Digital/);

  const lock = JSON.parse(fs.readFileSync(path.join(rootDir, "package-lock.json"), "utf8"));
  assert.equal(lock.name, "leoit-digital-site");
  assert.equal(lock.packages[""].name, "leoit-digital-site");

  const readme = fs.readFileSync(path.join(rootDir, "README.md"), "utf8");
  assert.match(readme, /LeoIT Digital/);
  assert.doesNotMatch(readme, /nexa digital/i);

  const htmlFiles = fs.readdirSync(path.join(rootDir, "public")).filter((f) => f.endsWith(".html"));
  assert.ok(htmlFiles.length >= 11);

  for (const file of htmlFiles) {
    const content = fs.readFileSync(path.join(rootDir, "public", file), "utf8");
    assert.match(content, /LeoIT Digital/, `${file} must include LeoIT Digital branding`);
    assert.doesNotMatch(content, /nexa digital/i, `${file} must not include Nexa Digital`);
    assert.doesNotMatch(content, /nexadigital\.example/i, `${file} must not include old email domain`);
  }
});

test("config endpoint returns public business config and rejects POST", () => {
  const handler = require("../api/config");
  const getRes = createResponse();
  handler({ method: "GET" }, getRes);
  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.brandName, "LeoIT Digital");
  assert.ok(getRes.body.phone);
  assert.ok(getRes.body.email);

  const postRes = createResponse();
  handler({ method: "POST" }, postRes);
  assert.equal(postRes.statusCode, 405);
});

test("registration ignores client-supplied roles", async () => {
  let signUpArguments;
  const adminClient = {
    from() { return this; },
    select() { return this; },
    eq() { return this; },
    maybeSingle: async () => ({ data: { slug: "edunovae" }, error: null }),
  };

  await withSupabaseMocks({
    createAdminClient: () => adminClient,
    createAuthClient: () => ({
      auth: {
        signUp: async (args) => {
          signUpArguments = args;
          return { data: { session: null }, error: null };
        },
      },
    }),
    setSessionCookies() {},
  }, "api/auth/register.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "POST",
      body: registrationBody({ role: "super_admin" }),
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(signUpArguments.options.data.role, undefined);
    assert.equal(signUpArguments.options.data.full_name, "Test Customer");
  });
});

test("registration rejects invalid input and duplicate email", async () => {
  const adminClient = {
    from() { return this; },
    select() { return this; },
    eq() { return this; },
    maybeSingle: async () => ({ data: { slug: "edunovae" }, error: null }),
  };

  await withSupabaseMocks({
    createAdminClient: () => adminClient,
    createAuthClient: () => ({
      auth: {
        signUp: async () => ({ data: { user: { identities: [] }, session: null }, error: null }),
      },
    }),
    setSessionCookies() {},
  }, "api/auth/register.js", async (handler) => {
    const badRes = createResponse();
    await handler({
      method: "POST",
      body: registrationBody({ email: "not-an-email", password: "short", password_confirmation: "diff" }),
    }, badRes);
    assert.equal(badRes.statusCode, 400);
    assert.ok(badRes.body.fields.email);
    assert.ok(badRes.body.fields.password);
    assert.ok(badRes.body.fields.password_confirmation);

    const dupRes = createResponse();
    await handler({
      method: "POST",
      body: registrationBody(),
    }, dupRes);
    assert.equal(dupRes.statusCode, 409);
  });

  await withSupabaseMocks({
    createAdminClient: () => adminClient,
    createAuthClient: () => ({
      auth: {
        signUp: async () => ({ data: null, error: { status: 429, code: "over_email_send_rate_limit", message: "email rate limit exceeded" } }),
      },
    }),
    setSessionCookies() {},
  }, "api/auth/register.js", async (handler) => {
    const rateRes = createResponse();
    await handler({ method: "POST", body: registrationBody() }, rateRes);
    assert.equal(rateRes.statusCode, 429);
  });
});

test("login, session, and logout handle credentials, roles, and cookies", async () => {
  let cookieSet = false;
  let cookieCleared = false;

  await withSupabaseMocks({
    createAuthClient: () => ({
      auth: {
        signInWithPassword: async ({ email, password }) => {
          if (email === "user@example.com" && password === "correct-password-123") {
            return {
              data: {
                user: { id: "u-cust", email: "user@example.com" },
                session: { access_token: "a", refresh_token: "r", expires_in: 3600 },
              },
              error: null,
            };
          }
          if (email === "admin@example.com" && password === "admin-password-123") {
            return {
              data: {
                user: { id: "u-admin", email: "admin@example.com" },
                session: { access_token: "a2", refresh_token: "r2", expires_in: 3600 },
              },
              error: null,
            };
          }
          return { data: { session: null }, error: { message: "Invalid login credentials" } };
        },
      },
    }),
    createAdminClient: () => ({
      from() { return this; },
      select() { return this; },
      eq(col, val) { this.targetId = val; return this; },
      maybeSingle: async function () {
        if (this.targetId === "u-admin") {
          return { data: { id: "u-admin", full_name: "Site Admin", role: "super_admin" }, error: null };
        }
        return { data: { id: "u-cust", full_name: "Regular Customer", role: "customer" }, error: null };
      },
    }),
    setSessionCookies() { cookieSet = true; },
    clearSessionCookies() { cookieCleared = true; },
  }, "api/auth/login.js", async (handler) => {
    const invalidRes = createResponse();
    await handler({ method: "POST", body: { email: "user@example.com", password: "wrong" } }, invalidRes);
    assert.equal(invalidRes.statusCode, 401);
    assert.equal(cookieSet, false);

    const custRes = createResponse();
    await handler({ method: "POST", body: { email: "User@Example.com", password: "correct-password-123" } }, custRes);
    assert.equal(custRes.statusCode, 200);
    assert.equal(cookieSet, true);
    assert.equal(custRes.body.role, "customer");
    assert.equal(custRes.body.profile.role, "customer");

    const adminRes = createResponse();
    await handler({ method: "POST", body: { email: "admin@example.com", password: "admin-password-123" } }, adminRes);
    assert.equal(adminRes.statusCode, 200);
    assert.equal(adminRes.body.role, "super_admin");
    assert.equal(adminRes.body.profile.role, "super_admin");
  });

  await withSupabaseMocks({
    clearSessionCookies() { cookieCleared = true; },
  }, "api/auth/logout.js", async (handler) => {
    const res = createResponse();
    handler({ method: "POST" }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(cookieCleared, true);
  });

  await withSupabaseMocks({
    getAuthContext: async (req) => {
      if (!req.headers.cookie) return null;
      const role = req.headers.cookie.includes("admin") ? "super_admin" : "customer";
      return { user: { id: "u1", email: "u@example.com" }, profile: { role } };
    },
  }, "api/auth/session.js", async (handler) => {
    const unauthRes = createResponse();
    await handler({ method: "GET", headers: {} }, unauthRes);
    assert.equal(unauthRes.statusCode, 401);

    const optUnauthRes = createResponse();
    await handler({ method: "GET", headers: {}, query: { optional: "1" } }, optUnauthRes);
    assert.equal(optUnauthRes.statusCode, 200);
    assert.equal(optUnauthRes.body.authenticated, false);

    const custSessionRes = createResponse();
    await handler({ method: "GET", headers: { cookie: "leo_access=abc" } }, custSessionRes);
    assert.equal(custSessionRes.statusCode, 200);
    assert.equal(custSessionRes.body.authenticated, true);
    assert.equal(custSessionRes.body.profile.role, "customer");

    const adminSessionRes = createResponse();
    await handler({ method: "GET", headers: { cookie: "leo_access=admin" } }, adminSessionRes);
    assert.equal(adminSessionRes.statusCode, 200);
    assert.equal(adminSessionRes.body.authenticated, true);
    assert.equal(adminSessionRes.body.profile.role, "super_admin");
  });
});

test("customers cannot update product prices and super-admins can manage catalog", async () => {
  let adminClientCreated = false;

  await withSupabaseMocks({
    getAuthContext: async () => ({ profile: { role: "customer" } }),
    createAdminClient: () => {
      adminClientCreated = true;
      throw new Error("Customer must not reach the catalog update.");
    },
  }, "api/catalog.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "PATCH",
      body: { slug: "business-website", price_amount: 100, currency: "INR" },
    }, res);

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error, "Super-admin access is required.");
    assert.equal(adminClientCreated, false);
  });

  await withSupabaseMocks({
    getAuthContext: async () => ({ profile: { role: "super_admin" } }),
    createAdminClient: () => ({
      from() { return this; },
      update(payload) { this.payload = payload; return this; },
      eq() { return this; },
      select() { return this; },
      maybeSingle: async () => ({
        data: { slug: "edunovae", name: "Edunovae", kind: "product", price_amount: 499, currency: "USD", is_active: false },
        error: null,
      }),
    }),
  }, "api/catalog.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "PATCH",
      body: { slug: "edunovae", price_amount: 499, currency: "USD", is_active: false },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.item.is_active, false);
    assert.equal(res.body.item.price_amount, 499);
  });
});

test("contact endpoint validates inputs, saves messages, and restricts GET to super_admin", async () => {
  let inserted = null;
  await withSupabaseMocks({
    getAuthContext: async (req) => (req.headers?.role ? { profile: { role: req.headers.role }, admin: { from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) } } : null),
    createAdminClient: () => ({
      from: () => ({
        insert: async (clean) => {
          inserted = clean;
          return { error: null };
        },
      }),
    }),
  }, "api/contact.js", async (handler) => {
    const badRes = createResponse();
    await handler({ method: "POST", body: { name: "A", phone: "12", email: "bad", message: "" } }, badRes);
    assert.equal(badRes.statusCode, 400);

    const okRes = createResponse();
    await handler({
      method: "POST",
      body: { name: "Ada Lovelace", phone: "+91 96328 73237", email: "Ada@Example.com", message: "Hello LeoIT Digital" },
    }, okRes);
    assert.equal(okRes.statusCode, 201);
    assert.equal(inserted.email, "ada@example.com");

    const unauthGet = createResponse();
    await handler({ method: "GET", headers: {} }, unauthGet);
    assert.equal(unauthGet.statusCode, 401);

    const custGet = createResponse();
    await handler({ method: "GET", headers: { role: "customer" } }, custGet);
    assert.equal(custGet.statusCode, 403);

    const adminGet = createResponse();
    await handler({ method: "GET", headers: { role: "super_admin" } }, adminGet);
    assert.equal(adminGet.statusCode, 200);
  });
});

test("enquiries endpoint enforces customer isolation and admin status updates", async () => {
  const validId = "550e8400-e29b-41d4-a716-446655440000";
  const makeContext = (role) => ({
    user: { id: "cust-1" },
    profile: { role },
    admin: {
      from(table) {
        this.table = table;
        return this;
      },
      select() { return this; },
      order() { return this; },
      limit() { return this; },
      eq() { return this; },
      update() { return this; },
      insert() { return this; },
      maybeSingle: async () => ({ data: { id: validId, slug: "edunovae", status: "responded" }, error: null }),
      single: async () => ({ data: { id: validId, catalog_slug: "edunovae", message: "Need demo", status: "new" }, error: null }),
      then(resolve) {
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    },
  });

  await withSupabaseMocks({
    getAuthContext: async (req) => (req.headers?.role ? makeContext(req.headers.role) : null),
  }, "api/enquiries.js", async (handler) => {
    const postRes = createResponse();
    await handler({ method: "POST", headers: { role: "customer" }, body: { catalog_slug: "edunovae", message: "Need demo" } }, postRes);
    assert.equal(postRes.statusCode, 201);

    const custPatch = createResponse();
    await handler({ method: "PATCH", headers: { role: "customer" }, body: { id: validId, status: "closed" } }, custPatch);
    assert.equal(custPatch.statusCode, 403);

    const adminPatch = createResponse();
    await handler({ method: "PATCH", headers: { role: "super_admin" }, body: { id: validId, status: "responded" } }, adminPatch);
    assert.equal(adminPatch.statusCode, 200);
    assert.equal(adminPatch.body.enquiry.status, "responded");
  });
});

test("supabase helper rejects dashboard URLs instead of project API URLs", () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevAnon = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = "https://supabase.com/dashboard/project/example/settings/api-keys";
  process.env.SUPABASE_ANON_KEY = "test-anon-key";
  delete require.cache[supabaseModulePath];
  const { createAuthClient } = require("../api/_lib/supabase");

  try {
    assert.throws(() => createAuthClient(), /Supabase Dashboard/);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevAnon === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = prevAnon;
    delete require.cache[supabaseModulePath];
  }
});

test("registration returns 400 for weak_password instead of 409 duplicate", async () => {
  const adminClient = {
    from() { return this; },
    select() { return this; },
    eq() { return this; },
    maybeSingle: async () => ({ data: { slug: "edunovae" }, error: null }),
  };

  await withSupabaseMocks({
    createAdminClient: () => adminClient,
    createAuthClient: () => ({
      auth: {
        signUp: async () => ({
          data: null,
          error: { status: 422, code: "weak_password", message: "Password should be stronger" },
        }),
      },
    }),
    setSessionCookies() {},
  }, "api/auth/register.js", async (handler) => {
    const res = createResponse();
    await handler({ method: "POST", body: registrationBody() }, res);
    assert.equal(res.statusCode, 400);
    assert.ok(res.body.fields.password);
  });
});

test("catalog PATCH rejects setting a non-null price on services even with is_active", async () => {
  let filteredByKind = null;
  await withSupabaseMocks({
    getAuthContext: async () => ({ profile: { role: "super_admin" } }),
    createAdminClient: () => ({
      from() { return this; },
      update() { return this; },
      eq(col, val) {
        if (col === "kind") filteredByKind = val;
        return this;
      },
      select() { return this; },
      maybeSingle: async () => ({ data: null, error: null }),
    }),
  }, "api/catalog.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "PATCH",
      body: { slug: "seo", price_amount: 100, is_active: true },
    }, res);
    assert.equal(filteredByKind, "product");
    assert.equal(res.statusCode, 404);
  });
});

test("profile endpoint allows customer own updates and ignores role field", async () => {
  let updatedPayload = null;
  await withSupabaseMocks({
    getAuthContext: async () => ({
      user: { id: "cust-1", email: "c@example.com" },
      profile: { id: "cust-1", role: "customer", full_name: "Old Name" },
      admin: {
        from() { return this; },
        select() { return this; },
        eq() { return this; },
        update(payload) { updatedPayload = payload; return this; },
        maybeSingle: async () => ({ data: { slug: "edunovae" }, error: null }),
        single: async () => ({ data: { id: "cust-1", full_name: "New Name", role: "customer" }, error: null }),
      },
    }),
  }, "api/profile.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "PATCH",
      body: { full_name: "New Name", role: "super_admin", primary_interest_slug: "edunovae" },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(updatedPayload.full_name, "New Name");
    assert.equal(updatedPayload.role, undefined);
  });
});

test("customers endpoint enforces super_admin authorization", async () => {
  await withSupabaseMocks({
    getAuthContext: async (req) => (req.headers?.role ? {
      profile: { role: req.headers.role },
      admin: {
        from() { return this; },
        select() { return this; },
        order() { return this; },
        limit: async () => ({ data: [{ id: "u1", full_name: "Ada", role: "customer" }], error: null }),
      },
    } : null),
  }, "api/customers.js", async (handler) => {
    const unauth = createResponse();
    await handler({ method: "GET", headers: {} }, unauth);
    assert.equal(unauth.statusCode, 401);

    const cust = createResponse();
    await handler({ method: "GET", headers: { role: "customer" } }, cust);
    assert.equal(cust.statusCode, 403);

    const admin = createResponse();
    await handler({ method: "GET", headers: { role: "super_admin" } }, admin);
    assert.equal(admin.statusCode, 200);
    assert.equal(admin.body.customers.length, 1);
  });
});

test("contact endpoint supports subject and falls back if subject column is absent", async () => {
  const insertedPayloads = [];
  await withSupabaseMocks({
    getAuthContext: async () => null,
    createAdminClient: () => ({
      from: () => ({
        insert: async (payload) => {
          insertedPayloads.push(payload);
          if ("subject" in payload) {
            return { error: { code: "42703", message: "column subject does not exist" } };
          }
          return { error: null };
        },
      }),
    }),
  }, "api/contact.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "POST",
      body: {
        name: "Ada Lovelace",
        phone: "+91 96328 73237",
        email: "ada@example.com",
        subject: "ERP Demo",
        message: "Please schedule a demo.",
      },
    }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(insertedPayloads.length, 2);
    assert.match(insertedPayloads[1].message, /^Subject: ERP Demo/);
  });
});

test("downloads endpoint enforces RBAC, validates files, uploads, generates signed URLs, and deletes", async () => {
  const validId = "550e8400-e29b-41d4-a716-446655440000";
  let uploadedPath = null;
  let removedPaths = [];

  const makeAdmin = ({ status = "active" } = {}) => ({
    storage: {
      listBuckets: async () => ({ data: [{ name: "leoit-downloads" }], error: null }),
      from: () => ({
        upload: async (storagePath) => {
          uploadedPath = storagePath;
          return { error: null };
        },
        createSignedUrl: async (storagePath) => ({
          data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/leoit-downloads/${storagePath}?token=test` },
          error: null,
        }),
        remove: async (paths) => {
          removedPaths.push(...paths);
          return { error: null };
        },
      }),
    },
    rpc: async () => ({ error: null }),
    from() { return this; },
    select() { return this; },
    eq() { return this; },
    order() { return this; },
    limit() { return this; },
    insert(row) { this.inserted = row; return this; },
    update(upd) { this.updated = upd; return this; },
    delete() { return this; },
    maybeSingle: async () => ({
      data: {
        id: validId,
        name: "Brochure",
        storage_path: "documents/test-brochure.pdf",
        file_name: "brochure.pdf",
        status,
        download_count: 2,
      },
      error: null,
    }),
    single: async function () {
      return { data: { id: validId, ...this.inserted, download_count: 0, created_at: new Date().toISOString() }, error: null };
    },
    then(resolve) {
      return Promise.resolve({
        data: [{ id: validId, name: "Brochure", category: "Product Brochures", status: "active", download_count: 2 }],
        error: null,
      }).then(resolve);
    },
  });

  await withSupabaseMocks({
    getAuthContext: async (req) => (req.headers?.role ? { profile: { role: req.headers.role }, admin: makeAdmin() } : null),
    createAdminClient: () => makeAdmin(),
  }, "api/downloads.js", async (handler) => {
    // Public GET
    const pubGet = createResponse();
    await handler({ method: "GET", headers: {}, query: {} }, pubGet);
    assert.equal(pubGet.statusCode, 200);
    assert.equal(pubGet.body.downloads.length, 1);

    // Admin GET all requires super_admin
    const custAll = createResponse();
    await handler({ method: "GET", headers: { role: "customer" }, query: { all: "1" } }, custAll);
    assert.equal(custAll.statusCode, 403);

    const adminAll = createResponse();
    await handler({ method: "GET", headers: { role: "super_admin" }, query: { all: "1" } }, adminAll);
    assert.equal(adminAll.statusCode, 200);
    assert.equal(adminAll.body.stats.totalDownloads, 2);

    // Customer upload rejected 403
    const custUpload = createResponse();
    await handler({ method: "POST", headers: { role: "customer" } }, custUpload);
    assert.equal(custUpload.statusCode, 403);

    // Reject disallowed .exe file
    const badFd = new FormData();
    badFd.append("name", "Malware");
    badFd.append("category", "Software Downloads");
    badFd.append("description", "Invalid");
    badFd.append("file", new File([Buffer.from("MZ")], "app.exe", { type: "application/octet-stream" }));
    const badReq = new Request("http://localhost/api/downloads", { method: "POST", body: badFd });
    const badBuf = Buffer.from(await badReq.arrayBuffer());
    const badUploadRes = createResponse();
    await handler({
      method: "POST",
      headers: { role: "super_admin", "content-type": badReq.headers.get("content-type") },
      body: badBuf,
    }, badUploadRes);
    assert.equal(badUploadRes.statusCode, 400);
    assert.match(badUploadRes.body.error, /Unsupported file type/);

    // Reject spoofed PDF magic bytes
    const spoofFd = new FormData();
    spoofFd.append("name", "Spoofed");
    spoofFd.append("category", "Company Profile");
    spoofFd.append("description", "Invalid bytes");
    spoofFd.append("file", new File([Buffer.from("not a pdf")], "fake.pdf", { type: "application/pdf" }));
    const spoofReq = new Request("http://localhost/api/downloads", { method: "POST", body: spoofFd });
    const spoofRes = createResponse();
    await handler({
      method: "POST",
      headers: { role: "super_admin", "content-type": spoofReq.headers.get("content-type") },
      body: Buffer.from(await spoofReq.arrayBuffer()),
    }, spoofRes);
    assert.equal(spoofRes.statusCode, 400);
    assert.match(spoofRes.body.error, /do not match a valid PDF/);

    // Valid PDF upload
    const okFd = new FormData();
    okFd.append("name", "LeoIT Brochure");
    okFd.append("category", "Company Profile");
    okFd.append("description", "Official company overview");
    okFd.append("file", new File([Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n")], "LeoIT Profile.pdf", { type: "application/pdf" }));
    const okReq = new Request("http://localhost/api/downloads", { method: "POST", body: okFd });
    const okRes = createResponse();
    await handler({
      method: "POST",
      headers: { role: "super_admin", "content-type": okReq.headers.get("content-type") },
      body: Buffer.from(await okReq.arrayBuffer()),
    }, okRes);
    assert.equal(okRes.statusCode, 201);
    assert.match(uploadedPath, /^documents\/[0-9a-f-]+-LeoIT-Profile\.pdf$/);

    // Signed download link
    const dlRes = createResponse();
    await handler({ method: "GET", headers: {}, query: { download: validId, format: "json" } }, dlRes);
    assert.equal(dlRes.statusCode, 200);
    assert.match(dlRes.body.url, /token=test/);

    // Admin DELETE removes DB row and storage file
    const delRes = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { id: validId } }, delRes);
    assert.equal(delRes.statusCode, 200);
    assert.deepEqual(removedPaths, ["documents/test-brochure.pdf"]);
  });

  // Inactive document blocked for non-admin
  await withSupabaseMocks({
    getAuthContext: async () => null,
    createAdminClient: () => makeAdmin({ status: "inactive" }),
  }, "api/downloads.js", async (handler) => {
    const res = createResponse();
    await handler({ method: "GET", headers: {}, query: { download: validId, format: "json" } }, res);
    assert.equal(res.statusCode, 404);
  });
});

test("catalog DELETE enforces super_admin and handles FK constraints", async () => {
  await withSupabaseMocks({
    getAuthContext: async (req) => ({ profile: { role: req.headers.role } }),
    createAdminClient: () => ({
      from() { return this; },
      delete() { return this; },
      eq(col, val) { this.slug = val; return this; },
      select() { return this; },
      maybeSingle: async function () {
        if (this.slug === "referenced-item") return { data: null, error: { code: "23503" } };
        return { data: { slug: this.slug, name: "Temp Item", kind: "product" }, error: null };
      },
    }),
  }, "api/catalog.js", async (handler) => {
    const cust = createResponse();
    await handler({ method: "DELETE", headers: { role: "customer" }, query: { slug: "temp-item" } }, cust);
    assert.equal(cust.statusCode, 403);

    const fkRes = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { slug: "referenced-item" } }, fkRes);
    assert.equal(fkRes.statusCode, 409);

    const okRes = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { slug: "temp-item" } }, okRes);
    assert.equal(okRes.statusCode, 200);
  });
});

test("customers PATCH and DELETE enforce RBAC and self-protection", async () => {
  const adminId = "550e8400-e29b-41d4-a716-446655440001";
  const otherId = "550e8400-e29b-41d4-a716-446655440002";
  let deletedAuthId = null;

  await withSupabaseMocks({
    getAuthContext: async (req) => ({
      user: { id: adminId },
      profile: { role: req.headers.role || "super_admin" },
      admin: {
        auth: {
          admin: {
            listUsers: async () => ({ data: { users: [] } }),
            deleteUser: async (id) => { deletedAuthId = id; return { error: null }; },
          },
        },
        from() { return this; },
        update() { return this; },
        eq() { return this; },
        select() { return this; },
        maybeSingle: async () => ({ data: { id: otherId, full_name: "Updated", role: "customer" }, error: null }),
      },
    }),
  }, "api/customers.js", async (handler) => {
    const selfDemote = createResponse();
    await handler({ method: "PATCH", headers: { role: "super_admin" }, body: { id: adminId, role: "customer" } }, selfDemote);
    assert.equal(selfDemote.statusCode, 400);

    const selfDel = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { id: adminId } }, selfDel);
    assert.equal(selfDel.statusCode, 400);

    const okPatch = createResponse();
    await handler({ method: "PATCH", headers: { role: "super_admin" }, body: { id: otherId, full_name: "Updated" } }, okPatch);
    assert.equal(okPatch.statusCode, 200);

    const okDel = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { id: otherId } }, okDel);
    assert.equal(okDel.statusCode, 200);
    assert.equal(deletedAuthId, otherId);
  });
});

test("enquiries DELETE allows customer to withdraw own new enquiry and admin to delete any", async () => {
  const validId = "550e8400-e29b-41d4-a716-446655440000";
  await withSupabaseMocks({
    getAuthContext: async (req) => ({
      user: { id: "cust-1" },
      profile: { role: req.headers.role },
      admin: {
        from() { return this; },
        delete() { return this; },
        eq() { return this; },
        select() { return this; },
        maybeSingle: async () => ({ data: req.headers.fail ? null : { id: validId }, error: null }),
      },
    }),
  }, "api/enquiries.js", async (handler) => {
    const custOk = createResponse();
    await handler({ method: "DELETE", headers: { role: "customer" }, query: { id: validId } }, custOk);
    assert.equal(custOk.statusCode, 200);

    const custDenied = createResponse();
    await handler({ method: "DELETE", headers: { role: "customer", fail: "1" }, query: { id: validId } }, custDenied);
    assert.equal(custDenied.statusCode, 403);

    const adminOk = createResponse();
    await handler({ method: "DELETE", headers: { role: "super_admin" }, query: { id: validId } }, adminOk);
    assert.equal(adminOk.statusCode, 200);
  });
});

test("admin login page and admin authorization guards behave securely", () => {
  const rootDir = path.resolve(__dirname, "..");
  const adminLoginHtml = fs.readFileSync(path.join(rootDir, "public", "admin-login.html"), "utf8");
  const adminHtml = fs.readFileSync(path.join(rootDir, "public", "admin.html"), "utf8");
  const accountJs = fs.readFileSync(path.join(rootDir, "public", "account.js"), "utf8");

  assert.match(adminLoginHtml, /Secure Admin Login/);
  assert.match(adminLoginHtml, /data-admin-login-form/);
  assert.match(adminLoginHtml, /You do not have administrator permissions\./);
  assert.match(adminHtml, /\/admin-login\.html/);
  assert.match(adminHtml, /You do not have administrator permissions\./);
  assert.match(accountJs, /initializeAdminLogin\(\)/);
  assert.match(accountJs, /window\.location\.replace\("\/admin-login\.html"\)/);
});

test("role update in customers API logs audit event", async () => {
  const adminId = "550e8400-e29b-41d4-a716-446655440001";
  const targetId = "550e8400-e29b-41d4-a716-446655440002";
  const auditEntries = [];

  await withSupabaseMocks({
    getAuthContext: async () => ({
      user: { id: adminId },
      profile: { role: "super_admin" },
      admin: {
        from(table) {
          this.table = table;
          return this;
        },
        select() { return this; },
        eq() { return this; },
        update(upd) { this.updatedRole = upd.role; return this; },
        async insert(row) {
          auditEntries.push({ table: this.table, row });
          return { error: null };
        },
        maybeSingle: async function () {
          if (this.updatedRole) {
            return { data: { id: targetId, role: this.updatedRole, full_name: "Ada" }, error: null };
          }
          return { data: { id: targetId, role: "customer", full_name: "Ada" }, error: null };
        },
      },
    }),
  }, "api/customers.js", async (handler) => {
    const res = createResponse();
    await handler({
      method: "PATCH",
      headers: {},
      body: { id: targetId, role: "super_admin" },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(auditEntries.length, 1);
    assert.equal(auditEntries[0].row.action, "role_updated");
    assert.equal(auditEntries[0].row.previous_role, "customer");
  });
});

test("design system tokens, session UX fix, sorting, and workspace headers are present", () => {
  const rootDir = path.resolve(__dirname, "..");
  const css = fs.readFileSync(path.join(rootDir, "public", "style.css"), "utf8");
  const loginHtml = fs.readFileSync(path.join(rootDir, "public", "login.html"), "utf8");
  const productsHtml = fs.readFileSync(path.join(rootDir, "public", "products.html"), "utf8");
  const adminHtml = fs.readFileSync(path.join(rootDir, "public", "admin.html"), "utf8");
  const portalHtml = fs.readFileSync(path.join(rootDir, "public", "portal.html"), "utf8");
  const accountJs = fs.readFileSync(path.join(rootDir, "public", "account.js"), "utf8");

  assert.match(css, /#101C3F/);
  assert.match(css, /#F5F7FF/);
  assert.match(css, /--gradient-6:/);
  assert.match(css, /\.workspace-banner/);
  assert.match(css, /\.dashboard-topbar/);
  assert.match(loginHtml, /data-login-guest-view/);
  assert.match(productsHtml, /data-product-sort/);
  assert.match(adminHtml, /data-admin-overview-charts/);
  assert.match(portalHtml, /data-dashboard-breadcrumb/);
  assert.match(accountJs, /function renderOverviewCharts/);
  assert.match(accountJs, /guestView\.hidden = true/);
});

test("QA regression fixes: safe JSON parsing, admin avatar refresh, security headers, and favicon", () => {
  const rootDir = path.resolve(__dirname, "..");
  const scriptJs = fs.readFileSync(path.join(rootDir, "public", "script.js"), "utf8");
  const accountJs = fs.readFileSync(path.join(rootDir, "public", "account.js"), "utf8");
  const serverJs = fs.readFileSync(path.join(rootDir, "scripts", "dev-server.js"), "utf8");
  const vercelJson = fs.readFileSync(path.join(rootDir, "vercel.json"), "utf8");

  assert.match(scriptJs, /unreadable response\. Please try again\./);
  assert.match(accountJs, /unreadable response\. Please try again\./);
  assert.match(accountJs, /adminAvatar\.textContent = result\.profile\.full_name/);
  assert.match(serverJs, /Permissions-Policy/);
  assert.match(serverJs, /Strict-Transport-Security/);
  assert.match(serverJs, /pathname === "\/favicon\.ico"/);
  assert.match(serverJs, /url = new URL/);
  assert.match(vercelJson, /Permissions-Policy/);
});

test("catalog API supports features, image_url validation, slug rename, and safe archival", async () => {
  let capturedInsert = null;
  let capturedUpdate = null;

  await withSupabaseMocks({
    getAuthContext: async () => ({ profile: { role: "super_admin" } }),
    createAdminClient: () => ({
      from() { return this; },
      insert(row) { capturedInsert = row; return this; },
      update(upd) { capturedUpdate = upd; return this; },
      delete() { return this; },
      eq(col, val) { this.lastEq = [col, val]; return this; },
      select() { return this; },
      single: async function () {
        return { data: { ...capturedInsert }, error: null };
      },
      maybeSingle: async function () {
        if (this.lastEq && this.lastEq[1] === "linked-item" && !capturedUpdate) {
          return { data: null, error: { code: "23503" } };
        }
        return { data: { slug: capturedUpdate?.slug || "svc-demo", kind: "service", name: "Svc Demo", is_active: capturedUpdate?.is_active ?? true }, error: null };
      },
    }),
  }, "api/catalog.js", async (handler) => {
    // Reject javascript: image URL
    const badImg = createResponse();
    await handler({
      method: "POST",
      body: {
        slug: "bad-img-prod",
        name: "Bad Img",
        kind: "product",
        category: "Web",
        description: "Test",
        image_url: "javascript:alert(1)",
      },
    }, badImg);
    assert.equal(badImg.statusCode, 400);

    // Create service with features + image_url
    const svcRes = createResponse();
    await handler({
      method: "POST",
      body: {
        slug: "qa-svc",
        name: "QA Service",
        kind: "service",
        category: "Quality",
        short_description: "Short summary",
        description: "Full description",
        features: ["Feature A", "Feature B"],
        image_url: "https://example.com/service.png",
        price_amount: 999,
      },
    }, svcRes);
    assert.equal(svcRes.statusCode, 201);
    assert.equal(capturedInsert.price_amount, null);
    assert.deepEqual(capturedInsert.features, ["Feature A", "Feature B"]);

    // Rename slug via original_slug
    const renameRes = createResponse();
    await handler({
      method: "PATCH",
      body: { original_slug: "qa-svc", slug: "qa-svc-renamed", name: "QA Service v2" },
    }, renameRes);
    assert.equal(renameRes.statusCode, 200);
    assert.equal(capturedUpdate.slug, "qa-svc-renamed");

    // Archive via DELETE ?archive=1
    const archRes = createResponse();
    await handler({ method: "DELETE", query: { slug: "qa-svc-renamed", archive: "1" } }, archRes);
    assert.equal(archRes.statusCode, 200);
    assert.equal(archRes.body.archived, true);
    assert.equal(capturedUpdate.is_active, false);

    // FK delete returns 409 with canArchive: true
    capturedUpdate = null;
    const fkRes = createResponse();
    await handler({ method: "DELETE", query: { slug: "linked-item" } }, fkRes);
    assert.equal(fkRes.statusCode, 409);
    assert.equal(fkRes.body.canArchive, true);
  });
});

test("Product and Service Management forms start hidden with collapsible buttons and full modals", () => {
  const rootDir = path.resolve(__dirname, "..");
  const adminHtml = fs.readFileSync(path.join(rootDir, "public", "admin.html"), "utf8");
  const servicesHtml = fs.readFileSync(path.join(rootDir, "public", "services.html"), "utf8");
  const accountJs = fs.readFileSync(path.join(rootDir, "public", "account.js"), "utf8");

  assert.match(adminHtml, /data-create-product-card hidden/);
  assert.match(adminHtml, /data-toggle-create-product[^>]*>\+ Add New Product</);
  assert.match(adminHtml, /data-create-service-card hidden/);
  assert.match(adminHtml, /data-toggle-create-service[^>]*>\+ Add New Service</);
  assert.match(adminHtml, /data-admin-prod-category/);
  assert.match(adminHtml, /data-admin-svc-category/);
  assert.match(adminHtml, /data-admin-services-pagination/);
  assert.match(adminHtml, /id="admin-edit-product-modal"/);
  assert.match(adminHtml, /Update Product/);
  assert.match(adminHtml, /id="admin-edit-service-modal"/);
  assert.match(adminHtml, /Update Service/);
  assert.match(servicesHtml, /data-service-search/);
  assert.match(servicesHtml, /data-service-category-select/);
  assert.match(servicesHtml, /id="service-detail-modal"/);
  const productsHtml = fs.readFileSync(path.join(rootDir, "public", "products.html"), "utf8");
  assert.match(productsHtml, /data-detail-image/);
  assert.match(accountJs, /archiveCatalogItem/);
  assert.match(accountJs, /openServiceDetailModal/);
  assert.equal((adminHtml.match(/<form\b/g) || []).length, (adminHtml.match(/<\/form>/g) || []).length);
});
