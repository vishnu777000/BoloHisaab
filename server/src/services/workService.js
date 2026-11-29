/**
 * Work Entry Service
 * Handles CRUD operations for work entries with audit logging
 */
const { getDb } = require('../config/database');
const { generateId, now, calculateWorkingHours } = require('../utils/helpers');

/**
 * Get work entries for a user with optional filters
 * @param {string} userId
 * @param {Object} filters - { startDate, endDate, employer_id, status, page, limit }
 * @returns {Object} { entries, total, page, limit }
 */
function getWorkEntries(userId, filters = {}) {
  const db = getDb();
  let query = `
    SELECT w.*, e.name as employer_name
    FROM work_entries w
    LEFT JOIN employers e ON w.employer_id = e.id
    WHERE w.user_id = ? AND w.is_deleted = 0
  `;
  const params = [userId];

  if (filters.startDate) {
    query += ' AND w.work_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    query += ' AND w.work_date <= ?';
    params.push(filters.endDate);
  }
  if (filters.employer_id) {
    query += ' AND w.employer_id = ?';
    params.push(filters.employer_id);
  }
  if (filters.status) {
    query += ' AND w.status = ?';
    params.push(filters.status);
  }

  // Count total
  const countQuery = query.replace('SELECT w.*, e.name as employer_name', 'SELECT COUNT(*) as total');
  const { total } = db.prepare(countQuery).get(...params);

  // Add ordering and pagination
  query += ' ORDER BY w.work_date DESC, w.created_at DESC';

  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(filters.limit, 10) || 20));
  const offset = (page - 1) * limit;

  query += ' LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const entries = db.prepare(query).all(...params);

  return { entries, total, page, limit };
}

/**
 * Get a single work entry by ID
 * @param {string} userId
 * @param {string} entryId
 * @returns {Object} Work entry
 */
function getWorkEntry(userId, entryId) {
  const db = getDb();
  const entry = db.prepare(`
    SELECT w.*, e.name as employer_name
    FROM work_entries w
    LEFT JOIN employers e ON w.employer_id = e.id
    WHERE w.id = ? AND w.user_id = ? AND w.is_deleted = 0
  `).get(entryId, userId);

  if (!entry) {
    const error = new Error('Work entry not found');
    error.statusCode = 404;
    throw error;
  }

  return entry;
}

/**
 * Create a new work entry
 * @param {string} userId
 * @param {Object} data
 * @returns {Object} Created work entry
 */
function createWorkEntry(userId, data) {
  const db = getDb();
  const id = generateId();
  const timestamp = now();

  // Calculate working hours if start and end times are provided
  let workingHours = data.working_hours || null;
  if (data.start_time && data.end_time) {
    workingHours = calculateWorkingHours(data.start_time, data.end_time, data.break_duration || 0);
  }

  const stmt = db.prepare(`
    INSERT INTO work_entries (id, user_id, employer_id, work_date, start_time, end_time, break_duration, 
      working_hours, wage_type, agreed_wage, status, notes, sync_status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    userId,
    data.employer_id || null,
    data.work_date,
    data.start_time || null,
    data.end_time || null,
    data.break_duration || 0,
    workingHours,
    data.wage_type || 'daily',
    data.agreed_wage,
    data.status || 'pending',
    data.notes || null,
    data.sync_status || 'synced',
    timestamp,
    timestamp
  );

  return getWorkEntry(userId, id);
}

/**
 * Update a work entry with audit logging
 * @param {string} userId
 * @param {string} entryId
 * @param {Object} data
 * @returns {Object} Updated work entry
 */
function updateWorkEntry(userId, entryId, data) {
  const db = getDb();

  // Get current entry for audit log
  const current = getWorkEntry(userId, entryId);

  const timestamp = now();

  // Calculate working hours if times changed
  let workingHours = data.working_hours !== undefined ? data.working_hours : current.working_hours;
  const startTime = data.start_time !== undefined ? data.start_time : current.start_time;
  const endTime = data.end_time !== undefined ? data.end_time : current.end_time;
  const breakDuration = data.break_duration !== undefined ? data.break_duration : current.break_duration;

  if (startTime && endTime) {
    workingHours = calculateWorkingHours(startTime, endTime, breakDuration);
  }

  const updateTransaction = db.transaction(() => {
    db.prepare(`
      UPDATE work_entries SET
        employer_id = COALESCE(?, employer_id),
        work_date = COALESCE(?, work_date),
        start_time = ?,
        end_time = ?,
        break_duration = ?,
        working_hours = ?,
        wage_type = COALESCE(?, wage_type),
        agreed_wage = COALESCE(?, agreed_wage),
        status = COALESCE(?, status),
        notes = ?,
        updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(
      data.employer_id,
      data.work_date,
      startTime,
      endTime,
      breakDuration,
      workingHours,
      data.wage_type,
      data.agreed_wage,
      data.status,
      data.notes !== undefined ? data.notes : current.notes,
      timestamp,
      entryId,
      userId
    );

    // Create audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, entity_type, entity_id, action, previous_value, new_value, created_at)
      VALUES (?, ?, 'work_entry', ?, 'update', ?, ?, ?)
    `).run(
      generateId(),
      userId,
      entryId,
      JSON.stringify(current),
      JSON.stringify(data),
      timestamp
    );
  });

  updateTransaction();

  return getWorkEntry(userId, entryId);
}

/**
 * Soft delete a work entry
 * @param {string} userId
 * @param {string} entryId
 */
function deleteWorkEntry(userId, entryId) {
  const db = getDb();

  const current = getWorkEntry(userId, entryId);
  const timestamp = now();

  const deleteTransaction = db.transaction(() => {
    db.prepare('UPDATE work_entries SET is_deleted = 1, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(timestamp, entryId, userId);

    db.prepare(`
      INSERT INTO audit_logs (id, user_id, entity_type, entity_id, action, previous_value, new_value, created_at)
      VALUES (?, ?, 'work_entry', ?, 'delete', ?, NULL, ?)
    `).run(generateId(), userId, entryId, JSON.stringify(current), timestamp);
  });

  deleteTransaction();
}

module.exports = {
  getWorkEntries,
  getWorkEntry,
  createWorkEntry,
  updateWorkEntry,
  deleteWorkEntry,
};
