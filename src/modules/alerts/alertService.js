import { apiClient } from '../../services/apiClient';

export const alertService = {
  triggerManualSos(payload, audioAttachment) {
    if (audioAttachment) {
      const formData = new FormData();
      formData.append('payload', JSON.stringify(payload));
      formData.append('audio', audioAttachment);
      return apiClient.postForm('/alerts/manual-sos', formData);
    }

    return apiClient.post('/alerts/manual-sos', payload);
  },

  triggerMlEscalation(payload) {
    return apiClient.post('/alerts/ml-escalation', payload);
  },

  sendUserResponse(alertId, response) {
    return apiClient.post(`/alerts/${alertId}/user-response`, { response });
  },

  streamLocation(alertId, points) {
    return apiClient.post(`/alerts/${alertId}/location-stream`, { points });
  },

  getAlertHistory() {
    return apiClient.get('/alerts/history');
  },
};
