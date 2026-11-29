/**
 * Voice command patterns for parsing natural language work entries
 */

// Number words in supported languages
const numberWords = {
  en: {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12,
  },
  hi: {
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5,
    'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
    'ग्यारह': 11, 'बारह': 12,
  },
  te: {
    'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5,
    'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
    'పదకొండు': 11, 'పన్నెండు': 12,
  },
};

/**
 * Extract numbers from text, including word-form numbers
 */
function extractNumbers(text, lang = 'en') {
  const nums = [];
  // Extract digit-based numbers (including those with ₹ prefix)
  const digitMatches = text.match(/₹?\d+/g);
  if (digitMatches) {
    digitMatches.forEach(m => {
      nums.push(parseInt(m.replace('₹', ''), 10));
    });
  }
  // Extract word-based numbers
  const words = numberWords[lang] || numberWords.en;
  Object.entries(words).forEach(([word, num]) => {
    if (text.toLowerCase().includes(word)) {
      nums.push(num);
    }
  });
  return nums;
}

/**
 * Parse a voice transcript into structured work data
 * @param {string} transcript
 * @param {string} lang - 'en', 'hi', 'te'
 * @returns {object} - Extracted work data
 */
export function parseVoiceCommand(transcript, lang = 'en') {
  const text = transcript.toLowerCase();
  const result = {
    date: new Date().toISOString().split('T')[0],
    hours: null,
    wage: null,
    received: null,
    employer: null,
    type: 'work', // 'work' or 'payment'
  };

  const numbers = extractNumbers(text, lang);

  // Detect if this is a payment recording
  const paymentKeywords = {
    en: ['received', 'payment', 'paid', 'got'],
    hi: ['मिला', 'भुगतान', 'पैसे', 'प्राप्त'],
    te: ['అందుకున్నాను', 'చెల్లింపు', 'డబ్బు'],
  };

  const isPayment = (paymentKeywords[lang] || paymentKeywords.en)
    .some(kw => text.includes(kw));

  if (isPayment) {
    result.type = 'payment';
    if (numbers.length > 0) {
      result.received = numbers[0];
    }
    return result;
  }

  // Try to extract hours
  const hourKeywords = {
    en: ['hour', 'hours', 'hrs', 'hr'],
    hi: ['घंटे', 'घंटा'],
    te: ['గంటలు', 'గంట'],
  };
  const hourKws = hourKeywords[lang] || hourKeywords.en;

  for (const kw of hourKws) {
    const hourRegex = new RegExp(`(\\d+\\.?\\d*)\\s*${kw}`);
    const match = text.match(hourRegex);
    if (match) {
      result.hours = parseFloat(match[1]);
      break;
    }
  }

  // If no hour keyword found, try to infer from time range
  const timeRangeRegex = /(\d{1,2})\s*(am|pm|AM|PM)?\s*(to|se|నుండి)\s*(\d{1,2})\s*(am|pm|AM|PM)?/i;
  const timeMatch = text.match(timeRangeRegex);
  if (timeMatch && !result.hours) {
    let startHour = parseInt(timeMatch[1]);
    let endHour = parseInt(timeMatch[4]);
    const startPeriod = (timeMatch[2] || '').toLowerCase();
    const endPeriod = (timeMatch[5] || '').toLowerCase();

    if (startPeriod === 'pm' && startHour < 12) startHour += 12;
    if (endPeriod === 'pm' && endHour < 12) endHour += 12;
    if (startPeriod === 'am' && startHour === 12) startHour = 0;
    if (endPeriod === 'am' && endHour === 12) endHour = 0;

    result.hours = endHour - startHour;
    result.startTime = `${String(startHour).padStart(2, '0')}:00`;
    result.endTime = `${String(endHour).padStart(2, '0')}:00`;
  }

  // Extract wage amount (look for ₹ or rupee keywords)
  const wageKeywords = {
    en: ['rupees', 'rs', '₹', 'wage', 'rate'],
    hi: ['रुपये', '₹', 'मज़दूरी', 'दर'],
    te: ['రూపాయలు', '₹', 'కూలి'],
  };

  const wageNums = numbers.filter(n => n > 20); // Wages are typically > 20
  if (wageNums.length >= 2) {
    // Larger number is likely the wage, smaller could be received
    result.wage = Math.max(...wageNums);
    result.received = Math.min(...wageNums);
  } else if (wageNums.length === 1) {
    result.wage = wageNums[0];
  }

  // If hours were extracted from numbers but not via keywords
  if (!result.hours && numbers.length > 0) {
    const smallNums = numbers.filter(n => n <= 24 && n > 0);
    if (smallNums.length > 0 && !wageNums.includes(smallNums[0])) {
      result.hours = smallNums[0];
    }
  }

  // Default hours if not found
  if (!result.hours) {
    result.hours = 8;
  }

  return result;
}

export default parseVoiceCommand;
