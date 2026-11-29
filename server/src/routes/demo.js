/**
 * Demo Routes
 * POST /api/demo/reset
 * GET  /api/demo/status
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const demoService = require('../services/demoService');

// Reset demo data
router.post('/reset', authenticate, (req, res, next) => {
  try {
    if (!demoService.isDemoUser(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Only demo user can reset demo data',
      });
    }

    demoService.resetDemoData();

    res.json({
      success: true,
      message: 'Demo data reset successfully',
    });
  } catch (error) {
    next(error);
  }
});

// Check if current user is demo user
router.get('/status', authenticate, (req, res, next) => {
  try {
    const isDemo = demoService.isDemoUser(req.user.id);

    res.json({
      success: true,
      data: {
        is_demo: isDemo,
        demo_phone: isDemo ? '9999999999' : null,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
