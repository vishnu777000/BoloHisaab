/**
 * Voice Text Parser
 * Parses natural language voice input in English, Hindi, and Telugu
 * and extracts structured data (intent, entities) for the BoloHisaab app.
 */

/**
 * Number words mapping for English, Hindi, and Telugu
 */
const numberWords = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
  lakh: 100000, lac: 100000,

  // Hindi
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, che: 6, chhe: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, tees: 30, chalis: 40, pachaas: 50, saath: 60, sattar: 70,
  assi: 80, nabbe: 90, sau: 100, hazaar: 1000, hazar: 1000,
  'paanch sau': 500, 'chhe sau': 600, 'saat sau': 700,

  // Telugu
  okati: 1, rendu: 2, moodu: 3, nalugu: 4, aidu: 5, aru: 6, edu: 7,
  enimidi: 8, tommidi: 9, padi: 10, vanda: 100, veyyi: 1000,
  'aidu vandalu': 500, 'aru vandalu': 600, 'edu vandalu': 700,
};

/**
 * Date words mapping
 */
const dateWords = {
  // English
  today: 0, yesterday: -1, 'day before yesterday': -2, tomorrow: 1,

  // Hindi
  aaj: 0, kal: -1, parso: -2, parsoo: -2,
  'kal raat': -1, 'pichhle hafte': -7,

  // Telugu
  'ee roju': 0, eeroju: 0, ninna: -1, monna: -2, modati: -2,
  repu: 1,
};

/**
 * Language detection patterns
 */
const languagePatterns = {
  te: /[\u0C00-\u0C7F]|eeroju|ninna|monna|pandlu|chesanu|chesaanu|rupayalu|kaalu|vanda|pani|rojulu|jeetham|chellimpu|istunnaru/i,
  hi: /[\u0900-\u097F]|kaam|kiya|rupaye|rupee|paisa|baje|subah|shaam|diya|liya|hazaar|aaj|kal|maine|mujhe|humne|dhandha|mzdoori|kamaai/i,
  en: /worked|hours|paid|payment|salary|wage|today|yesterday|received|earned|advance|money/i,
};

/**
 * Intent patterns with their associated keywords
 */
const intentPatterns = {
  record_work: {
    en: /worked|work done|completed work|did work|working hours|shift|attended/i,
    hi: /kaam kiya|kaam kari|kaam hua|kaam chal|mehnat|dhandha kiya|mazdoori/i,
    te: /pani chesanu|pani chesaanu|pani chesa|pani jarigindi|vellu chesanu|chesanu|chesaanu/i,
  },
  record_payment: {
    en: /received|got paid|payment received|paid me|given money|collected|salary got/i,
    hi: /paisa mila|payment mila|diya|rupaye mile|tankhwah|mazdoori mili|paise diye|paisa diya/i,
    te: /dabbu vacchinai|dabbu vacchindi|payment vacchindi|istunnaru|icharu|iccharu|jeetham/i,
  },
  record_advance: {
    en: /advance|loan|borrowed|took advance|advance taken/i,
    hi: /advance liya|peshgi|udhar liya|paisa maanga|advance diya/i,
    te: /advance teesukunnanu|advance tiskunna|mundu dabbu|apu teesukunnanu/i,
  },
  query_pending: {
    en: /pending|owed|due|how much pending|balance|outstanding/i,
    hi: /baaki|pending kitna|kitna baaki|udhar|bakaya/i,
    te: /pending entha|baaki entha|ivvalsindi entha|bakaayi/i,
  },
  query_earnings: {
    en: /earned|earnings|how much earned|total earned|income|made how much/i,
    hi: /kamaai|kitna kamaya|total kamaai|income/i,
    te: /entha sampaadinchanu|entha sampaddinchanu|mottam entha|aadaayam/i,
  },
  query_work_days: {
    en: /how many days|days worked|working days|day count/i,
    hi: /kitne din|din kaam|din count|kitne dino/i,
    te: /enni rojulu|enni rojullu|pani rojulu|rojula lekka/i,
  },
  query_summary: {
    en: /summary|overview|report|show all|dashboard|status/i,
    hi: /summary dikhao|sabkuch|poora hisaab|hisaab dikhao/i,
    te: /summary chupinchu|motham chupinchu|lekka chupinchu|hisaab/i,
  },
};

