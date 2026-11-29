import api from './api';

const analyticsService = {
  async getWeeklySummary(params = {}) {
    const response = await api.get('/analytics/weekly', { params });
    return response.data?.data || response.data;
  },

  async getMonthlySummary(params = {}) {
    const response = await api.get('/analytics/monthly', { params });
    return response.data?.data || response.data;
  },

  async getDashboardSummary() {
    const response = await api.get('/analytics/summary');
    return response.data?.data || response.data;
  },

  async getEarningsChart(params = {}) {
    const response = await api.get('/analytics/earnings-chart', { params });
    return response.data?.data || response.data;
  },
};

export default analyticsService;
