/**
 * Work Entry Routes
 * GET    /api/work-entries
 * GET    /api/work-entries/:id
 * POST   /api/work-entries
 * PUT    /api/work-entries/:id
 * DELETE /api/work-entries/:id
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validateWorkEntry } = require('../middleware/validation');
const workService = require('../services/workService');

// List work entries with filters
router.get('/', authenticate, (req, res, next) => {
  try {
    const filters = {
      startDate: req.query.startDate || req.query.start_date,
      endDate: req.query.endDate || req.query.end_date,
      employer_id: req.query.employer_id,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
    };

    const result = workService.getWorkEntries(req.user.id, filters);

    res.json({
      success: true,
      data: result.entries,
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

// Get single work entry
router.get('/:id', authenticate, (req, res, next) => {
  try {
    const entry = workService.getWorkEntry(req.user.id, req.params.id);

    res.json({ success: true, data: entry });
  } catch (error) {
    next(error);
  }
});

// Create work entry
router.post('/', authenticate, validateWorkEntry, (req, res, next) => {
  try {
    const entry = workService.createWorkEntry(req.user.id, req.body);

    res.status(201).json({
      success: true,
      message: 'Work entry created successfully',
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

// Update work entry
router.put('/:id', authenticate, (req, res, next) => {
  try {
    const entry = workService.updateWorkEntry(req.user.id, req.params.id, req.body);

    res.json({
      success: true,
      message: 'Work entry updated successfully',
      data: entry,
    });
  } catch (error) {
    next(error);
  }
});

// Delete work entry (soft delete)
router.delete('/:id', authenticate, (req, res, next) => {
  try {
    workService.deleteWorkEntry(req.user.id, req.params.id);

    res.json({
      success: true,
      message: 'Work entry deleted successfully',
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
