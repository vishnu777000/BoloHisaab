/**
 * Demo Service
 * Creates and manages realistic demo data for user "Ramesh"
 */
const bcrypt = require('bcryptjs');
const { getDb } = require('../config/database');
const config = require('../config/config');
const { generateId, now } = require('../utils/helpers');

/**
 * Create complete demo data
 */
function createDemoData() {
  const db = getDb();
  const timestamp = now();

  // Check if demo user already exists
  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(config.demo.phone);
  if (existing) {
    return existing.id;
  }

  const userId = generateId();
  const passwordHash = bcrypt.hashSync(config.demo.password, 10);

  const createDemo = db.transaction(() => {
    // Create demo user - Ramesh
    db.prepare(`
      INSERT INTO users (id, name, phone, password_hash, preferred_language, work_type, location, 
        default_daily_wage, notification_preferences, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId, 'Ramesh', config.demo.phone, passwordHash,
      'te', 'Construction', 'Hyderabad', 600,
      '{"sms":true,"push":true}', timestamp, timestamp
    );

    // Create 3 employers
    const employer1Id = generateId();
    const employer2Id = generateId();
    const employer3Id = generateId();

    const empStmt = db.prepare(`
      INSERT INTO employers (id, user_id, name, contact, location, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    empStmt.run(employer1Id, userId, 'Rajesh Constructions', '9876543210', 'Gachibowli, Hyderabad', timestamp);
    empStmt.run(employer2Id, userId, 'Sai Builders', '9876543211', 'Madhapur, Hyderabad', timestamp);
    empStmt.run(employer3Id, userId, 'Krishna Projects', '9876543212', 'Kukatpally, Hyderabad', timestamp);

    const employers = [
      { id: employer1Id, name: 'Rajesh Constructions' },
      { id: employer2Id, name: 'Sai Builders' },
      { id: employer3Id, name: 'Krishna Projects' },
    ];

    // Create 18 work entries spanning last 30 days
    const workEntryIds = [];
    const workEntries = [];
    const wages = [500, 550, 600, 600, 600, 650, 650, 700, 500, 600, 600, 550, 650, 700, 600, 600, 500, 650];
    const statuses = ['paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'paid', 'partial', 'partial', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending'];

    const weStmt = db.prepare(`
      INSERT INTO work_entries (id, user_id, employer_id, work_date, start_time, end_time, break_duration, 
        working_hours, wage_type, agreed_wage, status, notes, sync_status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (let i = 0; i < 18; i++) {
      const entryId = generateId();
      workEntryIds.push(entryId);

      const daysAgo = 30 - Math.floor(i * 1.7);
      const workDate = new Date();
      workDate.setDate(workDate.getDate() - daysAgo);
      const dateStr = workDate.toISOString().substring(0, 10);

      const empIndex = i % 3;
      const startTimes = ['07:00', '08:00', '07:30'];
      const endTimes = ['17:00', '18:00', '17:30'];
      const hours = [9, 9, 9.5];
      const notes = [
        'Cement mixing and wall plastering',
        'Steel rod cutting and fitting',
        'Tile laying work - 2nd floor',
        'Foundation digging',
        'Painting exterior walls',
        'Electrical wiring assistance',
        'Brick laying - ground floor',
        'Roof work - waterproofing',
        null,
        'Plumbing work - bathroom fittings',
        'Column casting work',
        null,
        'Sand loading and unloading',
        'Window frame installation',
        'Floor leveling work',
        'Cement block work',
        'General construction labor',
        'Scaffolding setup',
      ];

      weStmt.run(
        entryId, userId, employers[empIndex].id, dateStr,
        startTimes[empIndex], endTimes[empIndex], 60,
        hours[empIndex], 'daily', wages[i], statuses[i],
        notes[i], 'synced', timestamp, timestamp
      );

      workEntries.push({
        id: entryId,
        employer_id: employers[empIndex].id,
        date: dateStr,
        wage: wages[i],
        status: statuses[i],
      });
    }

    // Create 11 payments
    const paymentStmt = db.prepare(`
      INSERT INTO payments (id, user_id, employer_id, amount, payment_date, payment_method, 
        payment_type, notes, verification_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const allocStmt = db.prepare(`
      INSERT INTO payment_allocations (id, payment_id, work_entry_id, allocated_amount)
      VALUES (?, ?, ?, ?)
    `);

    const paymentAmounts = [1200, 600, 1300, 650, 1800, 600, 700, 500, 300, 600, 400];
    const paymentMethods = ['cash', 'cash', 'upi', 'cash', 'bank_transfer', 'cash', 'upi', 'cash', 'cash', 'upi', 'cash'];
    const paymentNotes = [
      'Weekly payment - 2 days',
      'Full day payment',
      'Payment for 2 days work',
      'Full day payment',
      'Payment for 3 days',
      'Single day cash payment',
      'UPI payment for yesterday',
      'Partial payment',
      'Partial payment',
      'Payment received',
      'Partial payment for work',
    ];

    for (let i = 0; i < 11; i++) {
      const paymentId = generateId();
      const daysAgo = 28 - Math.floor(i * 2.5);
      const payDate = new Date();
      payDate.setDate(payDate.getDate() - Math.max(0, daysAgo));
      const dateStr = payDate.toISOString().substring(0, 10);

      const empIndex = i % 3;

      paymentStmt.run(
        paymentId, userId, employers[empIndex].id,
        paymentAmounts[i], dateStr, paymentMethods[i],
        'wage', paymentNotes[i], 'worker_reported', timestamp
      );

      // Allocate payments to corresponding work entries (paid ones)
      const matchingEntries = workEntries.filter(
        (we) => we.employer_id === employers[empIndex].id && we.status === 'paid'
      );

      if (matchingEntries.length > 0) {
        let remaining = paymentAmounts[i];
        for (const entry of matchingEntries) {
          if (remaining <= 0) break;
          const allocAmount = Math.min(remaining, entry.wage);
          allocStmt.run(generateId(), paymentId, entry.id, allocAmount);
          remaining -= allocAmount;
        }
      }
    }

    // Create 3 advances
    const advStmt = db.prepare(`
      INSERT INTO advances (id, user_id, employer_id, amount, advance_date, purpose, repayment_status, repaid_amount, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const adv1Date = new Date();
    adv1Date.setDate(adv1Date.getDate() - 20);
    advStmt.run(
      generateId(), userId, employer1Id, 2000,
      adv1Date.toISOString().substring(0, 10),
      'Medical emergency - wife hospitalization',
      'partial', 800, timestamp
    );

    const adv2Date = new Date();
    adv2Date.setDate(adv2Date.getDate() - 10);
    advStmt.run(
      generateId(), userId, employer2Id, 1500,
      adv2Date.toISOString().substring(0, 10),
      'Children school fees',
      'pending', 0, timestamp
    );

    const adv3Date = new Date();
    adv3Date.setDate(adv3Date.getDate() - 25);
    advStmt.run(
      generateId(), userId, employer3Id, 1000,
      adv3Date.toISOString().substring(0, 10),
      'Festival expenses - Diwali',
      'completed', 1000, timestamp
    );

    // Create some acknowledgements
    const ackStmt = db.prepare(`
      INSERT INTO acknowledgements (id, work_entry_id, payment_id, employer_id, user_id, 
        acknowledgement_status, notes, acknowledged_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Acknowledged entries
    ackStmt.run(
      generateId(), workEntryIds[0], null, employer1Id, userId,
      'acknowledged', 'Work verified', timestamp, timestamp
    );
    ackStmt.run(
      generateId(), workEntryIds[1], null, employer2Id, userId,
      'acknowledged', 'Confirmed by supervisor', timestamp, timestamp
    );
    ackStmt.run(
      generateId(), workEntryIds[3], null, employer1Id, userId,
      'pending', null, null, timestamp
    );
    ackStmt.run(
      generateId(), workEntryIds[5], null, employer3Id, userId,
      'disputed', 'Hours differ - worker says 9, employer says 8', null, timestamp
    );

    // Create some notifications
    const notifStmt = db.prepare(`
      INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    notifStmt.run(generateId(), userId, 'payment', 'Payment Received', 'You received ₹1,800 from Rajesh Constructions', 1, timestamp);
    notifStmt.run(generateId(), userId, 'payment', 'Payment Received', 'You received ₹600 from Sai Builders via UPI', 1, timestamp);
    notifStmt.run(generateId(), userId, 'acknowledgement', 'Work Acknowledged', 'Rajesh Constructions acknowledged your work entry', 0, timestamp);
    notifStmt.run(generateId(), userId, 'reminder', 'Pending Payment', 'You have ₹3,250 pending from 3 employers', 0, timestamp);
    notifStmt.run(generateId(), userId, 'advance', 'Advance Reminder', 'Advance of ₹1,500 from Sai Builders is pending repayment', 0, timestamp);
  });

  createDemo();

  return userId;
}

/**
 * Reset demo data - delete all and recreate
 */
function resetDemoData() {
  const db = getDb();

  const user = db.prepare('SELECT id FROM users WHERE phone = ?').get(config.demo.phone);
  if (user) {
    const deleteAll = db.transaction(() => {
      db.prepare('DELETE FROM notifications WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM voice_sessions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM acknowledgements WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM payment_allocations WHERE payment_id IN (SELECT id FROM payments WHERE user_id = ?)').run(user.id);
      db.prepare('DELETE FROM payments WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM work_entries WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM advances WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM employers WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    });

    deleteAll();
  }

  return createDemoData();
}

/**
 * Check if a user is the demo user
 */
function isDemoUser(userId) {
  const db = getDb();
  const user = db.prepare('SELECT phone FROM users WHERE id = ?').get(userId);
  return user && user.phone === config.demo.phone;
}

module.exports = {
  createDemoData,
  resetDemoData,
  isDemoUser,
};
