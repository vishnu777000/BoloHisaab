import React, { useState, useEffect, useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import notificationService from '../services/notificationService';
import { formatDateLong } from '../utils/formatters';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationService.getNotifications();
      setNotifications(res?.notifications || res || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAll = async () => {
    await notificationService.markAllAsRead();
    loadNotifications();
  };

  const handleMarkOne = async (id) => {
    await notificationService.markAsRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
    );
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header
        title="Notifications"
        showBack
        rightAction={
          notifications.some((n) => !n.is_read) && (
            <button
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700"
            >
              <CheckCheck className="w-4 h-4" /> Read All
            </button>
          )
        }
      />

      <div className="p-4 space-y-3">
        {loading ? (
          <LoadingSpinner />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="All caught up!"
            description="No new reminders or notifications."
          />
        ) : (
          notifications.map((n) => (
            <Card
              key={n.id}
              onClick={() => !n.is_read && handleMarkOne(n.id)}
              padding="p-3.5"
              className={`space-y-1 ${
                !n.is_read ? 'bg-primary-50/50 border-primary-200' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-text-primary">{n.title}</p>
                {!n.is_read && <span className="w-2 h-2 rounded-full bg-primary-600" />}
              </div>
              <p className="text-xs text-text-secondary">{n.message}</p>
              <p className="text-[11px] text-text-muted">{formatDateLong(n.created_at)}</p>
            </Card>
          ))
        )}
      </div>
    </PageContainer>
  );
}
