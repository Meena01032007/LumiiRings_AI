const activeSessions = new Map();

export const liveTrackingStore = {
  startSession(alertId, data) {
    activeSessions.set(alertId, {
      ...data,
      isActive: true,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },

  updateLocation(alertId, latitude, longitude) {
    const session = activeSessions.get(alertId);
    if (session) {
      session.currentLocation = { latitude, longitude };
      session.updatedAt = new Date().toISOString();
      return session;
    }
    return null;
  },

  endSession(alertId) {
    const session = activeSessions.get(alertId);
    if (session) {
      session.isActive = false;
      session.endedAt = new Date().toISOString();
      return session;
    }
    return null;
  },

  getSession(alertId) {
    return activeSessions.get(alertId);
  },
};
