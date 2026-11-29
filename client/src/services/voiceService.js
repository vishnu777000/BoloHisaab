import api from './api';

const voiceService = {
  async processTranscript(transcript, language = 'en') {
    const response = await api.post('/voice/process', { text: transcript, language });
    return response.data?.data || response.data;
  },

  async getSessions(params = {}) {
    const response = await api.get('/voice/sessions', { params });
    return response.data?.data || response.data;
  },
};

export default voiceService;
