import React, { createContext, useContext } from 'react';

const AuthContext = createContext(null);

/**
 * AuthProvider bridges App.js state into React context.
 *
 * App.js owns the single authToken state. It passes:
 *  - authToken        → the current token value (null = logged out)
 *  - setIsAuthenticated → the setter that updates authToken in App.js
 *
 * Any screen using useAuth() will call setIsAuthenticated(token) to
 * trigger navigation changes in App.js, which is the ONLY source of truth.
 */
export const AuthProvider = ({ children, authToken, setIsAuthenticated }) => (
  <AuthContext.Provider value={{ authToken, setIsAuthenticated }}>
    {children}
  </AuthContext.Provider>
);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
