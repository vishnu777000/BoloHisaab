import api from './api';

const employerService = {
  async getEmployers() {
    const response = await api.get('/employers');
    return response.data?.data || response.data;
  },

  async createEmployer(data) {
    const response = await api.post('/employers', data);
    return response.data?.data || response.data;
  },

  async updateEmployer(id, data) {
    const response = await api.put(`/employers/${id}`, data);
    return response.data?.data || response.data;
  },

  async deleteEmployer(id) {
    const response = await api.delete(`/employers/${id}`);
    return response.data?.data || response.data;
  },
};

export default employerService;
