/**
 * Analytics Routes
 * GET /api/analytics/summary
 * GET /api/analytics/weekly
 * GET /api/analytics/monthly
 * GET /api/analytics/earnings-chart
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const analyticsService = require('../services/analyticsService');

// Overall summary
router.get('/summary', authenticate, (req, res, next) => {
  try {
    const summary = analyticsService.getSummary(req.user.id);
    res.json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
});

// Weekly breakdown
router.get('/weekly', authenticate, (req, res, next) => {
  try {
    const result = analyticsService.getWeeklyBreakdown(req.user.id, req.query.date);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Monthly breakdown
router.get('/monthly', authenticate, (req, res, next) => {
  try {
    const result = analyticsService.getMonthlyBreakdown(req.user.id, req.query.month);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Earnings chart data
router.get('/earnings-chart', authenticate, (req, res, next) => {
  try {
    const period = req.query.period || 'weekly';
    const result = analyticsService.getEarningsChart(req.user.id, period);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
