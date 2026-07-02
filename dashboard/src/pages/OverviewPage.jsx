import React from 'react';

export default function OverviewPage({ userStatus, alerts, riskLogs }) {
  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Safety Dashboard</h1>
      <p>User status: {userStatus?.state ?? 'unknown'}</p>
      <h2>Recent Alerts</h2>
      <ul>
        {alerts?.map((a) => (
          <li key={a.id}>
            {a.type} - {a.createdAt}
          </li>
        ))}
      </ul>
      <h2>Risk Logs</h2>
      <pre>{JSON.stringify(riskLogs ?? [], null, 2)}</pre>
    </div>
  );
}
