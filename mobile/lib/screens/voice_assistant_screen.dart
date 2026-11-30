import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:go_router/go_router.dart';
import 'package:speech_to_text/speech_to_text.dart';
import '../core/api/dio_client.dart';
import '../core/constants.dart';
import '../core/database/local_db.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../widgets/common_widgets.dart';

enum VoiceStage { ready, listening, processing, confirming, saving, completed, queryResult, error }

class VoiceAssistantScreen extends ConsumerStatefulWidget {
  const VoiceAssistantScreen({super.key});

  @override
  ConsumerState<VoiceAssistantScreen> createState() => _VoiceAssistantScreenState();
}

class _VoiceAssistantScreenState extends ConsumerState<VoiceAssistantScreen> {
  final SpeechToText _stt = SpeechToText();
  final FlutterTts _tts = FlutterTts();
  final TextEditingController _textCtrl = TextEditingController();

  VoiceStage _stage = VoiceStage.ready;
  bool _sttAvailable = false;
  bool _processingStarted = false;
  double _soundLevel = 0.0;
  Timer? _endSpeechTimer;
  Map<String, dynamic>? _parsed;
  String _queryAnswer = '';
  String _errorMsg = '';

  @override
  void initState() {
    super.initState();
    _initSpeech();
  }

  void _handleSpeechStatus(String status) {
    if (!mounted) return;
    if ((status == 'done' || status == 'notListening') &&
        _stage == VoiceStage.listening &&
        !_processingStarted) {
      // Wait 700ms on Android because onResults often arrives right after onEndOfSpeech/notListening
      _endSpeechTimer?.cancel();
      _endSpeechTimer = Timer(const Duration(milliseconds: 700), () {
        if (!mounted || _stage != VoiceStage.listening || _processingStarted) return;
        final spoken = _textCtrl.text.trim();
        if (spoken.isNotEmpty) {
          _processText(spoken);
        } else {
          setState(() {
            _stage = VoiceStage.ready;
            _errorMsg = 'No speech detected. Speak clearly or type below.';
          });
        }
      });
    }
  }

  void _handleSpeechError(dynamic err) {
    if (!mounted) return;
    _endSpeechTimer?.cancel();
    final spoken = _textCtrl.text.trim();
    if (spoken.isNotEmpty && !_processingStarted) {
      _processText(spoken);
      return;
    }
    final code = err.errorMsg?.toString() ?? 'unknown';
    String friendly;
    if (code.contains('timeout') || code.contains('no_match')) {
      friendly = 'Didn\'t hear speech in time. Tap Mic and speak clearly right away, or type below.';
    } else if (code.contains('permission')) {
      friendly = 'Microphone permission denied. Please enable Microphone in Phone Settings → Apps → BoloHisaab.';
    } else if (code.contains('network')) {
      friendly = 'Speech recognition needs internet or an offline voice pack. You can also type below.';
    } else {
      friendly = 'Mic error ($code). Tap Mic to try again or type below.';
    }
    setState(() {
      _stage = VoiceStage.ready;
      _soundLevel = 0.0;
      _errorMsg = friendly;
    });
  }

  Future<void> _initSpeech() async {
    try {
      _sttAvailable = await _stt.initialize(
        onStatus: _handleSpeechStatus,
        onError: _handleSpeechError,
      );
      if (mounted) setState(() {});
    } catch (_) {}
  }

  @override
  void dispose() {
    _endSpeechTimer?.cancel();
    _stt.stop();
    _tts.stop();
    _textCtrl.dispose();
    super.dispose();
  }

  String _speechLocale(String lang) {
    return AppConstants.languages.firstWhere(
      (l) => l['code'] == lang,
      orElse: () => AppConstants.languages.last,
    )['speech']!;
  }

  Future<void> _speak(String text, String lang) async {
    try {
      await _tts.setLanguage(_speechLocale(lang));
      await _tts.setSpeechRate(0.48);
      await _tts.speak(text);
    } catch (_) {}
  }

