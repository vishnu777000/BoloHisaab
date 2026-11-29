import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, Clock, IndianRupee, Building2, Edit3, Trash2, CheckCircle2, FileText } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import ConfirmDialog from '../components/common/ConfirmDialog';
import workService from '../services/workService';
import acknowledgementService from '../services/acknowledgementService';
import { useApp } from '../contexts/AppContext';
import { formatCurrency, formatDateLong, formatTimeRange } from '../utils/formatters';

export default function WorkEntryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();

  const [entry, setEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await workService.getEntry(id);
        if (active) setEntry(data);
      } catch (err) {
        if (active) setError(err?.message || 'Could not load work entry');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await workService.deleteEntry(id);
      showToast('Work entry deleted', 'success');
      navigate('/ledger', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleRequestAck = async () => {
    try {
      await acknowledgementService.createAcknowledgement({
        work_entry_id: entry.id,
        employer_id: entry.employer_id,
      });
      showToast('Acknowledgement request sent!', 'success');
      navigate('/acknowledgements');
    } catch (err) {
      showToast(err?.message || 'Could not send acknowledgement request', 'error');
    }
  };

  const agreed = Number(entry?.agreed_wage || 0);
  const received = Number(entry?.amount_received ?? entry?.paid_amount ?? 0);
  const pending = Math.max(0, entry?.pending_amount ?? agreed - received);

  return (
    <PageContainer showNav={false} noPadding>
      <Header
        title="Work Details"
        showBack
        rightAction={
          entry && (
            <button
              onClick={() => navigate(`/work/edit/${entry.id}`)}
              className="p-2 rounded-full hover:bg-gray-100 text-primary-700"
              aria-label="Edit"
            >
              <Edit3 className="w-5 h-5" />
            </button>
          )
        }
      />

      <div className="p-4 space-y-4">
        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <ErrorMessage message={error} />
        ) : entry ? (
          <>
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-muted uppercase">Status</span>
                <Badge variant={pending === 0 ? 'paid' : received > 0 ? 'partial' : 'pending'}>
                  {pending === 0 ? 'Fully Paid' : received > 0 ? 'Partially Paid' : 'Pending'}
                </Badge>
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="w-5 h-5 text-primary-700" />
                <div>
                  <p className="text-xs text-text-muted">Work Date</p>
                  <p className="text-sm font-bold text-text-primary">
                    {formatDateLong(entry.work_date)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-primary-700" />
                <div>
                  <p className="text-xs text-text-muted">Working Hours</p>
                  <p className="text-sm font-semibold text-text-primary">
                    {entry.start_time && entry.end_time
                      ? `${formatTimeRange(entry.start_time, entry.end_time)} (${entry.working_hours} hrs)`
                      : `${entry.working_hours || 8} hrs`}
                  </p>
                </div>
              </div>

              {entry.employer_name && (
                <div className="flex items-center gap-3">
                  <Building2 className="w-5 h-5 text-primary-700" />
                  <div>
                    <p className="text-xs text-text-muted">Employer</p>
                    <p className="text-sm font-semibold text-text-primary">{entry.employer_name}</p>
                  </div>
                </div>
              )}

              <div className="border-t border-gray-100 pt-3 grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-gray-50">
                  <p className="text-[11px] text-text-muted">Agreed</p>
                  <p className="text-sm font-bold text-text-primary">{formatCurrency(agreed)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-primary-50">
                  <p className="text-[11px] text-primary-700">Received</p>
                  <p className="text-sm font-bold text-primary-800">{formatCurrency(received)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50">
                  <p className="text-[11px] text-amber-700">Pending</p>
                  <p className="text-sm font-bold text-amber-700">{formatCurrency(pending)}</p>
                </div>
              </div>

              {entry.notes && (
                <div className="flex items-start gap-2.5 pt-2 border-t border-gray-100">
                  <FileText className="w-4 h-4 text-text-muted mt-0.5 shrink-0" />
                  <p className="text-xs text-text-secondary">{entry.notes}</p>
                </div>
              )}
            </Card>

            <div className="space-y-2.5">
              {entry.employer_id && (
                <Button variant="secondary" fullWidth icon={CheckCircle2} onClick={handleRequestAck}>
                  Request Employer Acknowledgement
                </Button>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Button
                  variant="outline"
                  icon={Edit3}
                  onClick={() => navigate(`/work/edit/${entry.id}`)}
                >
                  Edit Entry
                </Button>
                <Button variant="danger" icon={Trash2} onClick={() => setShowDelete(true)}>
                  Delete
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={handleDelete}
        title="Delete Work Entry?"
        message="This will remove the work entry from your ledger. Audit history will be preserved."
        confirmText="Delete"
        variant="danger"
        loading={deleting}
      />
    </PageContainer>
  );
}
