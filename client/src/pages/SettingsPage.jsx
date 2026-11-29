import React, { useState } from 'react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import { useOfflineStatus } from '../hooks/useOfflineStatus';
import { useApp } from '../contexts/AppContext';

export default function SettingsPage() {
  const { isOnline, pendingCount, isSyncing, syncNow } = useOfflineStatus();
  const { showToast } = useApp();
  const [voiceFeedback, setVoiceFeedback] = useState(
    localStorage.getItem('bh_voice_tts') !== 'false'
  );
  const [dailyReminder, setDailyReminder] = useState(
    localStorage.getItem('bh_daily_reminder') !== 'false'
  );

  const toggleVoice = () => {
    const next = !voiceFeedback;
    setVoiceFeedback(next);
    localStorage.setItem('bh_voice_tts', String(next));
    showToast(`Spoken responses ${next ? 'enabled' : 'disabled'}`, 'info');
  };

  const toggleReminder = () => {
    const next = !dailyReminder;
    setDailyReminder(next);
    localStorage.setItem('bh_daily_reminder', String(next));
    showToast(`Daily reminders ${next ? 'enabled' : 'disabled'}`, 'info');
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Settings & Help" showBack />
      <div className="p-4 space-y-4">
        <Card className="space-y-4">
          <h2 className="text-sm font-bold text-text-primary">Voice & Notifications</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-text-primary">Spoken Voice Summaries</p>
              <p className="text-xs text-text-muted">Read back confirmations aloud</p>
            </div>
            <button
              onClick={toggleVoice}
              className={`w-12 h-6 rounded-full transition-colors p-0.5 ${
                voiceFeedback ? 'bg-primary-500' : 'bg-gray-300'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  voiceFeedback ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-text-primary">Daily Work Reminder</p>
              <p className="text-xs text-text-muted">Evening reminder to log work</p>
            </div>
            <button
              onClick={toggleReminder}
              className={`w-12 h-6 rounded-full transition-colors p-0.5 ${
                dailyReminder ? 'bg-primary-500' : 'bg-gray-300'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  dailyReminder ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-text-primary">Offline Sync & Backup</h2>
          <p className="text-xs text-text-secondary">
            Connection: <strong>{isOnline ? 'Online' : 'Offline'}</strong> • Pending items:{' '}
            <strong>{pendingCount}</strong>
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={syncNow}
            loading={isSyncing}
            disabled={!isOnline || pendingCount === 0}
          >
            Sync Now
          </Button>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-sm font-bold text-text-primary">Example Voice Commands</h2>
          <ul className="text-xs text-text-secondary space-y-1.5 list-disc pl-4">
            <li>"I worked today from 8 AM to 5 PM, wage 600, received 400"</li>
            <li>"I received 500 rupees today"</li>
            <li>"I took an advance of 1000 rupees"</li>
            <li>"How much money is pending?"</li>
            <li>"How much did I earn this week?"</li>
          </ul>
        </Card>

        <Card className="text-center py-4">
          <p className="text-sm font-bold text-primary-800">BoloHisaab v1.0.0</p>
          <p className="text-xs text-text-muted mt-0.5">
            Your Work. Your Wages. Your Voice.
          </p>
        </Card>
      </div>
    </PageContainer>
  );
}
