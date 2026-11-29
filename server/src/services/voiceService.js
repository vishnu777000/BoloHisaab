/**
 * Voice Service
 * Manages voice sessions and processes voice text using the parser
 */
const { getDb } = require('../config/database');
const { generateId, now } = require('../utils/helpers');
const { parseVoiceText } = require('../utils/voiceParser');

/**
 * Process voice text input and create a voice session
 */
function processVoiceText(userId, text) {
  const db = getDb();

  const parsed = parseVoiceText(text);
  const id = generateId();
  const timestamp = now();

  db.prepare(`
    INSERT INTO voice_sessions (id, user_id, detected_language, recognized_text, extracted_intent, 
      extracted_entities, processing_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, userId, parsed.language, parsed.original_text,
    parsed.intent, JSON.stringify(parsed.entities),
    parsed.success ? 'completed' : 'failed', timestamp
  );

  return {
    session_id: id,
    ...parsed,
  };
}

/**
 * Get voice sessions for a user
 */
function getVoiceSessions(userId, filters = {}) {
  const db = getDb();

  let query = 'SELECT * FROM voice_sessions WHERE user_id = ?';
  const params = [userId];

  if (filters.intent) {
    query += ' AND extracted_intent = ?';
    params.push(filters.intent);
  }

  query += ' ORDER BY created_at DESC';

  const page = Math.max(1, parseInt(filters.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(filters.limit, 10) || 20));
  const offset = (page - 1) * limit;
  query += ' LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const sessions = db.prepare(query).all(...params);

  // Parse JSON fields
  for (const session of sessions) {
    if (session.extracted_entities) {
      try {
        session.extracted_entities = JSON.parse(session.extracted_entities);
      } catch (e) {
        // Keep as string
      }
    }
  }

  return sessions;
}

module.exports = {
  processVoiceText,
  getVoiceSessions,
};
