import React, { createContext, useContext, useReducer } from 'react';

const WorkContext = createContext(null);

const initialState = {
  entries: [],
  currentEntry: null,
  summary: null,
  isLoading: false,
  error: null,
  filters: {
    period: 'all',
    search: '',
  },
};

function workReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload, error: null };
    case 'SET_ENTRIES':
      return { ...state, entries: action.payload, isLoading: false };
    case 'SET_CURRENT_ENTRY':
      return { ...state, currentEntry: action.payload, isLoading: false };
    case 'ADD_ENTRY':
      return {
        ...state,
        entries: [action.payload, ...state.entries],
        isLoading: false,
      };
    case 'UPDATE_ENTRY':
      return {
        ...state,
        entries: state.entries.map(e =>
          e.id === action.payload.id ? action.payload : e
        ),
        currentEntry: action.payload,
        isLoading: false,
      };
    case 'DELETE_ENTRY':
      return {
        ...state,
        entries: state.entries.filter(e => e.id !== action.payload),
        isLoading: false,
      };
    case 'SET_SUMMARY':
      return { ...state, summary: action.payload };
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    case 'SET_ERROR':
      return { ...state, error: action.payload, isLoading: false };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    default:
      return state;
  }
}

export function WorkProvider({ children }) {
  const [state, dispatch] = useReducer(workReducer, initialState);

  return (
    <WorkContext.Provider value={{ ...state, dispatch }}>
      {children}
    </WorkContext.Provider>
  );
}

export function useWork() {
  const context = useContext(WorkContext);
  if (!context) {
    throw new Error('useWork must be used within a WorkProvider');
  }
  return context;
}

export default WorkContext;
