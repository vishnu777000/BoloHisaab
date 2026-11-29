import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import WorkEntryForm from '../components/work/WorkEntryForm';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ConfirmDialog from '../components/common/ConfirmDialog';
import workService from '../services/workService';
import employerService from '../services/employerService';
import { useApp } from '../contexts/AppContext';

export default function EditWorkEntryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();

  const [entry, setEntry] = useState(null);
  const [employers, setEmployers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    Promise.all([
      workService.getEntry(id),
      employerService.getEmployers().catch(() => []),
    ])
      .then(([entryData, empData]) => {
        setEntry(entryData);
        setEmployers(empData?.employers || empData || []);
      })
      .catch(() => showToast('Failed to load entry', 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const handleSubmit = async (payload) => {
    setSaving(true);
    try {
      await workService.updateEntry(id, payload);
      showToast('Work entry updated!', 'success');
      navigate(`/ledger/${id}`, { replace: true });
    } catch (err) {
      showToast(err?.message || 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await workService.deleteEntry(id);
      showToast('Work entry deleted', 'success');
      navigate('/ledger', { replace: true });
    } catch (err) {
      showToast(err?.message || 'Delete failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer showNav={false} noPadding>
      <Header title="Edit Work Entry" showBack />
      <div className="p-4">
        {loading ? (
          <LoadingSpinner />
        ) : (
          <WorkEntryForm
            initialData={entry}
            employers={employers}
            onSubmit={handleSubmit}
            onDelete={() => setShowDelete(true)}
            submitLabel="Save Changes"
            loading={saving}
          />
        )}
      </div>

      <ConfirmDialog
        isOpen={showDelete}
        onClose={() => setShowDelete(false)}
        onConfirm={handleDelete}
        title="Delete Entry?"
        message="Are you sure you want to delete this work entry?"
        confirmText="Delete"
        variant="danger"
        loading={saving}
      />
    </PageContainer>
  );
}
