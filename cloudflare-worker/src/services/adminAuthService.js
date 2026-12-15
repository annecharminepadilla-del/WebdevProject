const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const FETCH_TIMEOUT_MS = 6_000;

function toBase64Url(bytes) {
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function getHmacKey(env) {
  const secret = env?.ADMIN_TOKEN_SECRET;
  if (!secret) {
    throw new Error("ADMIN_TOKEN_SECRET_MISSING");
  }
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signPayload(payload, env) {
  const key = await getHmacKey(env);
  const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(encoded));
  return `${encoded}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySignedPayload(token, env) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [encoded, sigPart] = token.split(".");
  if (!encoded || !sigPart) return null;

  try {
    const key = await getHmacKey(env);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sigPart),
      new TextEncoder().encode(encoded)
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(encoded)));
    if (!payload || (payload.exp && Date.now() > payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function issueAdminToken(env, { identifier, passwordHash }) {
  if (!env?.ADMIN_TOKEN_SECRET) {
    return {
      ok: false,
      status: 500,
      error: "Server configuration error: ADMIN_TOKEN_SECRET is not configured.",
    };
  }
  const idClean = String(identifier || "").trim().toLowerCase();
  const hashClean = String(passwordHash || "").trim().toLowerCase();
  if (!idClean || !hashClean) {
    return { ok: false, status: 400, error: "Credentials are required." };
  }

  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  const users = await fetchJson(`${baseUrl}/users`);
  if (!Array.isArray(users)) {
    return { ok: false, status: 503, error: "User directory is unavailable." };
  }

  const user = users.find(
    (u) =>
      u &&
      (u.email?.toLowerCase() === idClean || (u.username && u.username.toLowerCase() === idClean))
  );

  if (!user || String(user.passwordHash || "").toLowerCase() !== hashClean) {
    return { ok: false, status: 401, error: "Invalid administrator credentials." };
  }

  if (user.status === "inactive" || user.role !== "admin") {
    return { ok: false, status: 403, error: "Administrator role required." };
  }

  const token = await signPayload(
    {
      sub: String(user.id),
      role: "admin",
      permissions: ["analytics:read", "customers:read", "orders:read", "inventory:write"],
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
    },
    env
  );

  return {
    ok: true,
    token,
    admin: { id: String(user.id), fullName: user.fullName || "Administrator" },
  };
}

export async function verifyAdminRequest(request, env) {
  if (!env?.ADMIN_TOKEN_SECRET) {
    return {
      ok: false,
      status: 500,
      error: "Server configuration error: ADMIN_TOKEN_SECRET is not configured.",
    };
  }
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Administrator authentication required." };
  }

  const token = authHeader.slice(7).trim();
  const payload = await verifySignedPayload(token, env);
  if (!payload || payload.role !== "admin" || !payload.sub) {
    return { ok: false, status: 401, error: "Invalid or expired administrator session." };
  }

  const baseUrl = String(env?.PRODUCT_API_URL || "").replace(/\/+$/, "");
  const user = await fetchJson(`${baseUrl}/users/${encodeURIComponent(payload.sub)}`);
  if (!user || user.role !== "admin" || user.status === "inactive") {
    return { ok: false, status: 403, error: "Administrator authorization denied." };
  }

  return {
    ok: true,
    admin: {
      id: String(user.id),
      fullName: user.fullName || "Administrator",
      permissions: payload.permissions || [],
    },
  };
}
