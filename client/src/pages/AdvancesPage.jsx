import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Coins } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import advanceService from '../services/advanceService';
import { formatCurrency, formatDateLong } from '../utils/formatters';
import { useApp } from '../contexts/AppContext';

export default function AdvancesPage() {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const [advances, setAdvances] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAdvances = useCallback(async () => {
    setLoading(true);
    try {
      const res = await advanceService.getAdvances();
      setAdvances(res?.advances || res || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdvances();
  }, [loadAdvances]);

  const handleMarkRepaid = async (adv) => {
    try {
      await advanceService.updateAdvance(adv.id, {
        repaid_amount: adv.amount,
        repayment_status: 'repaid',
      });
      showToast('Advance marked as repaid', 'success');
      loadAdvances();
    } catch (err) {
      showToast(err?.message || 'Could not update advance', 'error');
    }
  };

  const totalPending = advances
    .filter((a) => a.repayment_status !== 'repaid')
    .reduce((sum, a) => sum + Number(a.amount || 0) - Number(a.repaid_amount || 0), 0);

  return (
    <PageContainer showNav={false} noPadding>
      <Header
        title="Advances"
        showBack
        rightAction={
          <Button size="sm" icon={Plus} onClick={() => navigate('/advances/add')}>
            Add
          </Button>
        }
      />

      <div className="p-4 space-y-4">
        <Card className="bg-amber-50 border-amber-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-amber-800">Outstanding Advances</p>
            <p className="text-2xl font-bold text-amber-900">{formatCurrency(totalPending)}</p>
          </div>
          <Coins className="w-8 h-8 text-amber-600" />
        </Card>

        {loading ? (
          <LoadingSpinner />
        ) : advances.length === 0 ? (
          <EmptyState
            title="No advances recorded"
            description="Advances are tracked separately from regular wage payments."
            actionLabel="Record Advance"
            onAction={() => navigate('/advances/add')}
          />
        ) : (
          <div className="space-y-3">
            {advances.map((adv) => {
              const isRepaid = adv.repayment_status === 'repaid';
              return (
                <Card key={adv.id} padding="p-4" className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-base font-bold text-text-primary">
                      {formatCurrency(adv.amount)}
                    </p>
                    <Badge variant={isRepaid ? 'paid' : 'pending'}>
                      {adv.repayment_status || 'pending'}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary">
                    Date: {formatDateLong(adv.advance_date)}
                    {adv.employer_name ? ` • ${adv.employer_name}` : ''}
                  </p>
                  {adv.purpose && (
                    <p className="text-xs text-text-muted">Purpose: {adv.purpose}</p>
                  )}
                  {!isRepaid && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleMarkRepaid(adv)}
                    >
                      Mark as Repaid
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
