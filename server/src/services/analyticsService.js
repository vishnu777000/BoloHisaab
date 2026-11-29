/**
 * Analytics Service
 * Provides earnings summaries, weekly/monthly breakdowns, and chart data
 */
const { getDb } = require('../config/database');
const { getWeekRange, getMonthRange, today } = require('../utils/helpers');

/**
 * Get overall summary for a user
 */
function getSummary(userId) {
  const db = getDb();

  // Total earnings (all work entries)
  const totalEarnings = db.prepare(`
    SELECT COALESCE(SUM(agreed_wage), 0) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0
  `).get(userId);

  // Total received payments
  const totalReceived = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM payments
    WHERE user_id = ? AND is_deleted = 0 AND payment_type = 'wage'
  `).get(userId);

  // Pending amount
  const pendingAmount = totalEarnings.total - totalReceived.total;

  // Total work days
  const totalWorkDays = db.prepare(`
    SELECT COUNT(DISTINCT work_date) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0
  `).get(userId);

  // Total working hours
  const totalHours = db.prepare(`
    SELECT COALESCE(SUM(working_hours), 0) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0
  `).get(userId);

  // This month's earnings
  const currentMonth = today().substring(0, 7);
  const { startDate: monthStart, endDate: monthEnd } = getMonthRange(currentMonth);

  const thisMonthEarnings = db.prepare(`
    SELECT COALESCE(SUM(agreed_wage), 0) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
  `).get(userId, monthStart, monthEnd);

  const thisMonthPayments = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM payments
    WHERE user_id = ? AND is_deleted = 0 AND payment_date >= ? AND payment_date <= ?
  `).get(userId, monthStart, monthEnd);

  const thisMonthWorkDays = db.prepare(`
    SELECT COUNT(DISTINCT work_date) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
  `).get(userId, monthStart, monthEnd);

  // This week's earnings
  const { startDate: weekStart, endDate: weekEnd } = getWeekRange(today());

  const thisWeekEarnings = db.prepare(`
    SELECT COALESCE(SUM(agreed_wage), 0) as total
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
  `).get(userId, weekStart, weekEnd);

  // Advances outstanding
  const advancesOutstanding = db.prepare(`
    SELECT COALESCE(SUM(amount - repaid_amount), 0) as total
    FROM advances
    WHERE user_id = ? AND repayment_status != 'completed'
  `).get(userId);

  // Employer-wise breakdown
  const employerBreakdown = db.prepare(`
    SELECT 
      e.id as employer_id, e.name as employer_name,
      COALESCE(SUM(w.agreed_wage), 0) as total_earned,
      COUNT(DISTINCT w.work_date) as work_days
    FROM employers e
    LEFT JOIN work_entries w ON e.id = w.employer_id AND w.is_deleted = 0
    WHERE e.user_id = ? AND e.is_active = 1
    GROUP BY e.id
    ORDER BY total_earned DESC
  `).all(userId);

  // Add payment info to employer breakdown
  for (const emp of employerBreakdown) {
    const paid = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM payments
      WHERE user_id = ? AND employer_id = ? AND is_deleted = 0
    `).get(userId, emp.employer_id);
    emp.total_paid = paid.total;
    emp.pending = emp.total_earned - paid.total;
  }

  return {
    total_earnings: totalEarnings.total,
    total_received: totalReceived.total,
    pending_amount: Math.max(0, pendingAmount),
    total_work_days: totalWorkDays.total,
    total_working_hours: Math.round(totalHours.total * 100) / 100,
    advances_outstanding: advancesOutstanding.total,
    this_month: {
      earnings: thisMonthEarnings.total,
      payments: thisMonthPayments.total,
      pending: Math.max(0, thisMonthEarnings.total - thisMonthPayments.total),
      work_days: thisMonthWorkDays.total,
    },
    this_week: {
      earnings: thisWeekEarnings.total,
    },
    employer_breakdown: employerBreakdown,
  };
}

/**
 * Get weekly breakdown for a specific date
 */
function getWeeklyBreakdown(userId, dateStr) {
  const db = getDb();
  const { startDate, endDate } = getWeekRange(dateStr || today());

  const dailyEntries = db.prepare(`
    SELECT 
      work_date,
      COUNT(*) as entries_count,
      COALESCE(SUM(agreed_wage), 0) as total_wage,
      COALESCE(SUM(working_hours), 0) as total_hours
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
    GROUP BY work_date
    ORDER BY work_date
  `).all(userId, startDate, endDate);

  const weekTotal = db.prepare(`
    SELECT 
      COALESCE(SUM(agreed_wage), 0) as total_earned,
      COUNT(DISTINCT work_date) as work_days,
      COALESCE(SUM(working_hours), 0) as total_hours
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
  `).get(userId, startDate, endDate);

  const weekPayments = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM payments
    WHERE user_id = ? AND is_deleted = 0 AND payment_date >= ? AND payment_date <= ?
  `).get(userId, startDate, endDate);

  return {
    start_date: startDate,
    end_date: endDate,
    daily: dailyEntries,
    summary: {
      total_earned: weekTotal.total_earned,
      total_paid: weekPayments.total,
      pending: Math.max(0, weekTotal.total_earned - weekPayments.total),
      work_days: weekTotal.work_days,
      total_hours: Math.round(weekTotal.total_hours * 100) / 100,
    },
  };
}

