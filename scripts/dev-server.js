const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const envPath = path.join(rootDir, ".env.local");

if (fs.existsSync(envPath)) {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  } else {
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

const publicDir = path.join(rootDir, "public");
const apiDir = path.join(rootDir, "api");
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const MAX_BODY_BYTES = 5 * 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        const err = new Error("Payload too large");
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) return resolve(undefined);
      const buffer = Buffer.concat(chunks);
      const contentType = String(req.headers["content-type"] || "");
      if (contentType.includes("multipart/form-data")) {
        return resolve(buffer);
      }
      const raw = buffer.toString("utf8");
      if (contentType.includes("application/json")) {
        try {
          return resolve(JSON.parse(raw));
        } catch {
          return resolve(raw);
        }
      }
      return resolve(raw);
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function resolveApiHandler(pathname) {
  const rel = pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
  if (!rel || rel.startsWith("_lib")) return null;
  const candidate = path.resolve(apiDir, `${rel}.js`);
  if (!candidate.startsWith(apiDir + path.sep)) return null;
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return null;
  return require(candidate);
}

function resolveStaticFile(pathname) {
  const normalized = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(normalized).replace(/^(\.\.[/\\])+/, "");
  const candidates = [path.join(publicDir, safePath)];
  if (!path.extname(safePath)) {
    candidates.push(path.join(publicDir, `${safePath}.html`));
  }

  for (const candidate of candidates) {
    if (!candidate.startsWith(publicDir + path.sep)) continue;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  if (protoHeader === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  let url;
  let pathname;
  try {
    url = new URL(req.url || "/", `http://${req.headers.host || `localhost:${port}`}`);
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Bad Request");
    return;
  }

  if (pathname === "/favicon.ico") {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (pathname.startsWith("/api/")) {
    const handler = resolveApiHandler(pathname);
    if (!handler) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "API route not found." }));
      return;
    }

    req.query = Object.fromEntries(url.searchParams.entries());
    try {
      req.body = await readBody(req);
    } catch (error) {
      const status = error && error.statusCode === 413 ? 413 : 400;
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: status === 413 ? "Request body too large." : "Invalid request body." }));
      return;
    }
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };

    try {
      await handler(req, res);
    } catch (error) {
      console.error("Unhandled API error:", error instanceof Error ? error.message : "Unknown error");
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "Internal server error." }));
      }
    }
    return;
  }

  const filePath = resolveStaticFile(pathname);
  if (!filePath) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
  res.setHeader("Cache-Control", ext === ".html" ? "no-cache" : "public, max-age=3600");
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, host, () => {
  const displayHost = host === "0.0.0.0" ? "localhost" : host;
  console.log(`LeoIT Digital web app listening at http://${displayHost}:${port}`);
});
