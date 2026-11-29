import React from 'react';
import { useNavigate } from 'react-router-dom';
import WorkEntryCard from '../work/WorkEntryCard';
import EmptyState from '../common/EmptyState';

export default function RecentEntries({ entries = [] }) {
  const navigate = useNavigate();

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-text-primary">Recent Work</h2>
        <button
          onClick={() => navigate('/ledger')}
          className="text-xs font-semibold text-primary-700 hover:underline"
        >
          View All
        </button>
      </div>

      {entries.length === 0 ? (
        <EmptyState
          title="No work recorded yet"
          description="Tap the microphone button above to record today's work by voice."
          actionLabel="Record Work"
          onAction={() => navigate('/voice')}
        />
      ) : (
        <div className="space-y-2.5">
          {entries.slice(0, 4).map((entry) => (
            <WorkEntryCard key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
