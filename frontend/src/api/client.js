const rawBase = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
const BASE = /^https?:\/\//i.test(rawBase) ? rawBase : `https://${rawBase}`;

export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function getToken() {
  return localStorage.getItem("onestory_token");
}

export function clearSession() {
  localStorage.removeItem("onestory_token");
  localStorage.removeItem("onestory_user_id");
  localStorage.removeItem("onestory_role");
}

function extractDetail(payload) {
  if (!payload) return null;
  if (typeof payload.detail === "string") return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((d) => (typeof d === "string" ? d : `${(d.loc || []).join(".")}: ${d.msg}`))
      .join("; ");
  }
  if (payload.message) return payload.message;
  return null;
}

async function request(path, { method = "GET", body, headers = {}, raw = false } = {}) {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const finalHeaders = { ...headers };
  if (body && !isForm) finalHeaders["Content-Type"] = "application/json";
  const token = getToken();
  if (token) finalHeaders["Authorization"] = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: finalHeaders,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      "Cannot reach the backend. Is it running on " + BASE + "?",
      0,
      null,
    );
  }

  if (response.status === 401) {
    clearSession();
    if (!path.startsWith("/auth/")) {
      window.location.href = "/login";
    }
  }

  if (response.status === 204) return null;

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const detail = extractDetail(payload);
    throw new ApiError(detail || `Request failed (${response.status})`, response.status, detail);
  }

  if (raw) return payload;
  return payload;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: "POST", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  postForm: (path, formData) => request(path, { method: "POST", body: formData }),
  raw: (path, opts) => request(path, { ...opts, raw: true }),
};

export const baseUrl = BASE;
export { getToken };
