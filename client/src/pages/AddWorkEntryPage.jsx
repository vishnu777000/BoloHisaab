import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import WorkEntryForm from '../components/work/WorkEntryForm';
import workService from '../services/workService';
import employerService from '../services/employerService';
import offlineStorage from '../services/offlineStorage';
import { useOfflineStatus } from '../hooks/useOfflineStatus';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';

export default function AddWorkEntryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useApp();
  const { user } = useAuth();
  const { isOnline } = useOfflineStatus();

  const [employers, setEmployers] = useState([]);
  const [loading, setLoading] = useState(false);

  const prefill = location.state?.prefill || {
    agreed_wage: user?.default_daily_wage || 600,
  };

  useEffect(() => {
    employerService
      .getEmployers()
      .then((res) => setEmployers(res?.employers || res || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (payload) => {
    setLoading(true);
    try {
      if (!isOnline) {
        await offlineStorage.addToSyncQueue({ type: 'CREATE_WORK_ENTRY', payload });
        showToast('Saved locally. Will sync when online.', 'info');
      } else {
        await workService.createEntry(payload);
        showToast('Work entry saved!', 'success');
      }
      navigate('/ledger', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Failed to save work entry', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Add Work Entry" showBack />
      <div className="p-4">
        <WorkEntryForm
          initialData={prefill}
          employers={employers}
          onSubmit={handleSubmit}
          submitLabel="Save Work Entry"
          loading={loading}
        />
      </div>
    </PageContainer>
  );
}
