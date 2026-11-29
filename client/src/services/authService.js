import api from './api';

const authService = {
  async login(phone, password) {
    const response = await api.post('/auth/login', { phone, password });
    return response.data?.data || response.data;
  },

  async register(data) {
    const response = await api.post('/auth/register', data);
    return response.data?.data || response.data;
  },

  async demoLogin() {
    const response = await api.post('/auth/demo');
    return response.data?.data || response.data;
  },

  async resetDemo() {
    const response = await api.post('/demo/reset');
    return response.data;
  },

  async getProfile() {
    const response = await api.get('/users/profile');
    return response.data?.data || response.data;
  },

  async updateProfile(data) {
    const response = await api.put('/users/profile', data);
    return response.data?.data || response.data;
  },

  async updateLanguage(preferred_language) {
    const response = await api.put('/users/language', { preferred_language });
    return response.data?.data || response.data;
  },

  async logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    localStorage.removeItem('bh_token');
    localStorage.removeItem('bh_user');
  },

  getToken() {
    return localStorage.getItem('bh_token');
  },

  getUser() {
    const user = localStorage.getItem('bh_user');
    return user ? JSON.parse(user) : null;
  },

  setAuth(token, user) {
    localStorage.setItem('bh_token', token);
    localStorage.setItem('bh_user', JSON.stringify(user));
  },

  isAuthenticated() {
    return !!localStorage.getItem('bh_token');
  },
};

export default authService;
