import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite/sqflite.dart';

class SyncStatus {
  static const savedLocally = 'saved_locally';
  static const waitingSync = 'waiting_sync';
  static const synced = 'synced';
  static const needsAttention = 'needs_attention';
}

class LocalDatabase {
  static Database? _db;
  static const _webQueueKey = 'bh_web_sync_queue';

  static Future<Database> get db async {
    _db ??= await _open();
    return _db!;
  }

  static Future<Database> _open() async {
    final dbPath = await getDatabasesPath();
    final fullPath = p.join(dbPath, 'bolohisaab_offline.db');
    return openDatabase(
      fullPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE local_work_entries (
            client_sync_id TEXT PRIMARY KEY,
            work_date TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            break_duration INTEGER NOT NULL DEFAULT 60,
            agreed_wage INTEGER NOT NULL,
            amount_received INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            sync_status TEXT NOT NULL DEFAULT 'saved_locally',
            error_message TEXT DEFAULT '',
            created_at TEXT NOT NULL
          )
        ''');
        await db.execute('''
          CREATE TABLE sync_queue (
            id TEXT PRIMARY KEY,
            entity_type TEXT NOT NULL,
            payload TEXT NOT NULL,
            retry_count INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'waiting_sync',
            last_error TEXT DEFAULT '',
            created_at TEXT NOT NULL
          )
        ''');
      },
    );
  }

  static Future<void> insertLocalWorkEntry(Map<String, dynamic> entry) async {
    if (kIsWeb) {
      await enqueueSync('CREATE_WORK_ENTRY', entry['client_sync_id'].toString(), entry);
      return;
    }
    final database = await db;
    await database.insert(
      'local_work_entries',
      {
        'client_sync_id': entry['client_sync_id'],
        'work_date': entry['work_date'],
        'start_time': entry['start_time'] ?? '08:00',
        'end_time': entry['end_time'] ?? '17:00',
        'break_duration': entry['break_duration'] ?? 60,
        'agreed_wage': entry['agreed_wage'] ?? 0,
        'amount_received': entry['amount_received'] ?? 0,
        'notes': entry['notes'] ?? '',
        'sync_status': SyncStatus.waitingSync,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
    await enqueueSync('CREATE_WORK_ENTRY', entry['client_sync_id'].toString(), entry);
  }

  static Future<void> enqueueSync(String type, String id, Map<String, dynamic> payload) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      final queue = await getPendingQueue();
      if (!queue.any((q) => q['id'] == id)) {
        queue.add({'id': id, 'entity_type': type, 'payload': jsonEncode(payload)});
        await prefs.setString(_webQueueKey, jsonEncode(queue));
      }
      return;
    }
    final database = await db;
    await database.insert(
      'sync_queue',
      {
        'id': id,
        'entity_type': type,
        'payload': jsonEncode(payload),
        'retry_count': 0,
        'status': SyncStatus.waitingSync,
        'created_at': DateTime.now().toIso8601String(),
      },
      conflictAlgorithm: ConflictAlgorithm.ignore,
    );
  }

  static Future<List<Map<String, dynamic>>> getPendingQueue() async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_webQueueKey);
      if (raw == null || raw.isEmpty) return [];
      return (jsonDecode(raw) as List<dynamic>).cast<Map<String, dynamic>>();
    }
    final database = await db;
    return database.query('sync_queue', orderBy: 'created_at ASC');
  }

  static Future<void> markSynced(String id) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      final queue = (await getPendingQueue()).where((q) => q['id'] != id).toList();
      await prefs.setString(_webQueueKey, jsonEncode(queue));
      return;
    }
    final database = await db;
    await database.delete('sync_queue', where: 'id = ?', whereArgs: [id]);
    await database.update(
      'local_work_entries',
      {'sync_status': SyncStatus.synced},
      where: 'client_sync_id = ?',
      whereArgs: [id],
    );
  }

  static Future<void> markNeedsAttention(String id, String error) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      final queue = await getPendingQueue();
      for (final item in queue) {
        if (item['id'] == id) {
          item['status'] = SyncStatus.needsAttention;
          item['last_error'] = error;
        }
      }
      await prefs.setString(_webQueueKey, jsonEncode(queue));
      return;
    }
    final database = await db;
    await database.rawUpdate(
      'UPDATE sync_queue SET status = ?, last_error = ?, retry_count = retry_count + 1 WHERE id = ?',
      [SyncStatus.needsAttention, error, id],
    );
    await database.update(
      'local_work_entries',
      {'sync_status': SyncStatus.needsAttention, 'error_message': error},
      where: 'client_sync_id = ?',
      whereArgs: [id],
    );
  }

  static Future<void> resetForRetry(String id) async {
    if (kIsWeb) {
      final prefs = await SharedPreferences.getInstance();
      final queue = await getPendingQueue();
      for (final item in queue) {
        if (item['id'] == id) {
          item['status'] = SyncStatus.waitingSync;
          item['last_error'] = '';
        }
      }
      await prefs.setString(_webQueueKey, jsonEncode(queue));
      return;
    }
    final database = await db;
    await database.update(
      'sync_queue',
      {'status': SyncStatus.waitingSync, 'last_error': ''},
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  static Future<void> discardItem(String id) => markSynced(id);

  static Future<int> pendingCount() async {
    if (kIsWeb) {
      return (await getPendingQueue()).length;
    }
    final database = await db;
    final res = await database.rawQuery('SELECT COUNT(*) AS cnt FROM sync_queue');
    return Sqflite.firstIntValue(res) ?? 0;
  }
}