/**
 * Detect language from text
 * @param {string} text
 * @returns {string} Language code (en, hi, te)
 */
function detectLanguage(text) {
  if (!text) return 'en';

  // Check for Telugu script/words first (most specific)
  if (languagePatterns.te.test(text)) return 'te';
  // Check for Hindi script/words
  if (languagePatterns.hi.test(text)) return 'hi';
  // Default to English
  return 'en';
}

/**
 * Normalize numbers in text - convert word numbers to digits
 * @param {string} text
 * @returns {string} Text with numbers normalized
 */
function normalizeNumbers(text) {
  let normalized = text.toLowerCase();

  // Sort by length descending to match longer phrases first
  const sortedWords = Object.entries(numberWords)
    .sort((a, b) => b[0].length - a[0].length);

  for (const [word, num] of sortedWords) {
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    normalized = normalized.replace(regex, String(num));
  }

  return normalized;
}

/**
 * Extract date from text
 * @param {string} text
 * @returns {string|null} Date in YYYY-MM-DD format
 */
function extractDate(text) {
  const lower = text.toLowerCase();

  // Check for explicit date format YYYY-MM-DD or DD-MM-YYYY or DD/MM/YYYY
  const isoMatch = lower.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const dMyMatch = lower.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dMyMatch) {
    const day = dMyMatch[1].padStart(2, '0');
    const month = dMyMatch[2].padStart(2, '0');
    return `${dMyMatch[3]}-${month}-${day}`;
  }

  // Check date words (sorted by length for multi-word matches first)
  const sortedDateWords = Object.entries(dateWords)
    .sort((a, b) => b[0].length - a[0].length);

  for (const [word, offset] of sortedDateWords) {
    if (lower.includes(word)) {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toISOString().substring(0, 10);
    }
  }

  // Check for "last Monday", "last week", etc.
  const lastWeekMatch = lower.match(/last\s+(week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i);
  if (lastWeekMatch) {
    const date = new Date();
    if (lastWeekMatch[1].toLowerCase() === 'week') {
      date.setDate(date.getDate() - 7);
    } else {
      const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const targetDay = days.indexOf(lastWeekMatch[1].toLowerCase());
      const currentDay = date.getDay();
      let diff = currentDay - targetDay;
      if (diff <= 0) diff += 7;
      date.setDate(date.getDate() - diff);
    }
    return date.toISOString().substring(0, 10);
  }

  return null;
}

/**
 * Extract time from text
 * @param {string} text
 * @returns {{ start_time: string|null, end_time: string|null }}
 */
