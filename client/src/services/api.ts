import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// ─── Auth ───
export const authApi = {
  register: (data: { email: string; password: string; fullName: string }) => api.post('/auth/register', data),
  login: (data: { email: string; password: string }) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updateSettings: (data: any) => api.put('/auth/settings', data),
};

// ─── Profile ───
export const profileApi = {
  get: () => api.get('/profile'),
  uploadCV: (file: File) => {
    const form = new FormData();
    form.append('cv', file);
    return api.post('/profile/upload-cv', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  update: (data: any) => api.put('/profile', data),
  updatePreferences: (data: any) => api.put('/profile/preferences', data),
  addSkill: (skill: any) => api.post('/profile/skills', skill),
  removeSkill: (name: string) => api.delete(`/profile/skills/${encodeURIComponent(name)}`),
};

// ─── CVs ───
export const cvApi = {
  list: () => api.get('/cvs'),
  get: (id: string) => api.get(`/cvs/${id}`),
  createMaster: () => api.post('/cvs/master'),
  createJobSpecific: (data: { masterCvId: string; job: any }) => api.post('/cvs/job-specific', data),
  update: (id: string, data: any) => api.put(`/cvs/${id}`, data),
  updateFromPrompt: (id: string, instructions: string) => api.post(`/cvs/${id}/prompt`, { instructions }),
  validate: (id: string, keywords?: string[]) => api.post(`/cvs/${id}/validate`, { keywords }),
  downloadPDF: (id: string) => api.get(`/cvs/${id}/pdf`, { responseType: 'blob' }),
  previewHTML: (id: string) => api.get(`/cvs/${id}/preview`, { responseType: 'text' }),
};

// ─── Jobs ───
export const jobApi = {
  list: (params?: any) => api.get('/jobs', { params }),
  get: (id: string) => api.get(`/jobs/${id}`),
  addFromUrl: (url: string) => api.post('/jobs/from-url', { url }),
  addFromText: (text: string, sourceUrl?: string) => api.post('/jobs/from-text', { text, sourceUrl }),
  discover: () => api.post('/jobs/discover'),
  delete: (id: string) => api.delete(`/jobs/${id}`),
};

// ─── Applications ───
export const applicationApi = {
  list: (params?: any) => api.get('/applications', { params }),
  get: (id: string) => api.get(`/applications/${id}`),
  createBatch: (data: { jobIds: string[]; mode: string; generateCoverLetters?: boolean; optimizeCVs?: boolean }) =>
    api.post('/applications/batch', data),
  getBatchStatus: (batchId: string) => api.get(`/applications/batch/${batchId}`),
  recordResponse: (id: string, emailText: string) => api.post(`/applications/${id}/response`, { emailText }),
  updateResponse: (id: string, data: any) => api.put(`/applications/${id}/response`, data),
  getInterviewPrep: (id: string) => api.get(`/applications/${id}/interview-prep`),
  getDashboard: () => api.get('/applications/dashboard'),
  runAutoPipeline: () => api.post('/applications/auto-pipeline'),
};

// ─── Chat ───
export const chatApi = {
  listSessions: () => api.get('/chat/sessions'),
  createSession: (data: { contextType: string; cvId?: string; jobId?: string }) => api.post('/chat/sessions', data),
  getSession: (id: string) => api.get(`/chat/sessions/${id}`),
  sendMessage: (sessionId: string, message: string) => api.post(`/chat/sessions/${sessionId}/messages`, { message }),
};

export default api;
