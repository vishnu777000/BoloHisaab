/**
 * Authentication Service
 * Handles user registration, login, JWT token management
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../config/database');
const config = require('../config/config');
const { generateId, now } = require('../utils/helpers');

/**
 * Register a new user
 * @param {Object} data - { name, phone, password, preferred_language, work_type, location, default_daily_wage }
 * @returns {Object} User and token
 */
function register(data) {
  const db = getDb();

  // Check if phone already exists
  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(data.phone);
  if (existing) {
    const error = new Error('Phone number already registered');
    error.statusCode = 409;
    throw error;
  }

  const id = generateId();
  const passwordHash = bcrypt.hashSync(data.password, 10);
  const timestamp = now();

  const stmt = db.prepare(`
    INSERT INTO users (id, name, phone, password_hash, preferred_language, work_type, location, default_daily_wage, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    data.name,
    data.phone,
    passwordHash,
    data.preferred_language || 'te',
    data.work_type || null,
    data.location || null,
    data.default_daily_wage || 0,
    timestamp,
    timestamp
  );

  const user = db.prepare('SELECT id, name, phone, preferred_language, work_type, location, default_daily_wage, profile_photo, created_at FROM users WHERE id = ?').get(id);
  const token = generateToken(user.id);

  return { user, token };
}

/**
 * Login with phone and password
 * @param {string} phone
 * @param {string} password
 * @returns {Object} User and token
 */
function login(phone, password) {
  const db = getDb();

  const user = db.prepare('SELECT * FROM users WHERE phone = ? AND is_active = 1').get(phone);
  if (!user) {
    const error = new Error('Invalid phone number or password');
    error.statusCode = 401;
    throw error;
  }

  const isValidPassword = bcrypt.compareSync(password, user.password_hash);
  if (!isValidPassword) {
    const error = new Error('Invalid phone number or password');
    error.statusCode = 401;
    throw error;
  }

  const token = generateToken(user.id);

  // Remove sensitive fields
  delete user.password_hash;

  return { user, token };
}

/**
 * Demo login - creates or retrieves demo user with sample data
 * @returns {Object} User and token
 */
function demoLogin() {
  const db = getDb();
  const demoService = require('./demoService');

  let user = db.prepare('SELECT * FROM users WHERE phone = ?').get(config.demo.phone);

  if (!user) {
    // Create demo user and seed data
    demoService.createDemoData();
    user = db.prepare('SELECT * FROM users WHERE phone = ?').get(config.demo.phone);
  }

  const token = generateToken(user.id);
  delete user.password_hash;

  return { user, token };
}

/**
 * Get current user profile
 * @param {string} userId
 * @returns {Object} User profile
 */
function getCurrentUser(userId) {
  const db = getDb();
  const user = db.prepare(`
    SELECT id, name, phone, preferred_language, work_type, location, default_daily_wage, 
           profile_photo, notification_preferences, created_at, updated_at
    FROM users WHERE id = ? AND is_active = 1
  `).get(userId);

  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  // Parse JSON fields
  if (user.notification_preferences) {
    try {
      user.notification_preferences = JSON.parse(user.notification_preferences);
    } catch (e) {
      user.notification_preferences = { sms: true, push: true };
    }
  }

  return user;
}

/**
 * Generate JWT token
 * @param {string} userId
 * @returns {string} JWT token
 */
function generateToken(userId) {
  return jwt.sign({ userId }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
}

module.exports = {
  register,
  login,
  demoLogin,
  getCurrentUser,
  generateToken,
};
