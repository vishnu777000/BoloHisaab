import api from './api';

const advanceService = {
  async getAdvances(params = {}) {
    const response = await api.get('/advances', { params });
    return response.data?.data || response.data;
  },

  async createAdvance(data) {
    const response = await api.post('/advances', data);
    return response.data?.data || response.data;
  },

  async updateAdvance(id, data) {
    const response = await api.put(`/advances/${id}`, data);
    return response.data?.data || response.data;
  },
};

export default advanceService;
