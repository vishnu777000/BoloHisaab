/**
 * Payment Service
 * Handles payment CRUD and allocation operations
 */
const { getDb } = require('../config/database');
const { generateId, now } = require('../utils/helpers');

/**
 * Get payments for a user with optional filters
 */
function getPayments(userId, filters = {}) {
  const db = getDb();
  let query = `
    SELECT p.*, e.name as employer_name
    FROM payments p
    LEFT JOIN employers e ON p.employer_id = e.id
    WHERE p.user_id = ? AND p.is_deleted = 0
  `;
  const params = [userId];

  if (filters.startDate) {
    query += ' AND p.payment_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    query += ' AND p.payment_date <= ?';
    params.push(filters.endDate);
  }
  if (filters.employer_id) {
    query += ' AND p.employer_id = ?';
    params.push(filters.employer_id);
  }
  if (filters.payment_type) {
    query += ' AND p.payment_type = ?';
    params.push(filters.payment_type);
  }
  if (filters.verification_status) {
    query += ' AND p.verification_status = ?';
    params.push(filters.verification_status);
  }

  const countQuery = query.replace('SELECT p.*, e.name as employer_name', 'SELECT COUNT(*) as total');
  const { total } = db.prepare(countQuery).get(...params);

  query += ' ORDER BY p.payment_date DESC, p.created_at DESC';

  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(filters.limit, 10) || 20));
  const offset = (page - 1) * limit;
  query += ' LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const payments = db.prepare(query).all(...params);

  return { payments, total, page, limit };
}

/**
 * Get a single payment with its allocations
 */
function getPayment(userId, paymentId) {
  const db = getDb();

  const payment = db.prepare(`
    SELECT p.*, e.name as employer_name
    FROM payments p
    LEFT JOIN employers e ON p.employer_id = e.id
    WHERE p.id = ? AND p.user_id = ? AND p.is_deleted = 0
  `).get(paymentId, userId);

  if (!payment) {
    const error = new Error('Payment not found');
    error.statusCode = 404;
    throw error;
  }

  // Get allocations
  payment.allocations = db.prepare(`
    SELECT pa.*, w.work_date, w.agreed_wage, w.status as work_status
    FROM payment_allocations pa
    JOIN work_entries w ON pa.work_entry_id = w.id
    WHERE pa.payment_id = ?
  `).all(paymentId);

  return payment;
}

/**
 * Create a payment with optional allocations
 */
function createPayment(userId, data) {
  const db = getDb();
  const id = generateId();
  const timestamp = now();

  const createTransaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO payments (id, user_id, employer_id, amount, payment_date, payment_method, 
        payment_type, notes, verification_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, userId, data.employer_id || null, data.amount, data.payment_date,
      data.payment_method || null, data.payment_type || 'wage',
      data.notes || null, data.verification_status || 'worker_reported', timestamp
    );

    // Create allocations if provided
    if (data.allocations && Array.isArray(data.allocations)) {
      const allocStmt = db.prepare(`
        INSERT INTO payment_allocations (id, payment_id, work_entry_id, allocated_amount)
        VALUES (?, ?, ?, ?)
      `);

      for (const alloc of data.allocations) {
        allocStmt.run(generateId(), id, alloc.work_entry_id, alloc.allocated_amount);

        // Update work entry status to 'paid' if fully allocated
        const workEntry = db.prepare('SELECT agreed_wage FROM work_entries WHERE id = ? AND user_id = ?')
          .get(alloc.work_entry_id, userId);
        if (workEntry) {
          const totalAllocated = db.prepare(`
            SELECT COALESCE(SUM(allocated_amount), 0) as total
            FROM payment_allocations pa
            JOIN payments p ON pa.payment_id = p.id
            WHERE pa.work_entry_id = ? AND p.is_deleted = 0
          `).get(alloc.work_entry_id);

          if (totalAllocated.total >= workEntry.agreed_wage) {
            db.prepare("UPDATE work_entries SET status = 'paid', updated_at = ? WHERE id = ?")
              .run(timestamp, alloc.work_entry_id);
          } else if (totalAllocated.total > 0) {
            db.prepare("UPDATE work_entries SET status = 'partial', updated_at = ? WHERE id = ?")
              .run(timestamp, alloc.work_entry_id);
          }
        }
      }
    }
  });

  createTransaction();

  return getPayment(userId, id);
}

/**
 * Update a payment
 */
function updatePayment(userId, paymentId, data) {
  const db = getDb();

  const current = getPayment(userId, paymentId);
  const timestamp = now();

  const updateTransaction = db.transaction(() => {
    db.prepare(`
      UPDATE payments SET
        employer_id = COALESCE(?, employer_id),
        amount = COALESCE(?, amount),
        payment_date = COALESCE(?, payment_date),
        payment_method = COALESCE(?, payment_method),
        payment_type = COALESCE(?, payment_type),
        notes = ?,
        verification_status = COALESCE(?, verification_status)
      WHERE id = ? AND user_id = ?
    `).run(
      data.employer_id, data.amount, data.payment_date, data.payment_method,
      data.payment_type, data.notes !== undefined ? data.notes : current.notes,
      data.verification_status, paymentId, userId
    );

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, entity_type, entity_id, action, previous_value, new_value, created_at)
      VALUES (?, ?, 'payment', ?, 'update', ?, ?, ?)
    `).run(generateId(), userId, paymentId, JSON.stringify(current), JSON.stringify(data), timestamp);
  });

  updateTransaction();

  return getPayment(userId, paymentId);
}

module.exports = {
  getPayments,
  getPayment,
  createPayment,
  updatePayment,
};
