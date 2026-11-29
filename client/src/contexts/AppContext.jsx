import React, { createContext, useContext, useReducer, useEffect } from 'react';
import translations from '../utils/translations';

const AppContext = createContext(null);

const initialState = {
  language: localStorage.getItem('bh_language') || 'en',
  isOffline: !navigator.onLine,
  pendingSyncCount: 0,
  toasts: [],
};

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_LANGUAGE':
      localStorage.setItem('bh_language', action.payload);
      return { ...state, language: action.payload };
    case 'SET_OFFLINE':
      return { ...state, isOffline: action.payload };
    case 'SET_SYNC_COUNT':
      return { ...state, pendingSyncCount: action.payload };
    case 'ADD_TOAST':
      return {
        ...state,
        toasts: [...state.toasts, { id: Date.now(), ...action.payload }],
      };
    case 'REMOVE_TOAST':
      return {
        ...state,
        toasts: state.toasts.filter(t => t.id !== action.payload),
      };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Listen for online/offline events
  useEffect(() => {
    const handleOnline = () => dispatch({ type: 'SET_OFFLINE', payload: false });
    const handleOffline = () => dispatch({ type: 'SET_OFFLINE', payload: true });
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const setLanguage = (lang) => {
    dispatch({ type: 'SET_LANGUAGE', payload: lang });
  };

  const t = (key) => {
    const langStrings = translations[state.language] || translations.en;
    return langStrings[key] || translations.en[key] || key;
  };

  const showToast = (message, type = 'info', duration = 3000) => {
    const toast = { message, type, duration };
    dispatch({ type: 'ADD_TOAST', payload: toast });
    setTimeout(() => {
      dispatch({ type: 'REMOVE_TOAST', payload: Date.now() });
    }, duration);
  };

  const removeToast = (id) => {
    dispatch({ type: 'REMOVE_TOAST', payload: id });
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        setLanguage,
        t,
        showToast,
        removeToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}

export default AppContext;
