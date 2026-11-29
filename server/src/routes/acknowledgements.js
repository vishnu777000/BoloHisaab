/**
 * Acknowledgement Routes
 * GET  /api/acknowledgements
 * POST /api/acknowledgements
 * PUT  /api/acknowledgements/:id
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { generateId, now } = require('../utils/helpers');

// List acknowledgements
router.get('/', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    let query = `
      SELECT a.*, e.name as employer_name,
        w.work_date, w.agreed_wage, w.working_hours,
        p.amount as payment_amount, p.payment_date
      FROM acknowledgements a
      JOIN employers e ON a.employer_id = e.id
      LEFT JOIN work_entries w ON a.work_entry_id = w.id
      LEFT JOIN payments p ON a.payment_id = p.id
      WHERE a.user_id = ?
    `;
    const params = [req.user.id];

    if (req.query.status) {
      query += ' AND a.acknowledgement_status = ?';
      params.push(req.query.status);
    }
    if (req.query.employer_id) {
      query += ' AND a.employer_id = ?';
      params.push(req.query.employer_id);
    }

    query += ' ORDER BY a.created_at DESC';

    const acknowledgements = db.prepare(query).all(...params);

    res.json({ success: true, data: acknowledgements });
  } catch (error) {
    next(error);
  }
});

// Create acknowledgement request
router.post('/', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    const { work_entry_id, payment_id, employer_id, notes } = req.body;

    if (!employer_id) {
      return res.status(400).json({ success: false, message: 'Employer ID is required' });
    }

    // Verify employer belongs to user
    const employer = db.prepare('SELECT id FROM employers WHERE id = ? AND user_id = ?')
      .get(employer_id, req.user.id);
    if (!employer) {
      return res.status(404).json({ success: false, message: 'Employer not found' });
    }

    const id = generateId();
    const timestamp = now();

    db.prepare(`
      INSERT INTO acknowledgements (id, work_entry_id, payment_id, employer_id, user_id, 
        acknowledgement_status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, work_entry_id || null, payment_id || null, employer_id, req.user.id, notes || null, timestamp);

    const ack = db.prepare(`
      SELECT a.*, e.name as employer_name
      FROM acknowledgements a
      JOIN employers e ON a.employer_id = e.id
      WHERE a.id = ?
    `).get(id);

    res.status(201).json({
      success: true,
      message: 'Acknowledgement request created',
      data: ack,
    });
  } catch (error) {
    next(error);
  }
});

// Update acknowledgement status
router.put('/:id', authenticate, (req, res, next) => {
  try {
    const db = getDb();
    const { acknowledgement_status, notes } = req.body;

    const existing = db.prepare('SELECT * FROM acknowledgements WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Acknowledgement not found' });
    }

    const validStatuses = ['pending', 'acknowledged', 'disputed', 'resolved'];
    if (acknowledgement_status && !validStatuses.includes(acknowledgement_status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Valid: ${validStatuses.join(', ')}`,
      });
    }

    const timestamp = now();
    const acknowledgedAt = acknowledgement_status === 'acknowledged' ? timestamp : existing.acknowledged_at;

    db.prepare(`
      UPDATE acknowledgements SET
        acknowledgement_status = COALESCE(?, acknowledgement_status),
        notes = COALESCE(?, notes),
        acknowledged_at = ?
      WHERE id = ? AND user_id = ?
    `).run(acknowledgement_status, notes, acknowledgedAt, req.params.id, req.user.id);

    const updated = db.prepare(`
      SELECT a.*, e.name as employer_name
      FROM acknowledgements a
      JOIN employers e ON a.employer_id = e.id
      WHERE a.id = ?
    `).get(req.params.id);

    res.json({
      success: true,
      message: 'Acknowledgement updated successfully',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
