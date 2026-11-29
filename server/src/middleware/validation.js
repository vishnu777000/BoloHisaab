/**
 * Input Validation Middleware
 */
const { isValidPhone, isValidDate, isValidTime, getMessage } = require('../utils/helpers');

/**
 * Validate registration input
 */
function validateRegistration(req, res, next) {
  const { name, phone, password } = req.body;
  const errors = [];

  if (!name || name.trim().length < 2) {
    errors.push('Name must be at least 2 characters');
  }
  if (!phone || !isValidPhone(phone)) {
    errors.push('Valid 10-digit Indian phone number is required');
  }
  if (!password || password.length < 6) {
    errors.push('Password must be at least 6 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  req.body.name = name.trim();
  req.body.phone = phone.trim();
  next();
}

/**
 * Validate login input
 */
function validateLogin(req, res, next) {
  const { phone, password } = req.body;
  const errors = [];

  if (!phone || !isValidPhone(phone)) {
    errors.push('Valid 10-digit phone number is required');
  }
  if (!password) {
    errors.push('Password is required');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  next();
}

/**
 * Validate work entry input
 */
function validateWorkEntry(req, res, next) {
  const { work_date, agreed_wage } = req.body;
  const errors = [];

  if (!work_date || !isValidDate(work_date)) {
    errors.push('Valid work date (YYYY-MM-DD) is required');
  }
  if (agreed_wage == null || isNaN(agreed_wage) || Number(agreed_wage) < 0) {
    errors.push('Valid agreed wage is required');
  }
  if (req.body.start_time && !isValidTime(req.body.start_time)) {
    errors.push('Start time must be in HH:MM format');
  }
  if (req.body.end_time && !isValidTime(req.body.end_time)) {
    errors.push('End time must be in HH:MM format');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  req.body.agreed_wage = Number(req.body.agreed_wage);
  next();
}

/**
 * Validate payment input
 */
function validatePayment(req, res, next) {
  const { amount, payment_date } = req.body;
  const errors = [];

  if (amount == null || isNaN(amount) || Number(amount) <= 0) {
    errors.push('Valid payment amount is required');
  }
  if (!payment_date || !isValidDate(payment_date)) {
    errors.push('Valid payment date (YYYY-MM-DD) is required');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  req.body.amount = Number(req.body.amount);
  next();
}

/**
 * Validate advance input
 */
function validateAdvance(req, res, next) {
  const { amount, advance_date } = req.body;
  const errors = [];

  if (amount == null || isNaN(amount) || Number(amount) <= 0) {
    errors.push('Valid advance amount is required');
  }
  if (!advance_date || !isValidDate(advance_date)) {
    errors.push('Valid advance date (YYYY-MM-DD) is required');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  req.body.amount = Number(req.body.amount);
  next();
}

/**
 * Validate employer input
 */
function validateEmployer(req, res, next) {
  const { name } = req.body;
  const errors = [];

  if (!name || name.trim().length < 2) {
    errors.push('Employer name must be at least 2 characters');
  }

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join('. '), errors });
  }

  req.body.name = name.trim();
  next();
}

module.exports = {
  validateRegistration,
  validateLogin,
  validateWorkEntry,
  validatePayment,
  validateAdvance,
  validateEmployer,
};
