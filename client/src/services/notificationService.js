import api from './api';

const notificationService = {
  async getNotifications(params = {}) {
    const response = await api.get('/notifications', { params });
    return response.data?.data || response.data;
  },

  async markAsRead(id) {
    const response = await api.put(`/notifications/${id}/read`);
    return response.data?.data || response.data;
  },

  async markAllAsRead() {
    const response = await api.put('/notifications/read-all');
    return response.data?.data || response.data;
  },
};

export default notificationService;
