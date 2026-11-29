/**
 * Advance Routes
 * GET  /api/advances
 * POST /api/advances
 * PUT  /api/advances/:id
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validateAdvance } = require('../middleware/validation');
const advanceService = require('../services/advanceService');

// List advances
router.get('/', authenticate, (req, res, next) => {
  try {
    const filters = {
      employer_id: req.query.employer_id,
      repayment_status: req.query.repayment_status,
    };

    const result = advanceService.getAdvances(req.user.id, filters);

    res.json({
      success: true,
      data: result.advances,
      summary: {
        total_advanced: result.totalAdvanced,
        total_repaid: result.totalRepaid,
        total_outstanding: result.totalOutstanding,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Create advance
router.post('/', authenticate, validateAdvance, (req, res, next) => {
  try {
    const advance = advanceService.createAdvance(req.user.id, req.body);

    res.status(201).json({
      success: true,
      message: 'Advance recorded successfully',
      data: advance,
    });
  } catch (error) {
    next(error);
  }
});

// Update advance (repayment)
router.put('/:id', authenticate, (req, res, next) => {
  try {
    const advance = advanceService.updateAdvance(req.user.id, req.params.id, req.body);

    res.json({
      success: true,
      message: 'Advance updated successfully',
      data: advance,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
