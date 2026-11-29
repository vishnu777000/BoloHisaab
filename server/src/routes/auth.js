/**
 * Auth Routes
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/demo
 * POST /api/auth/logout
 * GET  /api/auth/me
 */
const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const { authenticate } = require('../middleware/auth');
const { validateRegistration, validateLogin } = require('../middleware/validation');

// Register new user
router.post('/register', validateRegistration, (req, res, next) => {
  try {
    const { name, phone, password, preferred_language, work_type, location, default_daily_wage } = req.body;

    const result = authService.register({
      name, phone, password, preferred_language, work_type, location, default_daily_wage,
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// Login
router.post('/login', validateLogin, (req, res, next) => {
  try {
    const { phone, password } = req.body;
    const result = authService.login(phone, password);

    res.json({
      success: true,
      message: 'Login successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// Demo login
router.post('/demo', (req, res, next) => {
  try {
    const result = authService.demoLogin();

    res.json({
      success: true,
      message: 'Demo login successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// Logout (client-side token removal, server just acknowledges)
router.post('/logout', authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully',
  });
});

// Get current user
router.get('/me', authenticate, (req, res, next) => {
  try {
    const user = authService.getCurrentUser(req.user.id);

    res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
