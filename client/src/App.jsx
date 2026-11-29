
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import { AppProvider } from './contexts/AppContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { WorkProvider } from './contexts/WorkContext';
import { PaymentProvider } from './contexts/PaymentContext';
import { VoiceProvider } from './contexts/VoiceContext';

import ToastContainer from './components/common/Toast';
import LoadingSpinner from './components/common/LoadingSpinner';

import SplashScreen from './pages/SplashScreen';
import WelcomeScreen from './pages/WelcomeScreen';
import LanguageSelection from './pages/LanguageSelection';
import LoginScreen from './pages/LoginScreen';
import RegisterScreen from './pages/RegisterScreen';
import OnboardingScreen from './pages/OnboardingScreen';

import HomePage from './pages/HomePage';
import VoiceAssistantPage from './pages/VoiceAssistantPage';
import WorkLedgerPage from './pages/WorkLedgerPage';
import WorkEntryDetailPage from './pages/WorkEntryDetailPage';
import AddWorkEntryPage from './pages/AddWorkEntryPage';
import EditWorkEntryPage from './pages/EditWorkEntryPage';

import PaymentsPage from './pages/PaymentsPage';
import AddPaymentPage from './pages/AddPaymentPage';
import PaymentDetailPage from './pages/PaymentDetailPage';

import AdvancesPage from './pages/AdvancesPage';
import AddAdvancePage from './pages/AddAdvancePage';

import ReportsPage from './pages/ReportsPage';
import AcknowledgementsPage from './pages/AcknowledgementsPage';
import NotificationsPage from './pages/NotificationsPage';

import ProfilePage from './pages/ProfilePage';
import EditProfilePage from './pages/EditProfilePage';
import SettingsPage from './pages/SettingsPage';

// Protected Route
function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// Main Application
export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <WorkProvider>
          <PaymentProvider>
            <VoiceProvider>

              <ToastContainer />

              <Routes>

                {/* Public Routes */}
                <Route path="/" element={<SplashScreen />} />
                <Route path="/welcome" element={<WelcomeScreen />} />
                <Route path="/language" element={<LanguageSelection />} />
                <Route path="/login" element={<LoginScreen />} />
                <Route path="/register" element={<RegisterScreen />} />

                {/* Onboarding */}
                <Route
                  path="/onboarding"
                  element={
                    <ProtectedRoute>
                      <OnboardingScreen />
                    </ProtectedRoute>
                  }
                />

                {/* Home */}
                <Route
                  path="/home"
                  element={
                    <ProtectedRoute>
                      <HomePage />
                    </ProtectedRoute>
                  }
                />

                {/* Voice Assistant */}
                <Route
                  path="/voice"
                  element={
                    <ProtectedRoute>
                      <VoiceAssistantPage />
                    </ProtectedRoute>
                  }
                />

                {/* Work Ledger */}
                <Route
                  path="/ledger"
                  element={
                    <ProtectedRoute>
                      <WorkLedgerPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/ledger/:id"
                  element={
                    <ProtectedRoute>
                      <WorkEntryDetailPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/work/add"
                  element={
                    <ProtectedRoute>
                      <AddWorkEntryPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/work/edit/:id"
                  element={
                    <ProtectedRoute>
                      <EditWorkEntryPage />
                    </ProtectedRoute>
                  }
                />

                {/* Payments */}
                <Route
                  path="/payments"
                  element={
                    <ProtectedRoute>
                      <PaymentsPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/payments/add"
                  element={
                    <ProtectedRoute>
                      <AddPaymentPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/payments/:id"
                  element={
                    <ProtectedRoute>
                      <PaymentDetailPage />
                    </ProtectedRoute>
                  }
                />

                {/* Advances */}
                <Route
                  path="/advances"
                  element={
                    <ProtectedRoute>
                      <AdvancesPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/advances/add"
                  element={
                    <ProtectedRoute>
                      <AddAdvancePage />
                    </ProtectedRoute>
                  }
                />

                {/* Reports */}
                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute>
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Employer Acknowledgements */}
                <Route
                  path="/acknowledgements"
                  element={
                    <ProtectedRoute>
                      <AcknowledgementsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Notifications */}
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Profile */}
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/profile/edit"
                  element={
                    <ProtectedRoute>
                      <EditProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Settings */}
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Unknown Routes */}
                <Route
                  path="*"
                  element={<Navigate to="/" replace />}
                />

              </Routes>

            </VoiceProvider>
          </PaymentProvider>
        </WorkProvider>
      </AuthProvider>
    </AppProvider>
  );
}