function extractTime(text) {
  const lower = text.toLowerCase();
  const times = [];

  // Match patterns like "8 AM", "8:30 AM", "8am", "8:30am"
  const timeRegex = /(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/gi;
  let match;
  while ((match = timeRegex.exec(lower)) !== null) {
    let hours = parseInt(match[1], 10);
    const minutes = match[2] ? parseInt(match[2], 10) : 0;
    const period = match[3].replace(/\./g, '').toLowerCase();

    if (period === 'pm' && hours !== 12) hours += 12;
    if (period === 'am' && hours === 12) hours = 0;

    times.push(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
  }

  // Hindi time patterns: "subah 8 baje", "shaam 5 baje"
  const hindiTimeRegex = /(subah|subeh|dopahar|shaam|raat)\s+(\d{1,2})\s*(baje|bje)?/gi;
  while ((match = hindiTimeRegex.exec(lower)) !== null) {
    let hours = parseInt(match[2], 10);
    const period = match[1].toLowerCase();

    if (['shaam', 'raat'].includes(period) && hours < 12) hours += 12;
    if (period === 'dopahar' && hours < 12) hours += 12;

    times.push(`${String(hours).padStart(2, '0')}:00`);
  }

  // 24-hour format: "08:00", "17:30"
  const time24Regex = /\b(\d{2}):(\d{2})\b/g;
  while ((match = time24Regex.exec(lower)) !== null) {
    const h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const formatted = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      if (!times.includes(formatted)) {
        times.push(formatted);
      }
    }
  }

  return {
    start_time: times[0] || null,
    end_time: times[1] || null,
  };
}

/**
 * Extract amount from text
 * @param {string} text
 * @returns {number|null}
 */
function extractAmount(text) {
  const normalized = normalizeNumbers(text);

  // Match ₹500, Rs 500, Rs.500, 500 rupees, 500 rupaye, 500 rupayalu
  const amountPatterns = [
    /₹\s*(\d+(?:,\d+)*(?:\.\d+)?)/,
    /rs\.?\s*(\d+(?:,\d+)*(?:\.\d+)?)/i,
    /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:rupees?|rupaye?|rupayalu|rupaayalu)/i,
    /(?:rupees?|rupaye?|rupayalu)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i,
    /(\d+(?:,\d+)*)\s*(?:rs|₹)/i,
  ];

  for (const pattern of amountPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return parseFloat(match[1].replace(/,/g, ''));
    }
  }

  // Try to find standalone large numbers (likely amounts: 100+)
  const numberMatch = normalized.match(/\b(\d{3,})\b/);
  if (numberMatch) {
    return parseFloat(numberMatch[1]);
  }

  return null;
}

/**
 * Extract hours from text
 * @param {string} text
 * @returns {number|null}
 */
function extractHours(text) {
  const lower = text.toLowerCase();
  const normalized = normalizeNumbers(lower);

  const hoursPatterns = [
    /(\d+(?:\.\d+)?)\s*(?:hours?|ghante?|gante|kaalam)/i,
    /(\d+(?:\.\d+)?)\s*(?:hrs?)/i,
  ];

  for (const pattern of hoursPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return parseFloat(match[1]);
    }
  }

  return null;
}

/**
 * Extract employer name from text
 * @param {string} text
 * @returns {string|null}
 */
function extractEmployer(text) {
  const lower = text.toLowerCase();

  // Patterns: "for Rajesh", "at Rajesh Constructions", "Rajesh ke yahan", "Rajesh daggara"
  const employerPatterns = [
    /(?:for|at|with|under)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/,
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:ke\s+yahan|ke\s+liye|ka\s+kaam|ke\s+paas)/,
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:daggara|daaggara|valla|gari)/,
    /(?:ke\s+yahan|daggara)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/i,
    /(?:employer|boss|seth|malik|owner)\s+(?:is\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/i,
  ];

  // Try against original text (for capitalization)
  for (const pattern of employerPatterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return null;
}

/**
 * Extract payment method from text
 * @param {string} text
 * @returns {string|null}
 */
function extractPaymentMethod(text) {
  const lower = text.toLowerCase();

  if (/cash|naqad|naqd|nagad|paisa haath mein/i.test(lower)) return 'cash';
  if (/upi|google\s*pay|gpay|phone\s*pe|phonepe|paytm|bhim/i.test(lower)) return 'upi';
  if (/bank\s*transfer|neft|imps|rtgs|bank\s*se/i.test(lower)) return 'bank_transfer';
  if (/cheque|check/i.test(lower)) return 'cheque';

  return null;
}

/**
 * Detect intent from text
 * @param {string} text
 * @param {string} language
 * @returns {string} Detected intent
 */
function detectIntent(text, language) {
  // Try language-specific patterns first, then all languages
  const languageOrder = [language, 'en', 'hi', 'te'].filter((v, i, a) => a.indexOf(v) === i);

  for (const [intent, patterns] of Object.entries(intentPatterns)) {
    for (const lang of languageOrder) {
      if (patterns[lang] && patterns[lang].test(text)) {
        return intent;
      }
    }
  }

  return 'unknown';
}

/**
 * Extract purpose from advance text
 * @param {string} text
 * @returns {string|null}
 */
