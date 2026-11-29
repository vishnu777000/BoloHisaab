/**
 * Employer Routes
 * GET  /api/employers
 * POST /api/employers
 * PUT  /api/employers/:id
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { validateEmployer } = require('../middleware/validation');
const { getDb } = require('../config/database');
const { generateId, now } = require('../utils/helpers');

// List employers
router.get('/', authenticate, (req, res, next) => {
  try {
    const db = getDb();

    const employers = db.prepare(`
      SELECT e.*,
        (SELECT COUNT(*) FROM work_entries w WHERE w.employer_id = e.id AND w.is_deleted = 0) as total_work_entries,
        (SELECT COALESCE(SUM(w.agreed_wage), 0) FROM work_entries w WHERE w.employer_id = e.id AND w.is_deleted = 0) as total_earned,
        (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.employer_id = e.id AND p.is_deleted = 0) as total_paid
      FROM employers e
      WHERE e.user_id = ? AND e.is_active = 1
      ORDER BY e.created_at DESC
    `).all(req.user.id);

    // Add pending calculation
    for (const emp of employers) {
      emp.total_pending = Math.max(0, emp.total_earned - emp.total_paid);
    }

    res.json({ success: true, data: employers });
  } catch (error) {
    next(error);
  }
});

// Create employer
router.post('/', authenticate, validateEmployer, (req, res, next) => {
  try {
    const db = getDb();
    const id = generateId();

    db.prepare(`
      INSERT INTO employers (id, user_id, name, contact, location, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, req.user.id, req.body.name, req.body.contact || null, req.body.location || null, now());

    const employer = db.prepare('SELECT * FROM employers WHERE id = ?').get(id);

    res.status(201).json({
      success: true,
      message: 'Employer added successfully',
      data: employer,
    });
  } catch (error) {
    next(error);
  }
});

// Update employer
router.put('/:id', authenticate, (req, res, next) => {
  try {
    const db = getDb();

    // Verify ownership
    const existing = db.prepare('SELECT * FROM employers WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Employer not found' });
    }

    db.prepare(`
      UPDATE employers SET
        name = COALESCE(?, name),
        contact = COALESCE(?, contact),
        location = COALESCE(?, location)
      WHERE id = ? AND user_id = ?
    `).run(req.body.name, req.body.contact, req.body.location, req.params.id, req.user.id);

    const updated = db.prepare('SELECT * FROM employers WHERE id = ?').get(req.params.id);

    res.json({
      success: true,
      message: 'Employer updated successfully',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
