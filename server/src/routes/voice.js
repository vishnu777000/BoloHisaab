/**
 * Voice Routes
 * POST /api/voice/process
 * GET  /api/voice/sessions
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const voiceService = require('../services/voiceService');

// Process voice text
router.post('/process', authenticate, (req, res, next) => {
  try {
    const rawText = req.body.text || req.body.transcript;

    if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Text input is required',
      });
    }

    const result = voiceService.processVoiceText(req.user.id, rawText.trim());

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// Get voice sessions history
router.get('/sessions', authenticate, (req, res, next) => {
  try {
    const filters = {
      intent: req.query.intent,
      page: req.query.page,
      limit: req.query.limit,
    };

    const sessions = voiceService.getVoiceSessions(req.user.id, filters);

    res.json({
      success: true,
      data: sessions,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
