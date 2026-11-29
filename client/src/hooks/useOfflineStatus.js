import { useState, useEffect, useCallback } from 'react';
import offlineStorage from '../services/offlineStorage';
import workService from '../services/workService';
import paymentService from '../services/paymentService';

export function useOfflineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshPendingCount = useCallback(async () => {
    try {
      const queue = await offlineStorage.getSyncQueue();
      setPendingCount(queue.length);
    } catch {
      setPendingCount(0);
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || isSyncing) return;
    setIsSyncing(true);
    try {
      const queue = await offlineStorage.getSyncQueue();
      for (const item of queue) {
        try {
          if (item.type === 'CREATE_WORK_ENTRY') {
            await workService.createEntry(item.payload);
          } else if (item.type === 'CREATE_PAYMENT') {
            await paymentService.createPayment(item.payload);
          }
          await offlineStorage.removeFromSyncQueue(item.id);
        } catch {
          // Keep in queue if failed
        }
      }
      await refreshPendingCount();
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, refreshPendingCount]);

  useEffect(() => {
    refreshPendingCount();

    const handleOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshPendingCount, syncNow]);

  return { isOnline, pendingCount, isSyncing, syncNow, refreshPendingCount };
}

export default useOfflineStatus;
