import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Coins, CheckCircle2, FileCheck2 } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import PaymentCard from '../components/payments/PaymentCard';
import paymentService from '../services/paymentService';
import acknowledgementService from '../services/acknowledgementService';
import { formatCurrency, formatDateLong } from '../utils/formatters';

export default function PaymentsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('payments');
  const [payments, setPayments] = useState([]);
  const [acks, setAcks] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, ackRes] = await Promise.all([
        paymentService.getPayments({ limit: 50 }),
        acknowledgementService.getAcknowledgements().catch(() => []),
      ]);
      setPayments(payRes?.payments || payRes || []);
      setAcks(ackRes?.acknowledgements || ackRes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <PageContainer noPadding>
      <Header
        title="Payments"
        showBack
        rightAction={
          <Button size="sm" icon={Plus} onClick={() => navigate('/payments/add')}>
            Add
          </Button>
        }
      />

      <div className="p-4 space-y-4">
        {/* Segmented Tabs */}
        <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-pill">
          <button
            onClick={() => setTab('payments')}
            className={`py-2 rounded-pill text-xs font-bold transition-colors ${
              tab === 'payments' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary'
            }`}
          >
            Payments
          </button>
          <button
            onClick={() => setTab('acknowledgement')}
            className={`py-2 rounded-pill text-xs font-bold transition-colors ${
              tab === 'acknowledgement' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary'
            }`}
          >
            Acknowledgement
          </button>
        </div>

        {/* Advance quick link */}
        <Card
          onClick={() => navigate('/advances')}
          padding="p-3"
          className="flex items-center justify-between bg-amber-50/60 border-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-amber-700" />
            <span className="text-sm font-semibold text-text-primary">
              Manage Advances & Deductions
            </span>
          </div>
          <span className="text-xs font-bold text-amber-700">Open →</span>
        </Card>

        {loading ? (
          <LoadingSpinner />
        ) : tab === 'payments' ? (
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-text-secondary">Payment History</h2>
            {payments.length === 0 ? (
              <EmptyState
                title="No payments recorded"
                description="Record payments received from your contractor or employer."
                actionLabel="Record Payment"
                onAction={() => navigate('/payments/add')}
              />
            ) : (
              <div className="space-y-2.5">
                {payments.map((p) => (
                  <PaymentCard key={p.id} payment={p} />
                ))}
              </div>
            )}

            <Card className="bg-primary-50/70 border-primary-100 space-y-3" padding="p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-white text-primary-700 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-text-primary">Get Acknowledgement</h3>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Ask your employer to confirm your payment or work hours.
                  </p>
                </div>
              </div>
              <Button fullWidth onClick={() => navigate('/acknowledgements')}>
                View & Send Acknowledgements
              </Button>
            </Card>
          </div>
        ) : (
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-secondary">Employer Acknowledgements</h2>
            {acks.length === 0 ? (
              <EmptyState
                title="No acknowledgements yet"
                description="Request employer confirmation on your work entries or payments."
                actionLabel="Open Acknowledgements"
                onAction={() => navigate('/acknowledgements')}
              />
            ) : (
              acks.map((ack) => (
                <Card key={ack.id} padding="p-3.5" className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-text-primary">
                      {ack.employer_name || 'Employer'}
                    </p>
                    <Badge variant={ack.acknowledgement_status}>
                      {ack.acknowledgement_status}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs text-text-secondary">
                    <span>{ack.amount ? formatCurrency(ack.amount) : 'Work Entry'}</span>
                    <span>{ack.acknowledged_at ? formatDateLong(ack.acknowledged_at) : 'Pending'}</span>
                  </div>
                </Card>
              ))
            )}
            <Button variant="outline" fullWidth icon={CheckCircle2} onClick={() => navigate('/acknowledgements')}>
              Manage All Acknowledgements
            </Button>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
