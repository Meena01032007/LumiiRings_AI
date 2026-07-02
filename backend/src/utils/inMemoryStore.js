import { v4 as uuidv4 } from 'uuid';

const users = new Map();
const contactsByUser = new Map();
const sessions = new Map();
const alerts = new Map();


export function upsertUser(userId, patch) {
  const existing = users.get(userId) ?? { id: userId, name: '', phone: '' };
  const updated = { ...existing, ...patch };
  users.set(userId, updated);
  return updated;
}

export function getUser(userId) {
  return users.get(userId) ?? { id: userId, name: '', phone: '' };
}

export function listContacts(userId) {
  return contactsByUser.get(userId) ?? [];
}

export function addContact(userId, payload) {
  const list = contactsByUser.get(userId) ?? [];
  const contact = { id: uuidv4(), ...payload };
  list.push(contact);
  contactsByUser.set(userId, list);
  return contact;
}

export function updateContact(userId, contactId, payload) {
  const list = contactsByUser.get(userId) ?? [];
  const idx = list.findIndex((item) => item.id === contactId);
  if (idx < 0) return null;
  list[idx] = { ...list[idx], ...payload };
  contactsByUser.set(userId, list);
  return list[idx];
}

export function deleteContact(userId, contactId) {
  const list = contactsByUser.get(userId) ?? [];
  const filtered = list.filter((item) => item.id !== contactId);
  contactsByUser.set(userId, filtered);
}

export function createSession(userId, payload) {
  const session = {
    id: uuidv4(),
    userId,
    status: 'active',
    startedAt: Date.now(),
    ...payload,
  };
  sessions.set(session.id, session);
  return session;
}

export function updateSession(sessionId, patch) {
  const existing = sessions.get(sessionId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  sessions.set(sessionId, updated);
  return updated;
}

export function createAlert(userId, payload) {
  const alert = { id: uuidv4(), userId, createdAt: Date.now(), ...payload };
  alerts.set(alert.id, alert);
  return alert;
}

export function listAlertsByUser(userId) {
  return [...alerts.values()]
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.createdAt - a.createdAt);
}