  Future<void> _toggleMic() async {
    final lang = ref.read(appSyncProvider).language;
    if (_stage == VoiceStage.listening) {
      await _stt.stop();
      await Future.delayed(const Duration(milliseconds: 350));
      if (!mounted) return;
      final spoken = _textCtrl.text.trim();
      if (spoken.isNotEmpty && !_processingStarted) {
        await _processText(spoken);
      } else if (!_processingStarted) {
        setState(() {
          _stage = VoiceStage.ready;
          _errorMsg = 'No speech captured. Please speak clearly or type below.';
        });
      }
      return;
    }

    if (!_sttAvailable) {
      _sttAvailable = await _stt.initialize(
        onStatus: _handleSpeechStatus,
        onError: _handleSpeechError,
      );
      if (!_sttAvailable) {
        setState(() => _errorMsg = 'Speech recognition unavailable. Check Microphone permission & Google app on your phone.');
        return;
      }
    }

    _endSpeechTimer?.cancel();
    await _tts.stop(); // Release audio focus before opening mic on Android
    _textCtrl.clear();
    _processingStarted = false;
    setState(() {
      _errorMsg = '';
      _soundLevel = 0.0;
      _stage = VoiceStage.listening;
    });

    try {
      String targetLocale = _speechLocale(lang);
      final locales = await _stt.locales();
      if (locales.isNotEmpty &&
          !locales.any((l) => l.localeId.toLowerCase().replaceAll('_', '-') == targetLocale.toLowerCase())) {
        targetLocale = 'en-IN';
      }
      await _stt.listen(
        listenOptions: SpeechListenOptions(
          localeId: targetLocale,
          listenFor: const Duration(seconds: 45),
          pauseFor: const Duration(seconds: 8),
          listenMode: ListenMode.dictation,
          partialResults: true,
          onDevice: false,
          cancelOnError: false,
        ),
        onSoundLevelChange: (level) {
          if (mounted && _stage == VoiceStage.listening) {
            setState(() => _soundLevel = level.clamp(0.0, 10.0));
          }
        },
        onResult: (result) {
          if (!mounted) return;
          final words = result.recognizedWords.trim();
          if (words.isNotEmpty) {
            setState(() => _textCtrl.text = words);
          }
          if (result.finalResult && words.isNotEmpty && !_processingStarted) {
            _endSpeechTimer?.cancel();
            _stt.stop();
            _processText(words);
          }
        },
      );
    } catch (e) {
      if (mounted) {
        setState(() {
          _stage = VoiceStage.ready;
          _errorMsg = 'Could not start mic: $e';
        });
      }
    }
  }

  Future<void> _processText(String text) async {
    final clean = text.trim();
    if (clean.isEmpty || _processingStarted) return;
    _processingStarted = true;

    final lang = ref.read(appSyncProvider).language;
    setState(() {
      _stage = VoiceStage.processing;
      _errorMsg = '';
    });

    try {
      final res = await DioClient.instance.post('/voice/process', data: {'text': clean, 'language': lang});
      final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
      final intent = data['intent']?.toString() ?? 'record_work';

      if (intent.startsWith('query_') || data['needs_clarification'] == true) {
        final answer = data['spoken_response']?.toString() ?? 'Please provide more details.';
        setState(() {
          _parsed = data;
          _queryAnswer = answer;
          _stage = VoiceStage.queryResult;
        });
        await _speak(answer, lang);
      } else {
        setState(() {
          _parsed = data;
          _stage = VoiceStage.confirming;
        });
        if (data['spoken_response'] != null) {
          await _speak(data['spoken_response'].toString(), lang);
        }
      }
    } catch (e) {
      setState(() {
        _errorMsg = DioClient.extractError(e);
        _stage = VoiceStage.error;
      });
    }
  }

