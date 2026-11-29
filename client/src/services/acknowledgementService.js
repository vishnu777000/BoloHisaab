import api from './api';

const acknowledgementService = {
  async getAcknowledgements(params = {}) {
    const response = await api.get('/acknowledgements', { params });
    return response.data?.data || response.data;
  },

  async createAcknowledgement(data) {
    const response = await api.post('/acknowledgements', data);
    return response.data?.data || response.data;
  },

  async updateAcknowledgement(id, data) {
    const response = await api.put(`/acknowledgements/${id}`, data);
    return response.data?.data || response.data;
  },
};

export default acknowledgementService;
