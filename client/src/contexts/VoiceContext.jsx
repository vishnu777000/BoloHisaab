import React, { createContext, useContext, useReducer } from 'react';

const VoiceContext = createContext(null);

// Voice states: idle, listening, processing, extracting, confirming, saving, completed, error
const initialState = {
  status: 'idle',
  transcript: '',
  detectedLanguage: 'en',
  parsedResult: null,
  error: null,
  history: [],
};

function voiceReducer(state, action) {
  switch (action.type) {
    case 'SET_STATUS':
      return { ...state, status: action.payload, error: null };
    case 'SET_TRANSCRIPT':
      return { ...state, transcript: action.payload };
    case 'SET_RESULT':
      return {
        ...state,
        parsedResult: action.payload,
        detectedLanguage: action.payload?.detected_language || state.detectedLanguage,
        status: 'confirming',
      };
    case 'SET_ERROR':
      return { ...state, status: 'error', error: action.payload };
    case 'ADD_HISTORY':
      return { ...state, history: [action.payload, ...state.history] };
    case 'RESET':
      return { ...initialState, history: state.history };
    default:
      return state;
  }
}

export function VoiceProvider({ children }) {
  const [state, dispatch] = useReducer(voiceReducer, initialState);

  return (
    <VoiceContext.Provider value={{ ...state, dispatch }}>
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice() {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoice must be used within a VoiceProvider');
  }
  return context;
}

export default VoiceContext;
