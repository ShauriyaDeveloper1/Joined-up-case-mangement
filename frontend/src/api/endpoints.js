import { api } from "./client";

/* ------------------------------- Auth ------------------------------- */
export const auth = {
  register: (payload) => api.post("/auth/register", payload),
  login: (email, password) => api.post("/auth/login", { email, password }),
  me: () => api.get("/auth/me"),
};

/* ------------------------------- Users ------------------------------ */
export const users = {
  list: ({ role, department_id } = {}) => {
    const params = new URLSearchParams();
    if (role) params.set("role", role);
    if (department_id) params.set("department_id", department_id);
    const qs = params.toString();
    return api.get(`/users${qs ? `?${qs}` : ""}`);
  },
};

/* ------------------------------- Cases ------------------------------ */
export const cases = {
  list: () => api.get("/cases"),
  get: (id) => api.get(`/cases/${id}`),
  create: (payload) => api.post("/cases", payload),
  update: (id, payload) => api.patch(`/cases/${id}`, payload),
  assign: (id, payload) => api.post(`/cases/${id}/assign`, payload),
  close: (id, payload) => api.post(`/cases/${id}/close`, payload),
  timeline: (id) => api.get(`/cases/${id}/timeline`),
  addNote: (id, payload) => api.post(`/cases/${id}/timeline`, payload),
  checkIn: (id, payload) => api.post(`/cases/${id}/check-in`, payload),
  routeTeams: (id) => api.get(`/cases/${id}/route-teams`),
};

/* ------------------------------- Story ------------------------------ */
export const story = {
  list: (caseId) => api.get(`/cases/${caseId}/story`),
  upload: (caseId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return api.postForm(`/cases/${caseId}/story`, fd);
  },
  submitText: (caseId, payload) => api.post(`/cases/${caseId}/story/text`, payload),
  transcribe: (caseId, payload) => api.post(`/cases/${caseId}/transcribe`, payload || {}),
  transcript: (caseId) => api.get(`/cases/${caseId}/transcript`),
  generateSummary: (caseId, payload) =>
    api.post(`/cases/${caseId}/summary/generate`, payload || {}),
  summary: (caseId) => api.get(`/cases/${caseId}/summary`),
  approveSummary: (caseId, payload) => api.post(`/cases/${caseId}/summary/approve`, payload),
};

/* ------------------------------ Consent ----------------------------- */
export const consent = {
  list: (caseId) => api.get(`/cases/${caseId}/consent`),
  create: (caseId, payload) => api.post(`/cases/${caseId}/consent`, payload),
  update: (caseId, consentId, payload) =>
    api.patch(`/cases/${caseId}/consent/${consentId}`, payload),
  accessLog: (caseId) => api.get(`/cases/${caseId}/access-log`),
};

/* ------------------------------ Handoffs ---------------------------- */
export const handoffs = {
  list: (caseId) => api.get(`/cases/${caseId}/handoffs`),
  create: (caseId, payload) => api.post(`/cases/${caseId}/handoffs`, payload),
  confirmSlot: (id, confirmed = true) =>
    api.post(`/handoffs/${id}/confirm-slot`, { confirmed }),
  accept: (id) => api.post(`/handoffs/${id}/accept`),
  reject: (id, reason) => api.post(`/handoffs/${id}/reject`, { reason }),
};

/* ------------------------------- Swarm ------------------------------ */
export const swarm = {
  get: (caseId) => api.get(`/cases/${caseId}/swarm`),
  create: (caseId, payload) => api.post(`/cases/${caseId}/swarm`, payload || {}),
  addMember: (swarmId, payload) => api.post(`/swarms/${swarmId}/members`, payload),
  createTask: (swarmId, payload) => api.post(`/swarms/${swarmId}/tasks`, payload),
  updateTask: (swarmId, taskId, payload) =>
    api.patch(`/swarms/${swarmId}/tasks/${taskId}`, payload),
  close: (swarmId, payload) => api.post(`/swarms/${swarmId}/close`, payload || {}),
};

/* ----------------------------- Workflows ---------------------------- */
export const workflows = {
  progress: (caseId) => api.get(`/cases/${caseId}/progress`),
  notifications: () => api.get("/notifications"),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  crisisFlags: (caseId) => api.get(`/cases/${caseId}/crisis-flags`),
  reviewCrisisFlag: (flagId, payload) => api.post(`/crisis-flags/${flagId}/review`, payload),
  departments: () => api.get("/departments"),
  availability: (departmentId) => api.get(`/departments/${departmentId}/availability`),
  createAppointment: (payload) => api.post("/appointments", payload),
  runEscalations: () => api.post("/system/run-escalations"),
};

export const isNotFound = (err) => err && err.status === 404;
