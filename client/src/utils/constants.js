// App-wide constants
export const API_BASE_URL = '/api';

export const LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechCode: 'en-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechCode: 'hi-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', speechCode: 'te-IN' },
];

export const WORK_TYPES = [
  { value: 'daily', labelKey: 'dailyWage' },
  { value: 'hourly', labelKey: 'hourlyWage' },
  { value: 'piece', labelKey: 'pieceRate' },
  { value: 'contract', labelKey: 'contract' },
];

export const PAYMENT_METHODS = [
  { value: 'cash', labelKey: 'cash' },
  { value: 'upi', labelKey: 'upi' },
  { value: 'bank_transfer', labelKey: 'bankTransfer' },
  { value: 'other', labelKey: 'other' },
];

export const PAYMENT_STATUS = {
  PAID: 'paid',
  PENDING: 'pending',
  PARTIAL: 'partial',
};

export const NAV_ITEMS = [
  { path: '/home', labelKey: 'home', icon: 'Home' },
  { path: '/ledger', labelKey: 'ledger', icon: 'BookOpen' },
  { path: '/reports', labelKey: 'reports', icon: 'BarChart3' },
  { path: '/payments', labelKey: 'payments', icon: 'Wallet' },
  { path: '/profile', labelKey: 'profile', icon: 'User' },
];

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