  Future<void> _confirmSave() async {
    if (_parsed == null) return;
    final sync = ref.read(appSyncProvider);
    setState(() => _stage = VoiceStage.saving);

    final entities = Map<String, dynamic>.from((_parsed!['entities'] as Map?) ?? _parsed!);
    final intent = _parsed!['intent']?.toString() ?? 'record_work';
    final today = DateTime.now().toIso8601String().split('T').first;
    final clientSyncId = 'voice_${DateTime.now().millisecondsSinceEpoch}';

    try {
      if (intent == 'record_work') {
        final payload = {
          'client_sync_id': clientSyncId,
          'work_date': entities['work_date'] ?? today,
          'start_time': entities['start_time'] ?? '08:00',
          'end_time': entities['end_time'] ?? '17:00',
          'break_duration': entities['break_duration'] ?? 60,
          'working_hours': entities['working_hours'] ?? 8,
          'agreed_wage': entities['agreed_wage'] ?? 0,
          'amount_received': entities['amount_received'] ?? 0,
          'notes': 'Recorded by voice: "${_textCtrl.text}"',
        };
        if (!sync.isOnline) {
          await LocalDatabase.insertLocalWorkEntry(payload);
          await ref.read(appSyncProvider.notifier).refreshPending();
        } else {
          await DioClient.instance.post('/work-entries', data: payload);
        }
      } else if (intent == 'record_payment') {
        final payload = {
          'client_sync_id': clientSyncId,
          'amount': entities['amount'] ?? entities['amount_received'] ?? 0,
          'payment_date': entities['work_date'] ?? today,
          'payment_method': 'cash',
          'payment_type': 'wage',
          'notes': 'Recorded by voice: "${_textCtrl.text}"',
        };
        if (!sync.isOnline) {
          await LocalDatabase.enqueueSync('CREATE_PAYMENT', clientSyncId, payload);
          await ref.read(appSyncProvider.notifier).refreshPending();
        } else {
          await DioClient.instance.post('/payments', data: payload);
        }
      } else if (intent == 'record_advance') {
        await DioClient.instance.post('/advances', data: {
          'amount': entities['amount'] ?? 0,
          'advance_date': today,
          'purpose': entities['purpose'] ?? 'Voice recorded advance',
        });
      }

      setState(() => _stage = VoiceStage.completed);
      await _speak(Translations.get(sync.language, 'workRecorded'), sync.language);
    } catch (e) {
      setState(() {
        _errorMsg = DioClient.extractError(e);
        _stage = VoiceStage.error;
      });
    }
  }

