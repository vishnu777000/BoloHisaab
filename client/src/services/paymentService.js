import api from './api';

const paymentService = {
  async getPayments(params = {}) {
    const response = await api.get('/payments', { params });
    return response.data?.data || response.data;
  },

  async getPayment(id) {
    const response = await api.get(`/payments/${id}`);
    return response.data?.data || response.data;
  },

  async createPayment(data) {
    const response = await api.post('/payments', data);
    return response.data?.data || response.data;
  },

  async updatePayment(id, data) {
    const response = await api.put(`/payments/${id}`, data);
    return response.data?.data || response.data;
  },

  async deletePayment(id) {
    const response = await api.delete(`/payments/${id}`);
    return response.data?.data || response.data;
  },
};

export default paymentService;
