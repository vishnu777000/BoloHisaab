/**
 * Payment Routes
 * GET  /api/payments
 * GET  /api/payments/:id
 * POST /api/payments
 * PUT  /api/payments/:id
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validatePayment } = require('../middleware/validation');
const paymentService = require('../services/paymentService');

// List payments
router.get('/', authenticate, (req, res, next) => {
  try {
    const filters = {
      startDate: req.query.startDate || req.query.start_date,
      endDate: req.query.endDate || req.query.end_date,
      employer_id: req.query.employer_id,
      payment_type: req.query.payment_type,
      verification_status: req.query.verification_status,
      page: req.query.page,
      limit: req.query.limit,
    };

    const result = paymentService.getPayments(req.user.id, filters);

    res.json({
      success: true,
      data: result.payments,
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

// Get single payment with allocations
router.get('/:id', authenticate, (req, res, next) => {
  try {
    const payment = paymentService.getPayment(req.user.id, req.params.id);
    res.json({ success: true, data: payment });
  } catch (error) {
    next(error);
  }
});

// Create payment with optional allocations
router.post('/', authenticate, validatePayment, (req, res, next) => {
  try {
    const payment = paymentService.createPayment(req.user.id, req.body);

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: payment,
    });
  } catch (error) {
    next(error);
  }
});

// Update payment
router.put('/:id', authenticate, (req, res, next) => {
  try {
    const payment = paymentService.updatePayment(req.user.id, req.params.id, req.body);

    res.json({
      success: true,
      message: 'Payment updated successfully',
      data: payment,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
