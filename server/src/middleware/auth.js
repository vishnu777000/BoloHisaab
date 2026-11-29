/**
 * JWT Authentication Middleware
 */
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const { getDb } = require('../config/database');
const { getMessage } = require('../utils/helpers');

/**
 * Authenticate user via JWT token
 */
function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: getMessage('unauthorized', req.language),
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, config.jwt.secret);

    const db = getDb();
    const user = db.prepare('SELECT id, name, phone, preferred_language, work_type, location, default_daily_wage, profile_photo, notification_preferences, is_active, created_at FROM users WHERE id = ? AND is_active = 1').get(decoded.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: getMessage('unauthorized', req.language),
      });
    }

    req.user = user;
    req.language = user.preferred_language || 'en';
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired. Please login again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: getMessage('unauthorized', 'en'),
    });
  }
}

/**
 * Optional authentication - sets req.user if token is valid but doesn't block
 */
function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, config.jwt.secret);
      const db = getDb();
      const user = db.prepare('SELECT id, name, phone, preferred_language FROM users WHERE id = ? AND is_active = 1').get(decoded.userId);
      if (user) {
        req.user = user;
        req.language = user.preferred_language || 'en';
      }
    }
  } catch (e) {
    // Silently ignore invalid tokens
  }
  next();
}

module.exports = { authenticate, optionalAuth };
