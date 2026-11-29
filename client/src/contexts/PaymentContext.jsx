import React, { createContext, useContext, useReducer } from 'react';

const PaymentContext = createContext(null);

const initialState = {
  payments: [],
  advances: [],
  acknowledgements: [],
  isLoading: false,
  error: null,
};

function paymentReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload, error: null };
    case 'SET_PAYMENTS':
      return { ...state, payments: action.payload, isLoading: false };
    case 'ADD_PAYMENT':
      return { ...state, payments: [action.payload, ...state.payments], isLoading: false };
    case 'SET_ADVANCES':
      return { ...state, advances: action.payload, isLoading: false };
    case 'ADD_ADVANCE':
      return { ...state, advances: [action.payload, ...state.advances], isLoading: false };
    case 'SET_ACKNOWLEDGEMENTS':
      return { ...state, acknowledgements: action.payload, isLoading: false };
    case 'SET_ERROR':
      return { ...state, error: action.payload, isLoading: false };
    default:
      return state;
  }
}

export function PaymentProvider({ children }) {
  const [state, dispatch] = useReducer(paymentReducer, initialState);

  return (
    <PaymentContext.Provider value={{ ...state, dispatch }}>
      {children}
    </PaymentContext.Provider>
  );
}

export function usePayment() {
  const context = useContext(PaymentContext);
  if (!context) {
    throw new Error('usePayment must be used within a PaymentProvider');
  }
  return context;
}

export default PaymentContext;
