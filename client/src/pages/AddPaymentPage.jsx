import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import PaymentForm from '../components/payments/PaymentForm';
import paymentService from '../services/paymentService';
import employerService from '../services/employerService';
import offlineStorage from '../services/offlineStorage';
import { useOfflineStatus } from '../hooks/useOfflineStatus';
import { useApp } from '../contexts/AppContext';

export default function AddPaymentPage() {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const { isOnline } = useOfflineStatus();
  const [employers, setEmployers] = useState([]);
  const [loading, setLoading] = useState(false);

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
        await offlineStorage.addToSyncQueue({ type: 'CREATE_PAYMENT', payload });
        showToast('Saved locally. Will sync when online.', 'info');
      } else {
        await paymentService.createPayment(payload);
        showToast('Payment recorded!', 'success');
      }
      navigate('/payments', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Failed to record payment', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Record Payment" showBack />
      <div className="p-4">
        <PaymentForm employers={employers} onSubmit={handleSubmit} loading={loading} />
      </div>
    </PageContainer>
  );
}
