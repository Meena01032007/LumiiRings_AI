const BASE_URL = 'http://localhost:4000/api/v1';

export async function getUserStatus(userId, token) {
  const response = await fetch(`${BASE_URL}/dashboard/users/${userId}/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}

export async function getUserAlerts(userId, token) {
  const response = await fetch(`${BASE_URL}/dashboard/users/${userId}/alerts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}
