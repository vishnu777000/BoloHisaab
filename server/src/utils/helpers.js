/**
 * Utility helper functions
 */
const { v4: uuidv4 } = require('uuid');

/**
 * Generate a new UUID
 */
function generateId() {
  return uuidv4();
}

/**
 * Get current datetime in ISO format (UTC)
 */
function now() {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

/**
 * Get today's date in YYYY-MM-DD format
 */
function today() {
  return new Date().toISOString().substring(0, 10);
}

/**
 * Calculate working hours between start and end times with break
 * @param {string} startTime - HH:MM format
 * @param {string} endTime - HH:MM format
 * @param {number} breakMinutes - Break duration in minutes
 * @returns {number} Working hours (rounded to 2 decimal places)
 */
function calculateWorkingHours(startTime, endTime, breakMinutes = 0) {
  if (!startTime || !endTime) return null;

  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);

  let totalMinutes = (endH * 60 + endM) - (startH * 60 + startM);
  if (totalMinutes < 0) totalMinutes += 24 * 60; // Handle overnight

  totalMinutes -= breakMinutes;
  if (totalMinutes < 0) totalMinutes = 0;

  return Math.round((totalMinutes / 60) * 100) / 100;
}

/**
 * Format amount in Indian Rupees
 * @param {number} amount
 * @returns {string}
 */
function formatRupees(amount) {
  if (amount == null) return '₹0';
  return '₹' + Number(amount).toLocaleString('en-IN');
}

/**
 * Validate phone number (Indian 10-digit)
 * @param {string} phone
 * @returns {boolean}
 */
function isValidPhone(phone) {
  return /^[6-9]\d{9}$/.test(phone);
}

/**
 * Validate date string (YYYY-MM-DD)
 * @param {string} dateStr
 * @returns {boolean}
 */
function isValidDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

/**
 * Validate time string (HH:MM)
 * @param {string} timeStr
 * @returns {boolean}
 */
function isValidTime(timeStr) {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(timeStr);
}

/**
 * Get start and end dates for a week containing the given date
 * @param {string} dateStr - YYYY-MM-DD
 * @returns {{ startDate: string, endDate: string }}
 */
function getWeekRange(dateStr) {
  const date = new Date(dateStr);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Monday start

  const startDate = new Date(date.setDate(diff));
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);

  return {
    startDate: startDate.toISOString().substring(0, 10),
    endDate: endDate.toISOString().substring(0, 10),
  };
}

/**
 * Get start and end dates for a month
 * @param {string} monthStr - YYYY-MM
 * @returns {{ startDate: string, endDate: string }}
 */
function getMonthRange(monthStr) {
  const [year, month] = monthStr.split('-').map(Number);
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);

  return {
    startDate: startDate.toISOString().substring(0, 10),
    endDate: endDate.toISOString().substring(0, 10),
  };
}

/**
 * Localized error messages
 */
const messages = {
  en: {
    unauthorized: 'Please login to continue',
    forbidden: 'You do not have permission to access this resource',
    notFound: 'Resource not found',
    serverError: 'Something went wrong. Please try again.',
    invalidCredentials: 'Invalid phone number or password',
    phoneExists: 'Phone number already registered',
    invalidPhone: 'Please enter a valid 10-digit phone number',
    invalidDate: 'Please enter a valid date',
    requiredFields: 'Please fill in all required fields',
    created: 'Created successfully',
    updated: 'Updated successfully',
    deleted: 'Deleted successfully',
  },
  hi: {
    unauthorized: 'कृपया जारी रखने के लिए लॉगिन करें',
    forbidden: 'आपको इस संसाधन तक पहुँचने की अनुमति नहीं है',
    notFound: 'संसाधन नहीं मिला',
    serverError: 'कुछ गलत हो गया। कृपया पुनः प्रयास करें।',
    invalidCredentials: 'अमान्य फ़ोन नंबर या पासवर्ड',
    phoneExists: 'फ़ोन नंबर पहले से पंजीकृत है',
    invalidPhone: 'कृपया 10 अंकों का वैध फ़ोन नंबर दर्ज करें',
    invalidDate: 'कृपया एक वैध तिथि दर्ज करें',
    requiredFields: 'कृपया सभी आवश्यक फ़ील्ड भरें',
    created: 'सफलतापूर्वक बनाया गया',
    updated: 'सफलतापूर्वक अपडेट किया गया',
    deleted: 'सफलतापूर्वक हटाया गया',
  },
  te: {
    unauthorized: 'దయచేసి కొనసాగించడానికి లాగిన్ చేయండి',
    forbidden: 'ఈ వనరును యాక్సెస్ చేయడానికి మీకు అనుమతి లేదు',
    notFound: 'వనరు కనుగొనబడలేదు',
    serverError: 'ఏదో తప్పు జరిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి.',
    invalidCredentials: 'చెల్లని ఫోన్ నంబర్ లేదా పాస్‌వర్డ్',
    phoneExists: 'ఫోన్ నంబర్ ఇప్పటికే నమోదు చేయబడింది',
    invalidPhone: 'దయచేసి చెల్లుబాటు అయ్యే 10 అంకెల ఫోన్ నంబర్‌ను నమోదు చేయండి',
    invalidDate: 'దయచేసి చెల్లుబాటు అయ్యే తేదీని నమోదు చేయండి',
    requiredFields: 'దయచేసి అవసరమైన అన్ని ఫీల్డ్‌లను పూరించండి',
    created: 'విజయవంతంగా సృష్టించబడింది',
    updated: 'విజయవంతంగా నవీకరించబడింది',
    deleted: 'విజయవంతంగా తొలగించబడింది',
  },
};

/**
 * Get localized message
 * @param {string} key - Message key
 * @param {string} language - Language code (en, hi, te)
 * @returns {string}
 */
function getMessage(key, language = 'en') {
  const lang = messages[language] || messages.en;
  return lang[key] || messages.en[key] || key;
}

/**
 * Paginate results
 * @param {number} page
 * @param {number} limit
 * @returns {{ offset: number, limit: number }}
 */
function paginate(page = 1, limit = 20) {
  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  return { offset: (p - 1) * l, limit: l };
}

module.exports = {
  generateId,
  now,
  today,
  calculateWorkingHours,
  formatRupees,
  isValidPhone,
  isValidDate,
  isValidTime,
  getWeekRange,
  getMonthRange,
  getMessage,
  paginate,
};
