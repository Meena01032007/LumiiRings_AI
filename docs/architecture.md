# Women's Safety Monitoring Platform Architecture

## 1) System Architecture (Text Diagram)

```text
                               +-----------------------------+
                               |         Admin Dashboard     |
                               |  (status, alerts, risk logs)|
                               +--------------+--------------+
                                              |
                                              | HTTPS + JWT
                                              v
+-------------------------+      +-----------------------------+      +----------------------+
| Mobile App (React Native)|<---->| API Gateway (Node.js)      |<---->|  SMS/Call Providers  |
|                         | WS   | Auth, Users, Contacts       |      | (Twilio/Exotel/etc)  |
| - Sensor Collectors     |<---->| Monitoring, Alerts, Realtime|      +----------------------+
| - Feature Extraction    |      +---------------+-------------+
| - On-device Risk Model  |                      |
| - SOS / ML Escalation   |                      v
| - Secure Local Storage  |            +----------------------------+
+-----------+-------------+            | Data Layer                  |
            |                          | - PostgreSQL (core data)    |
            |                          | - Redis (realtime + queue)  |
            |                          | - Object storage (audio)    |
            |                          +----------------------------+
            |
            v
  +------------------------+
  | Permissions + Security |
  | TLS, JWT, cert pinning |
  +------------------------+
```

## 2) Core Flows

### Monitoring On
1. User enables monitoring mode.
2. App asks: "Where are you going?"
3. Destination is geocoded and expected route is fetched.
4. Background monitoring starts with adaptive sensor intervals.
5. Feature vectors are generated from windows (no raw sensor direct model input).
6. Risk score and risk level are updated.

### Route Deviation
1. Deviation engine detects significant mismatch from route or heading.
2. App prompts: "You are deviating from your route. Are you safe?"
3. User response influences escalation policy.

### Manual SOS
1. User taps SOS.
2. Immediate alert with location to trusted contacts.
3. Audio recording starts immediately.
4. Backend stores alert event and emits real-time updates.

### ML Escalation
1. High risk predicted by model.
2. System sends automatic message + initiates double call attempt.
3. If no response or negative response:
   - start audio recording
   - start continuous location updates
   - keep escalation active until closed.

## 3) Security Model

- Local sensitive data stored in secure storage abstraction.
- API communication over HTTPS with JWT access token.
- Optional certificate pinning on mobile builds.
- Permission-gated access to location/mic/sensors.
- Backend rate limits and signed alert requests.

## 4) Battery Optimizations

- Adaptive sensor sampling:
  - low motion -> lower sampling
  - high motion / risk -> tighter sampling
- Feature windows at 5-10 seconds instead of constant inference.
- Event batching for network updates.
- Use foreground monitoring only while active session is running.
