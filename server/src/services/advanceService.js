/**
 * Advance Service
 * Handles advance/loan management and repayment tracking
 */
const { getDb } = require('../config/database');
const { generateId, now } = require('../utils/helpers');

/**
 * Get advances for a user
 */
function getAdvances(userId, filters = {}) {
  const db = getDb();
  let query = `
    SELECT a.*, e.name as employer_name,
      (a.amount - a.repaid_amount) as remaining_amount
    FROM advances a
    LEFT JOIN employers e ON a.employer_id = e.id
    WHERE a.user_id = ?
  `;
  const params = [userId];

  if (filters.employer_id) {
    query += ' AND a.employer_id = ?';
    params.push(filters.employer_id);
  }
  if (filters.repayment_status) {
    query += ' AND a.repayment_status = ?';
    params.push(filters.repayment_status);
  }

  query += ' ORDER BY a.advance_date DESC';

  const advances = db.prepare(query).all(...params);

  // Calculate totals
  const totalAdvanced = advances.reduce((sum, a) => sum + a.amount, 0);
  const totalRepaid = advances.reduce((sum, a) => sum + a.repaid_amount, 0);
  const totalOutstanding = totalAdvanced - totalRepaid;

  return { advances, totalAdvanced, totalRepaid, totalOutstanding };
}

/**
 * Get a single advance
 */
function getAdvance(userId, advanceId) {
  const db = getDb();
  const advance = db.prepare(`
    SELECT a.*, e.name as employer_name,
      (a.amount - a.repaid_amount) as remaining_amount
    FROM advances a
    LEFT JOIN employers e ON a.employer_id = e.id
    WHERE a.id = ? AND a.user_id = ?
  `).get(advanceId, userId);

  if (!advance) {
    const error = new Error('Advance not found');
    error.statusCode = 404;
    throw error;
  }

  return advance;
}

/**
 * Create a new advance
 */
function createAdvance(userId, data) {
  const db = getDb();
  const id = generateId();
  const timestamp = now();

  db.prepare(`
    INSERT INTO advances (id, user_id, employer_id, amount, advance_date, purpose, repayment_status, repaid_amount, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?)
  `).run(id, userId, data.employer_id || null, data.amount, data.advance_date, data.purpose || null, timestamp);

  return getAdvance(userId, id);
}

/**
 * Update advance repayment
 */
function updateAdvance(userId, advanceId, data) {
  const db = getDb();

  const current = getAdvance(userId, advanceId);
  const timestamp = now();

  const updateTransaction = db.transaction(() => {
    let repaidAmount = current.repaid_amount;

    if (data.repayment_amount) {
      repaidAmount += Number(data.repayment_amount);
      if (repaidAmount > current.amount) {
        repaidAmount = current.amount;
      }
    } else if (data.repaid_amount !== undefined) {
      repaidAmount = Number(data.repaid_amount);
    }

    let repaymentStatus = current.repayment_status;
    if (repaidAmount >= current.amount) {
      repaymentStatus = 'completed';
    } else if (repaidAmount > 0) {
      repaymentStatus = 'partial';
    } else {
      repaymentStatus = 'pending';
    }

    // Allow overriding status
    if (data.repayment_status) {
      repaymentStatus = data.repayment_status;
    }

    db.prepare(`
      UPDATE advances SET
        employer_id = COALESCE(?, employer_id),
        amount = COALESCE(?, amount),
        advance_date = COALESCE(?, advance_date),
        purpose = COALESCE(?, purpose),
        repaid_amount = ?,
        repayment_status = ?
      WHERE id = ? AND user_id = ?
    `).run(
      data.employer_id, data.amount, data.advance_date, data.purpose,
      repaidAmount, repaymentStatus, advanceId, userId
    );

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, entity_type, entity_id, action, previous_value, new_value, created_at)
      VALUES (?, ?, 'advance', ?, 'update', ?, ?, ?)
    `).run(generateId(), userId, advanceId, JSON.stringify(current), JSON.stringify({ ...data, repaid_amount: repaidAmount, repayment_status: repaymentStatus }), timestamp);
  });

  updateTransaction();

  return getAdvance(userId, advanceId);
}

module.exports = {
  getAdvances,
  getAdvance,
  createAdvance,
  updateAdvance,
};
