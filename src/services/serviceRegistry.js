let escalationService = null;
let sosService = null;

export function registerEscalationService(service) {
  escalationService = service;
}

export function registerSOSService(service) {
  sosService = service;
}

export function getEscalationService() {
  return escalationService;
}

export function getSOSService() {
  return sosService;
}
