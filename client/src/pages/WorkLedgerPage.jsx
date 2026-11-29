import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import EmptyState from '../components/common/EmptyState';
import WorkEntryCard from '../components/work/WorkEntryCard';
import workService from '../services/workService';
import { MONTHS } from '../utils/constants';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
];

export default function WorkLedgerPage() {
  const navigate = useNavigate();
  const [entries, setEntries] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await workService.getEntries({ limit: 100 });
      setEntries(res?.entries || res || []);
    } catch (err) {
      setError(err?.message || 'Failed to load work ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const now = new Date();
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);

  const filtered = entries.filter((item) => {
    const d = new Date(item.work_date);
    if (filter === 'week' && d < weekAgo) return false;
    if (
      filter === 'month' &&
      (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())
    ) {
      return false;
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchDate = (item.work_date || '').toLowerCase().includes(q);
      const matchWage = String(item.agreed_wage || '').includes(q);
      const matchEmployer = (item.employer_name || '').toLowerCase().includes(q);
      const matchNotes = (item.notes || '').toLowerCase().includes(q);
      return matchDate || matchWage || matchEmployer || matchNotes;
    }
    return true;
  });

  // Group by "Month Year"
  const grouped = filtered.reduce((acc, item) => {
    const d = new Date(item.work_date);
    const key = isNaN(d.getTime()) ? 'Other' : `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <PageContainer noPadding>
      <Header title="My Work Ledger" showBack />

      <div className="p-4 space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by date, wage, employer..."
            className="w-full min-h-[42px] pl-10 pr-4 bg-white border border-border rounded-pill text-sm focus:outline-none focus:border-primary-500"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex gap-2">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-1.5 rounded-pill text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-white text-text-secondary border border-border'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingSpinner message="Loading ledger..." />
        ) : error ? (
          <ErrorMessage message={error} onRetry={loadEntries} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No work entries found"
            description="Add your first work entry by voice or manually."
            actionLabel="+ Add Work"
            onAction={() => navigate('/work/add')}
          />
        ) : (
          <div className="space-y-5">
            {Object.entries(grouped).map(([monthLabel, items]) => (
              <div key={monthLabel} className="space-y-2.5">
                <h2 className="text-sm font-bold text-text-secondary">{monthLabel}</h2>
                {items.map((entry) => (
                  <WorkEntryCard key={entry.id} entry={entry} />
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="pt-2">
          <Button fullWidth icon={Plus} onClick={() => navigate('/work/add')}>
            Add Work
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
