import { api } from "../utils/apiClient.js";
import { CHATBOT_API_URL } from "../config/api.js";
import { routes } from "../utils/routes.js";

const SESSION_KEY = "trendora_session";

function readSessionStorage() {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSessionStorage(value) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (value === null) sessionStorage.removeItem(SESSION_KEY);
    else sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

export async function hashPassword(password) {
  const bytes = new TextEncoder().encode(String(password || ""));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password, passwordHash, ...safe } = user;
  return safe;
}

export function getSession() {
  const session = readSessionStorage();
  if (!session || !session.userId || !session.role) return null;
  return session;
}

export function isAuthenticated() {
  return Boolean(getSession());
}

export function isAdmin() {
  return getSession()?.role === "admin";
}

function createSession(user, adminAiToken = null) {
  const session = {
    userId: user.id,
    fullName: user.fullName,
    username: user.username || "",
    email: user.email,
    contactNumber: user.contactNumber || "",
    role: user.role,
    loggedInAt: new Date().toISOString(),
    ...(adminAiToken ? { adminAiToken } : {}),
  };
  writeSessionStorage(session);
  return session;
}

export function getAdminAiToken() {
  return getSession()?.adminAiToken || "";
}

async function fetchAdminAiToken(identifier, passwordHash) {
  try {
    const res = await fetch(`${CHATBOT_API_URL}/api/admin/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, passwordHash }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.success && data?.token ? data.token : null;
  } catch {
    return null;
  }
}

export async function getUsers() {
  const users = await api.get("/users");
  return Array.isArray(users) ? users.map(sanitizeUser) : [];
}

export async function getCustomers() {
  const users = await getUsers();
  return users.filter((u) => u.role === "customer");
}

export async function getCurrentUser() {
  const session = getSession();
  if (!session) return null;
  try {
    const user = await api.get(`/users/${encodeURIComponent(session.userId)}`);
    return sanitizeUser(user) || session;
  } catch {
    return session;
  }
}

export async function registerCustomer({
  fullName,
  email,
  username = "",
  password,
  confirmPassword,
  contactNumber = "",
}) {
  const cleanName = String(fullName || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanUsername = String(username || "").trim();
  const cleanPhone = String(contactNumber || "").trim();
  const pwd = String(password || "");
  const confirm = String(confirmPassword || "");

  if (!cleanName) return { ok: false, error: "Full name is required." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (pwd.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }
  if (pwd !== confirm) {
    return { ok: false, error: "Passwords do not match." };
  }

  const users = await api.get("/users");
  if (users.some((u) => u.email?.toLowerCase() === cleanEmail)) {
    return { ok: false, error: "An account with this email already exists." };
  }
  if (cleanUsername && users.some((u) => u.username?.toLowerCase() === cleanUsername.toLowerCase())) {
    return { ok: false, error: "This username is already taken." };
  }

  const passwordHash = await hashPassword(pwd);
  const newUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fullName: cleanName,
    username: cleanUsername || cleanEmail.split("@")[0],
    email: cleanEmail,
    passwordHash,
    contactNumber: cleanPhone,
    role: "customer",
    status: "active",
    createdAt: new Date().toISOString(),
  };

  const created = await api.post("/users", newUser);
  const session = createSession(created);
  return { ok: true, user: sanitizeUser(created), session };
}

export async function login(identifier, password, { requiredRole = null } = {}) {
  const idClean = String(identifier || "").trim().toLowerCase();
  const pwd = String(password || "");

  if (!idClean || !pwd) {
    return { ok: false, error: "Email and password are required." };
  }

  const users = await api.get("/users");
  const user = users.find(
    (u) => u.email?.toLowerCase() === idClean || (u.username && u.username.toLowerCase() === idClean)
  );

  if (!user) {
    return { ok: false, error: "Invalid email or password." };
  }

  const candidateHash = await hashPassword(pwd);
  if (user.passwordHash !== candidateHash) {
    return { ok: false, error: "Invalid email or password." };
  }

  if (user.status === "inactive") {
    return { ok: false, error: "This account is currently inactive." };
  }

  if (requiredRole && user.role !== requiredRole) {
    return {
      ok: false,
      error:
        requiredRole === "admin"
          ? "Access denied. This account does not have Administrator permissions."
          : "This is an administrator account. Please switch to Admin Sign In.",
    };
  }

  let adminAiToken = null;
  if (user.role === "admin") {
    adminAiToken = await fetchAdminAiToken(user.email, candidateHash);
  }

  const session = createSession(user, adminAiToken);
  return { ok: true, user: sanitizeUser(user), session };
}

export function logout() {
  writeSessionStorage(null);
}

export function requireAdmin() {
  const session = getSession();
  if (!session) {
    if (typeof location !== "undefined") location.replace(routes.adminLogin());
    return null;
  }
  if (session.role !== "admin") {
    if (typeof location !== "undefined") location.replace(routes.home());
    return null;
  }
  return session;
}

export function requireCustomer() {
  const session = getSession();
  if (!session) {
    if (typeof location !== "undefined") {
      location.replace(routes.login({ redirect: location.href }));
    }
    return null;
  }
  if (session.role !== "customer") {
    if (typeof location !== "undefined") {
      location.replace(routes.adminDashboard());
    }
    return null;
  }
  return session;
}