/**
 * Get monthly breakdown
 */
function getMonthlyBreakdown(userId, monthStr) {
  const db = getDb();
  const currentMonth = monthStr || today().substring(0, 7);
  const { startDate, endDate } = getMonthRange(currentMonth);

  const weeklyBreakdown = db.prepare(`
    SELECT 
      strftime('%W', work_date) as week_number,
      MIN(work_date) as week_start,
      MAX(work_date) as week_end,
      COUNT(DISTINCT work_date) as work_days,
      COALESCE(SUM(agreed_wage), 0) as total_wage,
      COALESCE(SUM(working_hours), 0) as total_hours
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
    GROUP BY strftime('%W', work_date)
    ORDER BY week_number
  `).all(userId, startDate, endDate);

  const monthTotal = db.prepare(`
    SELECT 
      COALESCE(SUM(agreed_wage), 0) as total_earned,
      COUNT(DISTINCT work_date) as work_days,
      COALESCE(SUM(working_hours), 0) as total_hours
    FROM work_entries
    WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
  `).get(userId, startDate, endDate);

  const monthPayments = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM payments
    WHERE user_id = ? AND is_deleted = 0 AND payment_date >= ? AND payment_date <= ?
  `).get(userId, startDate, endDate);

  // Employer-wise for this month
  const employerBreakdown = db.prepare(`
    SELECT 
      e.name as employer_name,
      COUNT(DISTINCT w.work_date) as work_days,
      COALESCE(SUM(w.agreed_wage), 0) as total_wage
    FROM work_entries w
    JOIN employers e ON w.employer_id = e.id
    WHERE w.user_id = ? AND w.is_deleted = 0 AND w.work_date >= ? AND w.work_date <= ?
    GROUP BY e.id
    ORDER BY total_wage DESC
  `).all(userId, startDate, endDate);

  return {
    month: currentMonth,
    start_date: startDate,
    end_date: endDate,
    weekly: weeklyBreakdown,
    employer_breakdown: employerBreakdown,
    summary: {
      total_earned: monthTotal.total_earned,
      total_paid: monthPayments.total,
      pending: Math.max(0, monthTotal.total_earned - monthPayments.total),
      work_days: monthTotal.work_days,
      total_hours: Math.round(monthTotal.total_hours * 100) / 100,
    },
  };
}

/**
 * Get chart data for earnings visualization
 */
function getEarningsChart(userId, period = 'weekly') {
  const db = getDb();
  const todayDate = today();

  if (period === 'weekly') {
    // Last 8 weeks
    const labels = [];
    const earnings = [];
    const payments = [];

    for (let i = 7; i >= 0; i--) {
      const date = new Date(todayDate);
      date.setDate(date.getDate() - i * 7);
      const dateStr = date.toISOString().substring(0, 10);
      const { startDate, endDate } = getWeekRange(dateStr);

      labels.push(startDate);

      const weekEarning = db.prepare(`
        SELECT COALESCE(SUM(agreed_wage), 0) as total
        FROM work_entries
        WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
      `).get(userId, startDate, endDate);
      earnings.push(weekEarning.total);

      const weekPayment = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as total
        FROM payments
        WHERE user_id = ? AND is_deleted = 0 AND payment_date >= ? AND payment_date <= ?
      `).get(userId, startDate, endDate);
      payments.push(weekPayment.total);
    }

    return { labels, earnings, payments, period };
  }

  // Monthly - last 6 months
  const labels = [];
  const earnings = [];
  const payments = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date(todayDate);
    date.setMonth(date.getMonth() - i);
    const monthStr = date.toISOString().substring(0, 7);
    const { startDate, endDate } = getMonthRange(monthStr);

    labels.push(monthStr);

    const monthEarning = db.prepare(`
      SELECT COALESCE(SUM(agreed_wage), 0) as total
      FROM work_entries
      WHERE user_id = ? AND is_deleted = 0 AND work_date >= ? AND work_date <= ?
    `).get(userId, startDate, endDate);
    earnings.push(monthEarning.total);

    const monthPayment = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM payments
      WHERE user_id = ? AND is_deleted = 0 AND payment_date >= ? AND payment_date <= ?
    `).get(userId, startDate, endDate);
    payments.push(monthPayment.total);
  }

  return { labels, earnings, payments, period };
}

module.exports = {
  getSummary,
  getWeeklyBreakdown,
  getMonthlyBreakdown,
  getEarningsChart,
};