  void _reset() {
    _textCtrl.clear();
    _processingStarted = false;
    setState(() {
      _parsed = null;
      _queryAnswer = '';
      _errorMsg = '';
      _stage = VoiceStage.ready;
    });
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(appSyncProvider).language;
    String t(String k) => Translations.get(lang, k);

    return Scaffold(
      appBar: AppBar(
        title: Text(t('voiceAssistant')),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: DropdownButtonHideUnderline(
              child: DropdownButton<String>(
                value: lang,
                items: AppConstants.languages
                    .map((l) => DropdownMenuItem(value: l['code'], child: Text(l['native']!)))
                    .toList(),
                onChanged: (val) {
                  if (val != null) ref.read(appSyncProvider.notifier).setLanguage(val);
                },
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: _buildBody(t),
        ),
      ),
    );
  }

  Widget _buildBody(String Function(String) t) {
    if (_stage == VoiceStage.confirming && _parsed != null) {
      final entities = Map<String, dynamic>.from((_parsed!['entities'] as Map?) ?? _parsed!);
      final wage = (entities['agreed_wage'] ?? 0) as num;
      final received = (entities['amount_received'] ?? entities['amount'] ?? 0) as num;
      final pending = (entities['outstanding_amount'] ?? (wage - received).clamp(0, wage)) as num;

      return ListView(
        children: [
          Text(_parsed!['spoken_response']?.toString() ?? '', style: const TextStyle(color: AppColors.textSecondary, fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          AppCard(
            child: Column(
              children: [
                _confirmRow(Icons.calendar_today, 'Date', Formatters.dateLong(entities['work_date']?.toString())),
                const Divider(height: 22),
                _confirmRow(Icons.access_time, t('totalHours'), Formatters.timeRange(entities['start_time']?.toString() ?? '08:00', entities['end_time']?.toString() ?? '17:00')),
                const Divider(height: 22),
                _confirmRow(Icons.currency_rupee, t('agreed'), Formatters.currency(wage)),
                const Divider(height: 22),
                _confirmRow(Icons.check_circle_outline, t('received'), Formatters.currency(received)),
                const Divider(height: 22),
                _confirmRow(Icons.hourglass_bottom, t('pending'), Formatters.currency(pending)),
              ],
            ),
          ),
          const SizedBox(height: 20),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => context.push('/work/add', extra: entities),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                  icon: const Icon(Icons.edit_outlined),
                  label: Text(t('edit')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton.icon(onPressed: _confirmSave, icon: const Icon(Icons.check), label: Text(t('confirmSave'))),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              TextButton.icon(onPressed: _reset, icon: const Icon(Icons.refresh), label: Text(t('repeat'))),
              const SizedBox(width: 16),
              TextButton.icon(
                onPressed: _reset,
                icon: const Icon(Icons.close, color: AppColors.danger),
                label: Text(t('cancel'), style: const TextStyle(color: AppColors.danger)),
              ),
            ],
          ),
        ],
      );
    }

    if (_stage == VoiceStage.completed) {
      return Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const CircleAvatar(
            radius: 44,
            backgroundColor: AppColors.primaryLight,
            child: CircleAvatar(radius: 30, backgroundColor: AppColors.primary, child: Icon(Icons.check, color: Colors.white, size: 36)),
          ),
          const SizedBox(height: 20),
          Text(t('workRecorded'), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Text(t('workRecordedSub'), textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 32),
          ElevatedButton(onPressed: _reset, child: Text(t('addAnother'))),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () => context.go('/home'),
            style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
            child: Text(t('goHome')),
          ),
        ],
      );
    }

    if (_stage == VoiceStage.queryResult) {
      return Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const CircleAvatar(radius: 34, backgroundColor: AppColors.primaryLight, child: Icon(Icons.volume_up, color: AppColors.primaryDark, size: 32)),
          const SizedBox(height: 20),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('appTitle'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
                const SizedBox(height: 6),
                Text(_queryAnswer, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              ],
            ),
          ),
          const SizedBox(height: 24),
          ElevatedButton(onPressed: _reset, child: Text(t('repeat'))),
        ],
      );
    }

    if (_stage == VoiceStage.error) {
      return Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.error_outline, color: AppColors.danger, size: 52),
          const SizedBox(height: 12),
          Text(_errorMsg, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 24),
          ElevatedButton(onPressed: _reset, child: Text(t('repeat'))),
        ],
      );
    }

    final isListening = _stage == VoiceStage.listening;
    final isProcessing = _stage == VoiceStage.processing || _stage == VoiceStage.saving;

    return ListView(
      children: [
        const SizedBox(height: 16),
        Center(
          child: GestureDetector(
            onTap: isProcessing ? null : _toggleMic,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 120),
              width: isListening ? 136 + (_soundLevel * 2.5) : 136,
              height: isListening ? 136 + (_soundLevel * 2.5) : 136,
              decoration: BoxDecoration(shape: BoxShape.circle, color: isListening ? AppColors.dangerLight : AppColors.primaryLight),
              child: Center(
                child: Container(
                  width: 102,
                  height: 102,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: isListening ? AppColors.danger : AppColors.primaryDark,
                    boxShadow: [BoxShadow(color: (isListening ? AppColors.danger : AppColors.primary).withValues(alpha: 0.35), blurRadius: 18)],
                  ),
                  child: Icon(isListening ? Icons.stop : Icons.mic, color: Colors.white, size: 46),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 20),
        Text(
          isListening ? t('listening') : isProcessing ? t('extracting') : t('tapMic'),
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 4),
        Text(t('speakDetails'), textAlign: TextAlign.center, style: const TextStyle(color: AppColors.textSecondary)),
        if (isListening && _textCtrl.text.isNotEmpty) ...[
          const SizedBox(height: 14),
          AppCard(
            color: AppColors.primaryLight.withValues(alpha: 0.5),
            child: Text('"${_textCtrl.text}"', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.primaryDeep)),
          ),
        ],
        if (_errorMsg.isNotEmpty) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFFFF8E1), borderRadius: BorderRadius.circular(8)),
            child: Text(_errorMsg, style: const TextStyle(fontSize: 12, color: Color(0xFFB26A00))),
          ),
        ],
        const SizedBox(height: 24),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _textCtrl,
                decoration: InputDecoration(hintText: t('typeHint')),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 50,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(minimumSize: const Size(64, 50)),
                onPressed: isProcessing ? null : () => _processText(_textCtrl.text),
                child: const Icon(Icons.send),
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        AppCard(
          color: AppColors.background,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(t('youCanSay'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.textSecondary)),
              const SizedBox(height: 6),
              const Text('"I worked today from 8 AM to 5 PM. My daily wage is 600 rupees, and I received 400 rupees."', style: TextStyle(fontSize: 13)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _confirmRow(IconData icon, String label, String value) {
    return Row(
      children: [
        CircleAvatar(radius: 18, backgroundColor: AppColors.primaryLight, child: Icon(icon, size: 18, color: AppColors.primaryDark)),
        const SizedBox(width: 12),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
            Text(value.isEmpty ? 'Today' : value, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          ],
        ),
      ],
    );
  }
}