function extractPurpose(text) {
  const lower = text.toLowerCase();

  const purposePatterns = [
    /(?:for|ke\s+liye|kosam)\s+(.+?)(?:\.|$)/i,
    /(?:purpose|reason|wajah|kaaran)\s*(?:is|hai|undi)?\s*(.+?)(?:\.|$)/i,
  ];

  for (const pattern of purposePatterns) {
    const match = lower.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  // Common purposes
  if (/medical|hospital|doctor|dawai|aushadh/i.test(lower)) return 'medical';
  if (/family|ghar|intiki|emergency/i.test(lower)) return 'family_emergency';
  if (/festival|tyohaar|panduga/i.test(lower)) return 'festival';
  if (/education|school|padhai|chaduvulu/i.test(lower)) return 'education';

  return null;
}

/**
 * Main voice text parser function
 * @param {string} text - Raw voice/text input
 * @returns {Object} Parsed result with language, intent, and entities
 */
function parseVoiceText(text) {
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return {
      success: false,
      language: 'en',
      intent: 'unknown',
      entities: {},
      confidence: 0,
      original_text: text || '',
    };
  }

  const trimmedText = text.trim();
  const language = detectLanguage(trimmedText);
  const intent = detectIntent(trimmedText, language);

  // Extract entities based on intent
  const entities = {};
  let confidence = 0.5;

  // Always try to extract date
  const date = extractDate(trimmedText);
  if (date) {
    entities.date = date;
    confidence += 0.1;
  }

  switch (intent) {
    case 'record_work': {
      const timeInfo = extractTime(trimmedText);
      if (timeInfo.start_time) entities.start_time = timeInfo.start_time;
      if (timeInfo.end_time) entities.end_time = timeInfo.end_time;

      const hours = extractHours(trimmedText);
      if (hours) entities.hours = hours;

      const wage = extractAmount(trimmedText);
      if (wage) entities.wage = wage;

      const employer = extractEmployer(trimmedText);
      if (employer) entities.employer = employer;

      if (!entities.date) {
        entities.date = new Date().toISOString().substring(0, 10);
      }

      confidence = 0.6 + (entities.wage ? 0.15 : 0) + (entities.hours || entities.start_time ? 0.1 : 0) + (entities.employer ? 0.1 : 0);
      break;
    }

    case 'record_payment': {
      const amount = extractAmount(trimmedText);
      if (amount) {
        entities.amount = amount;
        confidence += 0.2;
      }

      const employer = extractEmployer(trimmedText);
      if (employer) entities.employer = employer;

      const paymentMethod = extractPaymentMethod(trimmedText);
      if (paymentMethod) entities.payment_method = paymentMethod;

      if (!entities.date) {
        entities.date = new Date().toISOString().substring(0, 10);
      }

      confidence = 0.6 + (entities.amount ? 0.2 : 0) + (entities.employer ? 0.1 : 0);
      break;
    }

    case 'record_advance': {
      const amount = extractAmount(trimmedText);
      if (amount) {
        entities.amount = amount;
        confidence += 0.2;
      }

      const employer = extractEmployer(trimmedText);
      if (employer) entities.employer = employer;

      const purpose = extractPurpose(trimmedText);
      if (purpose) entities.purpose = purpose;

      if (!entities.date) {
        entities.date = new Date().toISOString().substring(0, 10);
      }

      confidence = 0.6 + (entities.amount ? 0.2 : 0) + (entities.employer ? 0.1 : 0);
      break;
    }

    case 'query_pending':
    case 'query_earnings':
    case 'query_work_days':
    case 'query_summary': {
      const employer = extractEmployer(trimmedText);
      if (employer) entities.employer = employer;
      confidence = 0.7;
      break;
    }

    default:
      confidence = 0.3;
  }

  // Cap confidence at 1.0
  confidence = Math.min(1.0, Math.round(confidence * 100) / 100);

  return {
    success: true,
    language,
    intent,
    entities,
    confidence,
    original_text: trimmedText,
  };
}

module.exports = {
  parseVoiceText,
  detectLanguage,
  normalizeNumbers,
  extractDate,
  extractTime,
  extractAmount,
  extractHours,
  extractEmployer,
  extractPaymentMethod,
  detectIntent,
};
