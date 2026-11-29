import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, HardHat } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import SummaryCards from '../components/dashboard/SummaryCards';
import MonthSummary from '../components/dashboard/MonthSummary';
import QuickActions from '../components/dashboard/QuickActions';
import RecentEntries from '../components/dashboard/RecentEntries';
import VoiceButton from '../components/voice/VoiceButton';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import StatusIndicator from '../components/common/StatusIndicator';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';
import { useOfflineStatus } from '../hooks/useOfflineStatus';
import analyticsService from '../services/analyticsService';
import workService from '../services/workService';
import notificationService from '../services/notificationService';

export default function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language } = useApp();
  const { isOnline, pendingCount, syncNow } = useOfflineStatus();

  const [summary, setSummary] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [entries, setEntries] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, monthlyRes, entriesRes, notifRes] = await Promise.all([
        analyticsService.getDashboardSummary(),
        analyticsService.getMonthlySummary(),
        workService.getEntries({ limit: 5 }),
        notificationService.getNotifications().catch(() => ({ unread_count: 0 })),
      ]);

      setSummary(summaryRes);
      setMonthly(monthlyRes);
      setEntries(entriesRes?.entries || entriesRes || []);
      setUnreadCount(notifRes?.unread_count || 0);
    } catch (err) {
      setError(err?.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const langBadge = language === 'te' ? 'తెలుగు' : language === 'hi' ? 'हिन्दी' : 'English';

  return (
    <PageContainer>
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center">
            <HardHat className="w-5 h-5" />
          </div>
          <span className="text-lg font-extrabold text-primary-900 tracking-tight">
            BoloHisaab
          </span>
        </div>

        <div className="flex items-center gap-2">
          <StatusIndicator isOnline={isOnline} pendingCount={pendingCount} onSync={syncNow} />
          <button
            onClick={() => navigate('/language')}
            className="px-2.5 py-1 rounded-pill bg-primary-50 text-primary-800 text-xs font-semibold border border-primary-100"
          >
            {langBadge}
          </button>
          <button
            onClick={() => navigate('/notifications')}
            className="relative p-2 rounded-full hover:bg-gray-100 text-text-primary"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500" />
            )}
          </button>
        </div>
      </div>

      {/* Greeting */}
      <div className="mb-4">
        <h1 className="text-xl font-bold text-text-primary">
          Namaste, {user?.name || 'Worker'} 👋
        </h1>
        <p className="text-sm text-text-secondary">Here is your work summary</p>
      </div>

      {loading ? (
        <LoadingSpinner message="Loading your hisaab..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-4">
          <SummaryCards summary={summary} />

          <MonthSummary
            monthEarnings={
              summary?.this_month?.earnings ??
              monthly?.total_agreed_earnings ??
              monthly?.total_earnings ??
              0
            }
            monthDays={
              summary?.this_month?.work_days ??
              monthly?.working_days ??
              monthly?.total_working_days ??
              monthly?.total_work_days ??
              0
            }
          />

          <VoiceButton label="Record Work (Speak)" />

          <QuickActions />

          <RecentEntries entries={entries} />
        </div>
      )}
    </PageContainer>
  );
}
