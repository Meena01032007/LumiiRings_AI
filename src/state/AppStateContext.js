import React, { createContext, useContext, useMemo, useReducer } from 'react';

const initialState = {
  user: { name: '', phone: '', contacts: [] },
  monitoring: { active: false, destination: null, sessionId: null },
  risk: { score: 0, level: 'LOW' },
  alerts: [],
};

function reducer(state, action) {
  switch (action.type) {
    case 'user/set':
      return { ...state, user: { ...state.user, ...action.payload } };
    case 'monitoring/set':
      return { ...state, monitoring: { ...state.monitoring, ...action.payload } };
    case 'risk/set':
      return { ...state, risk: { ...state.risk, ...action.payload } };
    case 'alerts/add':
      return { ...state, alerts: [action.payload, ...state.alerts].slice(0, 50) };
    default:
      return state;
  }
}

const AppStateContext = createContext(null);

export function AppStateProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return context;
}
