import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Clock, Volume2 } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Card from '../components/common/Card';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import EarningsChart from '../components/analytics/EarningsChart';
import WorkEntryCard from '../components/work/WorkEntryCard';
import analyticsService from '../services/analyticsService';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { useApp } from '../contexts/AppContext';
import { formatCurrency } from '../utils/formatters';
import { MONTHS } from '../utils/constants';

export default function ReportsPage() {
  const { language } = useApp();
  const { speak, isSpeaking, stop } = useSpeechSynthesis();

  const [period, setPeriod] = useState('monthly'); // 'weekly' | 'monthly'
  const [refDate, setRefDate] = useState(new Date());
  const [data, setData] = useState(null);
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const yyyy = refDate.getFullYear();
      const mm = String(refDate.getMonth() + 1).padStart(2, '0');
      const dd = String(refDate.getDate()).padStart(2, '0');

      const [breakdown, chart] = await Promise.all([
        period === 'weekly'
          ? analyticsService.getWeeklySummary({ date: `${yyyy}-${mm}-${dd}` })
          : analyticsService.getMonthlySummary({ month: `${yyyy}-${mm}` }),
        analyticsService.getEarningsChart({ period }).catch(() => []),
      ]);

      setData(breakdown);
      const rawChart = chart?.data || chart?.chart || chart || [];
      setChartData(
        Array.isArray(rawChart)
          ? rawChart.map((d) => ({
              label: d.label || d.date?.slice(5) || d.day || '',
              earnings: Number(d.earnings ?? d.agreed_wage ?? d.total ?? 0),
            }))
          : []
      );
    } catch (err) {
      setError(err?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [period, refDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const shiftPeriod = (dir) => {
    const next = new Date(refDate);
    if (period === 'weekly') {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setRefDate(next);
  };

  const periodLabel =
    period === 'monthly'
      ? `${MONTHS[refDate.getMonth()]} ${refDate.getFullYear()}`
      : data?.week_label || `Week of ${refDate.toISOString().split('T')[0]}`;

  const totalEarnings = data?.total_agreed_earnings ?? data?.total_earnings ?? 0;
  const totalReceived = data?.total_payments_received ?? data?.total_received ?? 0;
  const totalPending = data?.total_pending ?? Math.max(0, totalEarnings - totalReceived);
  const workingDays = data?.working_days ?? data?.total_working_days ?? 0;
  const totalHours = data?.total_hours ?? data?.total_working_hours ?? 0;
  const entries = data?.entries || data?.daily_work || [];

  const handleSpeakSummary = () => {
    if (isSpeaking) {
      stop();
      return;
    }
    const text = `You worked ${workingDays} days this ${
      period === 'weekly' ? 'week' : 'month'
    }. Your total agreed earnings were ${totalEarnings} rupees. You received ${totalReceived} rupees, and ${totalPending} rupees remains pending.`;
    speak(text, language);
  };

  return (
    <PageContainer noPadding>
      <Header
        title="Reports"
        showBack
        rightAction={
          <button
            onClick={handleSpeakSummary}
            className={`p-2 rounded-full ${
              isSpeaking ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-700'
            }`}
            aria-label="Speak Summary"
            title="Listen to summary"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        }
      />

      <div className="p-4 space-y-4">
        {/* Weekly / Monthly Toggle */}
        <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-pill">
          <button
            onClick={() => setPeriod('weekly')}
            className={`py-2 rounded-pill text-xs font-bold transition-colors ${
              period === 'weekly' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary'
            }`}
          >
            Weekly
          </button>
          <button
            onClick={() => setPeriod('monthly')}
            className={`py-2 rounded-pill text-xs font-bold transition-colors ${
              period === 'monthly' ? 'bg-primary-600 text-white shadow-sm' : 'text-text-secondary'
            }`}
          >
            Monthly
          </button>
        </div>

        {/* Period Navigator */}
        <div className="flex items-center justify-between px-2">
          <button
            onClick={() => shiftPeriod(-1)}
            className="p-2 rounded-full hover:bg-gray-200 text-text-primary"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-text-primary">{periodLabel}</span>
          <button
            onClick={() => shiftPeriod(1)}
            className="p-2 rounded-full hover:bg-gray-200 text-text-primary"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : error ? (
          <ErrorMessage message={error} onRetry={loadAnalytics} />
        ) : (
          <div className="space-y-4">
            <Card className="text-center space-y-3" padding="p-5">
              <p className="text-xs font-medium text-text-secondary">
                This {period === 'weekly' ? "Week's" : "Month's"} Summary
              </p>
              <div>
                <p className="text-3xl font-extrabold text-primary-800">
                  {formatCurrency(totalEarnings)}
                </p>
                <p className="text-xs text-text-secondary mt-0.5">Total Earnings</p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div>
                  <p className="text-base font-bold text-primary-700">
                    {formatCurrency(totalReceived)}
                  </p>
                  <p className="text-xs text-text-muted">Received</p>
                </div>
                <div>
                  <p className="text-base font-bold text-amber-600">
                    {formatCurrency(totalPending)}
                  </p>
                  <p className="text-xs text-text-muted">Pending</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-center gap-2">
                  <CalendarDays className="w-4 h-4 text-primary-700" />
                  <div className="text-left">
                    <p className="text-sm font-bold text-text-primary">{workingDays}</p>
                    <p className="text-[11px] text-text-muted">Working Days</p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <Clock className="w-4 h-4 text-primary-700" />
                  <div className="text-left">
                    <p className="text-sm font-bold text-text-primary">{totalHours} h</p>
                    <p className="text-[11px] text-text-muted">Total Hours</p>
                  </div>
                </div>
              </div>
            </Card>

            <EarningsChart
              data={chartData}
              title={period === 'weekly' ? 'Daily Earnings (This Week)' : 'Daily Earnings (Month)'}
            />

            {entries.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-text-secondary">Daily Work</h3>
                {entries.slice(0, 7).map((entry) => (
                  <WorkEntryCard key={entry.id} entry={entry} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}
