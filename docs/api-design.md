# API Design (v1)

Base URL: `/api/v1`

## Auth

- `POST /auth/login`
- `POST /auth/refresh`

## User + Contacts

- `GET /users/me`
- `PUT /users/me`
- `GET /users/me/contacts`
- `POST /users/me/contacts`
- `PUT /users/me/contacts/:contactId`
- `DELETE /users/me/contacts/:contactId`

## Monitoring Sessions

- `POST /monitoring/sessions/start`
  - body: `{ destinationText, destinationLat, destinationLng, expectedRoutePolyline }`
- `POST /monitoring/sessions/:sessionId/ping`
  - body: `{ location, featureVector, riskScore, riskLevel, battery, network }`
- `POST /monitoring/sessions/:sessionId/stop`

## Alerts

- `POST /alerts/manual-sos`
  - body: `{ sessionId, location, riskScore, riskLevel }`
- `POST /alerts/ml-escalation`
  - body: `{ sessionId, riskScore, riskLevel, callAttempt }`
- `POST /alerts/:alertId/user-response`
  - body: `{ response: "safe" | "unsafe" | "no_response" }`
- `POST /alerts/:alertId/location-stream`
  - body: `{ points: [{ lat, lng, ts }] }`
- `GET /alerts/history`

## Dashboard

- `GET /dashboard/users/:userId/status`
- `GET /dashboard/users/:userId/alerts`
- `GET /dashboard/users/:userId/risk-logs`

## Response Shape

```json
{
  "success": true,
  "data": {},
  "requestId": "uuid"
}
```

## Error Shape

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload"
  },
  "requestId": "uuid"
}
```
