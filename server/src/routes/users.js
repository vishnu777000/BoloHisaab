/**
 * User Routes
 * GET  /api/users/profile
 * PUT  /api/users/profile
 * PUT  /api/users/language
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { now, generateId } = require('../utils/helpers');

// Get user profile
router.get('/profile', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    const user = db.prepare(`
      SELECT id, name, phone, preferred_language, work_type, location, default_daily_wage,
             profile_photo, notification_preferences, created_at, updated_at
      FROM users WHERE id = ? AND is_active = 1
    `).get(req.user.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Parse JSON fields
    if (user.notification_preferences) {
      try {
        user.notification_preferences = JSON.parse(user.notification_preferences);
      } catch (e) {
        user.notification_preferences = { sms: true, push: true };
      }
    }

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
});

// Update user profile
router.put('/profile', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    const { name, work_type, location, default_daily_wage, profile_photo, notification_preferences } = req.body;
    const timestamp = now();

    // Get current profile for audit
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

    let notifPrefs = current.notification_preferences;
    if (notification_preferences) {
      notifPrefs = typeof notification_preferences === 'string'
        ? notification_preferences
        : JSON.stringify(notification_preferences);
    }

    db.prepare(`
      UPDATE users SET
        name = COALESCE(?, name),
        work_type = COALESCE(?, work_type),
        location = COALESCE(?, location),
        default_daily_wage = COALESCE(?, default_daily_wage),
        profile_photo = COALESCE(?, profile_photo),
        notification_preferences = ?,
        updated_at = ?
      WHERE id = ?
    `).run(name, work_type, location, default_daily_wage, profile_photo, notifPrefs, timestamp, req.user.id);

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, entity_type, entity_id, action, previous_value, new_value, created_at)
      VALUES (?, ?, 'user', ?, 'update', ?, ?, ?)
    `).run(generateId(), req.user.id, req.user.id, JSON.stringify({ name: current.name, work_type: current.work_type, location: current.location }), JSON.stringify(req.body), timestamp);

    // Return updated profile
    const updated = db.prepare(`
      SELECT id, name, phone, preferred_language, work_type, location, default_daily_wage,
             profile_photo, notification_preferences, created_at, updated_at
      FROM users WHERE id = ?
    `).get(req.user.id);

    if (updated.notification_preferences) {
      try {
        updated.notification_preferences = JSON.parse(updated.notification_preferences);
      } catch (e) {
        updated.notification_preferences = { sms: true, push: true };
      }
    }

    res.json({ success: true, message: 'Profile updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
});

// Update language preference
router.put('/language', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    const { language } = req.body;

    if (!language || !['en', 'hi', 'te'].includes(language)) {
      return res.status(400).json({ success: false, message: 'Invalid language. Supported: en, hi, te' });
    }

    db.prepare('UPDATE users SET preferred_language = ?, updated_at = ? WHERE id = ?')
      .run(language, now(), req.user.id);

    res.json({ success: true, message: 'Language updated successfully', data: { preferred_language: language } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
