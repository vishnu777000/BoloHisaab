import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, XCircle, Building2 } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import acknowledgementService from '../services/acknowledgementService';
import { useApp } from '../contexts/AppContext';
import { formatDateLong } from '../utils/formatters';

export default function AcknowledgementsPage() {
  const { showToast } = useApp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await acknowledgementService.getAcknowledgements();
      setItems(res?.acknowledgements || res || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusUpdate = async (id, status) => {
    try {
      await acknowledgementService.updateAcknowledgement(id, {
        acknowledgement_status: status,
      });
      showToast(`Marked as ${status}`, 'success');
      loadData();
    } catch (err) {
      showToast(err?.message || 'Could not update status', 'error');
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Acknowledgements" showBack />
      <div className="p-4 space-y-4">
        <p className="text-xs text-text-secondary">
          Optional employer confirmations for your work entries and payments. Employers cannot silently alter your personal records.
        </p>

        {loading ? (
          <LoadingSpinner />
        ) : items.length === 0 ? (
          <EmptyState
            title="No acknowledgement requests"
            description="Open any work entry in your ledger to request employer acknowledgement."
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <Card key={item.id} padding="p-4" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary-700" />
                    <span className="text-sm font-bold text-text-primary">
                      {item.employer_name || 'Employer'}
                    </span>
                  </div>
                  <Badge variant={item.acknowledgement_status}>
                    {item.acknowledgement_status}
                  </Badge>
                </div>

                <p className="text-xs text-text-secondary">
                  Created: {formatDateLong(item.created_at)}
                  {item.acknowledged_at ? ` • Confirmed: ${formatDateLong(item.acknowledged_at)}` : ''}
                </p>

                {item.acknowledgement_status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={CheckCircle2}
                      onClick={() => handleStatusUpdate(item.id, 'confirmed')}
                    >
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      icon={XCircle}
                      onClick={() => handleStatusUpdate(item.id, 'disputed')}
                    >
                      Dispute
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
