import { API_BASE_URL } from "../config/api.js";

export class ApiError extends Error {
  constructor(message, { status = 0, isNetworkError = false, details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
    this.details = details;
  }
}

export async function apiRequest(endpoint, { method = "GET", body, headers = {} } = {}) {
  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;
  const init = {
    method,
    cache: "no-store",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    throw new ApiError(
      `Unable to reach the Trendora API server at ${API_BASE_URL}. Please ensure JSON Server is running (npm run server).`,
      { status: 0, isNetworkError: true, details: err?.message }
    );
  }

  const contentType = response.headers?.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : await response.text().catch(() => null);

  if (!response.ok) {
    const msg =
      (data && typeof data === "object" && data.message) ||
      `API request failed with status ${response.status}.`;
    throw new ApiError(msg, { status: response.status, details: data });
  }

  return data;
}

export const api = {
  get: (endpoint) => apiRequest(endpoint, { method: "GET" }),
  post: (endpoint, body) => apiRequest(endpoint, { method: "POST", body }),
  patch: (endpoint, body) => apiRequest(endpoint, { method: "PATCH", body }),
  put: (endpoint, body) => apiRequest(endpoint, { method: "PUT", body }),
  delete: (endpoint) => apiRequest(endpoint, { method: "DELETE" }),
};
