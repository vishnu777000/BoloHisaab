import { DAYS_SHORT, MONTHS_SHORT } from './constants';

/**
 * Format currency in Indian Rupees
 * @param {number} amount
 * @returns {string} e.g. "₹1,400"
 */
export function formatCurrency(amount) {
  if (amount == null || isNaN(amount)) return '₹0';
  const num = Number(amount);
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

/**
 * Format date to "Tue, 25 Nov" format
 * @param {string|Date} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const day = DAYS_SHORT[d.getDay()];
  const dateNum = d.getDate();
  const month = MONTHS_SHORT[d.getMonth()];
  return `${day}, ${dateNum} ${month}`;
}

/**
 * Format date to "25 Nov 2026" format
 * @param {string|Date} date
 * @returns {string}
 */
export function formatDateLong(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const dateNum = d.getDate();
  const month = MONTHS_SHORT[d.getMonth()];
  const year = d.getFullYear();
  return `${dateNum} ${month} ${year}`;
}

/**
 * Format date to "YYYY-MM-DD" for API/input use
 * @param {string|Date} date
 * @returns {string}
 */
export function formatDateISO(date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

/**
 * Format time to "9:00 AM" format
 * @param {string} time - "09:00" or "9:00"
 * @returns {string}
 */
export function formatTime(time) {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  if (isNaN(h)) return time;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
}

/**
 * Format time range "9:00 AM - 5:00 PM"
 */
export function formatTimeRange(start, end) {
  if (!start || !end) return '';
  return `${formatTime(start)} - ${formatTime(end)}`;
}

/**
 * Format hours to "8h" or "8.5h"
 * @param {number} hours
 * @returns {string}
 */
export function formatHours(hours) {
  if (hours == null || isNaN(hours)) return '0h';
  const num = Number(hours);
  return num % 1 === 0 ? `${num}h` : `${num.toFixed(1)}h`;
}

/**
 * Format phone number
 * @param {string} phone
 * @returns {string}
 */
export function formatPhone(phone) {
  if (!phone) return '';
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  return phone;
}

/**
 * Get greeting based on time of day
 * @returns {string} - key for translation
 */
export function getGreetingKey() {
  const hour = new Date().getHours();
  if (hour < 12) return 'goodMorning';
  if (hour < 17) return 'goodAfternoon';
  return 'goodEvening';
}

/**
 * Get relative date label
 * @param {string|Date} date
 * @returns {string}
 */
export function getRelativeDate(date) {
  const d = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);

  const diff = Math.floor((today - d) / (1000 * 60 * 60 * 24));

  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return formatDate(date);
  return formatDate(date);
}

/**
 * Get month and year label
 * @param {Date} date
 * @returns {string}
 */
export function getMonthYearLabel(date) {
  const d = new Date(date);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}
