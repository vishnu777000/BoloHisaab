import api from './api';

const workService = {
  async getEntries(params = {}) {
    const response = await api.get('/work-entries', { params });
    return response.data?.data || response.data;
  },

  async getEntry(id) {
    const response = await api.get(`/work-entries/${id}`);
    return response.data?.data || response.data;
  },

  async createEntry(data) {
    const response = await api.post('/work-entries', data);
    return response.data?.data || response.data;
  },

  async updateEntry(id, data) {
    const response = await api.put(`/work-entries/${id}`, data);
    return response.data?.data || response.data;
  },

  async deleteEntry(id) {
    const response = await api.delete(`/work-entries/${id}`);
    return response.data?.data || response.data;
  },
};

export default workService;
