import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, CheckCircle2, Send, Volume2, AlertCircle } from 'lucide-react';
import PageContainer from '../components/layout/PageContainer';
import Header from '../components/layout/Header';
import Button from '../components/common/Button';
import Card from '../components/common/Card';
import VoiceWaveform from '../components/voice/VoiceWaveform';
import VoiceConfirmation from '../components/voice/VoiceConfirmation';
import { useApp } from '../contexts/AppContext';
import { useVoiceRecognition } from '../hooks/useVoiceRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { useOfflineStatus } from '../hooks/useOfflineStatus';
import voiceService from '../services/voiceService';
import workService from '../services/workService';
import paymentService from '../services/paymentService';
import advanceService from '../services/advanceService';
import offlineStorage from '../services/offlineStorage';
import { LANGUAGES } from '../utils/constants';

const EXAMPLE_PROMPTS = {
  te: '"నేను ఈరోజు ఉదయం 8 నుండి సాయంత్రం 5 వరకు పని చేశాను. రోజు కూలీ ₹600, ₹400 అందుకున్నాను."',
  hi: '"मैंने आज सुबह 8 बजे से शाम 5 बजे तक काम किया। मेरी दिहाड़ी ₹600 है और ₹400 मिले।"',
  en: '"I worked today from 8 AM to 5 PM. My daily wage is 600 rupees, and I received 400 rupees."',
};

export default function VoiceAssistantPage() {
  const navigate = useNavigate();
  const { language, setLanguage, showToast } = useApp();
  const { isOnline } = useOfflineStatus();
  const { speak } = useSpeechSynthesis();

  const {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    error: micError,
    setTranscript,
    startListening,
    stopListening,
    resetTranscript,
  } = useVoiceRecognition(language);

  // States: ready | listening | processing | confirming | saving | completed | query_result | error
  const [stage, setStage] = useState('ready');
  const [manualText, setManualText] = useState('');
  const [parsedResult, setParsedResult] = useState(null);
  const [queryAnswer, setQueryAnswer] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isListening) {
      setStage('listening');
    }
  }, [isListening]);

  useEffect(() => {
    if (transcript) {
      setManualText(transcript);
    }
  }, [transcript]);

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
      if (manualText.trim() || transcript.trim()) {
        processText(manualText.trim() || transcript.trim());
      } else {
        setStage('ready');
      }
    } else {
      resetTranscript();
      setManualText('');
      setErrorMsg('');
      const started = startListening();
      if (started) {
        setStage('listening');
      }
    }
  };

  const processText = async (textToProcess) => {
    const clean = textToProcess.trim();
    if (!clean) return;

    setStage('processing');
    setErrorMsg('');
    try {
      const result = await voiceService.processTranscript(clean, language);
      setParsedResult(result);

      if (result.intent && result.intent.startsWith('query_')) {
        const answer = result.spoken_response || result.response_text || 'Here is your summary.';
        setQueryAnswer(answer);
        setStage('query_result');
        speak(answer, language);
      } else {
        setStage('confirming');
        if (result.spoken_response) {
          speak(result.spoken_response, language);
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not understand the voice input. Please try again.');
      setStage('error');
    }
  };

  const handleConfirmSave = async () => {
    if (!parsedResult) return;
    setStage('saving');
    const entities = parsedResult.entities || parsedResult;
    const intent = parsedResult.intent || 'record_work';

    try {
      const today = new Date().toISOString().split('T')[0];

      if (intent === 'record_work') {
        const payload = {
          work_date: entities.work_date || today,
          start_time: entities.start_time || '08:00',
          end_time: entities.end_time || '17:00',
          break_duration: entities.break_duration ?? 60,
          working_hours: entities.working_hours || 8,
          agreed_wage: Number(entities.agreed_wage || entities.wage || 0),
          amount_received: Number(entities.amount_received || 0),
          notes: `Recorded by voice: "${manualText}"`,
        };

        if (!isOnline) {
          await offlineStorage.addToSyncQueue({ type: 'CREATE_WORK_ENTRY', payload });
          showToast('Saved locally. Will sync when online.', 'info');
        } else {
          await workService.createEntry(payload);
        }
      } else if (intent === 'record_payment') {
        const payload = {
          amount: Number(entities.amount || entities.amount_received || 0),
          payment_date: entities.payment_date || today,
          payment_method: 'cash',
          payment_type: 'wage',
          notes: `Recorded by voice: "${manualText}"`,
        };
        if (!isOnline) {
          await offlineStorage.addToSyncQueue({ type: 'CREATE_PAYMENT', payload });
          showToast('Saved locally. Will sync when online.', 'info');
        } else {
          await paymentService.createPayment(payload);
        }
      } else if (intent === 'record_advance') {
        await advanceService.createAdvance({
          amount: Number(entities.amount || 0),
          advance_date: today,
          purpose: entities.purpose || 'Voice recorded advance',
        });
      }

      setStage('completed');
      speak('Record saved successfully!', language);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to save record');
      setStage('error');
    }
  };

  const handleEdit = () => {
    const entities = parsedResult?.entities || {};
    navigate('/work/add', { state: { prefill: entities } });
  };

  const handleReset = () => {
    resetTranscript();
    setManualText('');
    setParsedResult(null);
    setQueryAnswer('');
    setErrorMsg('');
    setStage('ready');
  };

  const currentLangObj = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  return (
    <PageContainer showNav={false} noPadding>
      <Header
        title="Voice Assistant"
        showBack
        rightAction={
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-1 rounded-pill bg-primary-50 text-primary-800 text-xs font-semibold border border-primary-200 focus:outline-none"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>
        }
      />

      <div className="p-5 flex-1 flex flex-col justify-between">
        {(stage === 'ready' || stage === 'listening' || stage === 'processing') && (
          <div className="flex flex-col items-center text-center space-y-6 pt-6">
            {/* Large Green Microphone Button */}
            <div className="relative flex items-center justify-center">
              {stage === 'listening' && (
                <span className="absolute w-40 h-40 rounded-full bg-primary-200/60 animate-ping" />
              )}
              <div className="w-36 h-36 rounded-full bg-primary-50 flex items-center justify-center">
                <button
                  onClick={handleMicToggle}
                  disabled={stage === 'processing'}
                  className={`w-28 h-28 rounded-full flex items-center justify-center text-white shadow-xl transition-transform active:scale-95 ${
                    stage === 'listening'
                      ? 'bg-red-500 hover:bg-red-600'
                      : 'bg-gradient-to-b from-primary-500 to-primary-700 hover:from-primary-600 hover:to-primary-800'
                  }`}
                  aria-label={stage === 'listening' ? 'Stop listening' : 'Start listening'}
                >
                  {stage === 'listening' ? (
                    <MicOff className="w-11 h-11" />
                  ) : (
                    <Mic className="w-11 h-11" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <h2 className="text-xl font-bold text-text-primary">
                {stage === 'listening'
                  ? 'Listening...'
                  : stage === 'processing'
                  ? 'Processing speech...'
                  : 'Tap Mic to Speak'}
              </h2>
              <p className="text-sm text-text-secondary mt-1">
                Speak your work details in {currentLangObj.label}
              </p>
            </div>

            <VoiceWaveform active={stage === 'listening'} />

            {(micError || !isSupported) && (
              <div className="w-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {micError || 'Browser speech recognition is unavailable. Type your sentence below to test.'}
                </span>
              </div>
            )}

            {/* Live transcript or manual fallback */}
            <div className="w-full space-y-2 text-left">
              <label className="block text-xs font-semibold text-text-secondary">
                Recognized / Type your message:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={interimTranscript ? `${manualText} ${interimTranscript}`.trim() : manualText}
                  onChange={(e) => {
                    setManualText(e.target.value);
                    setTranscript(e.target.value);
                  }}
                  placeholder="e.g. I worked today from 8 AM to 5 PM, wage 600, received 400"
                  className="flex-1 min-h-[44px] px-3.5 py-2 bg-white border border-border rounded-input text-sm focus:outline-none focus:border-primary-500"
                />
                <Button
                  size="md"
                  onClick={() => processText(manualText)}
                  disabled={!manualText.trim() || stage === 'processing'}
                  loading={stage === 'processing'}
                  icon={Send}
                >
                  Go
                </Button>
              </div>
            </div>

            <Card className="w-full bg-surface-bg text-left" padding="p-3.5">
              <p className="text-xs font-semibold text-text-secondary mb-1">You can say:</p>
              <p className="text-xs text-text-primary leading-relaxed">
                {EXAMPLE_PROMPTS[language] || EXAMPLE_PROMPTS.en}
              </p>
            </Card>
          </div>
        )}

        {stage === 'confirming' && (
          <VoiceConfirmation
            parsed={parsedResult}
            onConfirm={handleConfirmSave}
            onEdit={handleEdit}
            onRepeat={handleReset}
            onCancel={() => navigate('/home')}
          />
        )}

        {stage === 'saving' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-12">
            <div className="w-16 h-16 rounded-full bg-primary-50 text-primary-700 flex items-center justify-center mb-4 animate-pulse">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h2 className="text-lg font-bold text-text-primary">Saving record...</h2>
          </div>
        )}

        {stage === 'completed' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-8">
            <div className="w-24 h-24 rounded-full bg-primary-50 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-primary-500 text-white flex items-center justify-center shadow-md">
                <CheckCircle2 className="w-9 h-9" />
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-text-primary">Work Recorded!</h2>
              <p className="text-sm text-text-secondary mt-2 max-w-xs mx-auto">
                Your entry has been saved to your ledger and your dashboard totals are updated.
              </p>
            </div>
            <div className="w-full space-y-3 pt-4">
              <Button size="lg" fullWidth onClick={handleReset}>
                Add Another Work
              </Button>
              <Button variant="outline" size="lg" fullWidth onClick={() => navigate('/home')}>
                Go to Home
              </Button>
            </div>
          </div>
        )}

        {stage === 'query_result' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-8">
            <div className="w-16 h-16 rounded-full bg-primary-50 text-primary-700 flex items-center justify-center">
              <Volume2 className="w-8 h-8" />
            </div>
            <Card className="w-full text-left" padding="p-5">
              <p className="text-xs font-semibold text-primary-700 mb-1">BoloHisaab Answer</p>
              <p className="text-base font-medium text-text-primary leading-relaxed">
                {queryAnswer}
              </p>
            </Card>
            <div className="w-full space-y-3">
              <Button size="lg" fullWidth onClick={handleReset}>
                Ask Another Question
              </Button>
              <Button variant="outline" size="lg" fullWidth onClick={() => navigate('/home')}>
                Go to Home
              </Button>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-8">
            <AlertCircle className="w-12 h-12 text-red-500" />
            <h2 className="text-lg font-bold text-text-primary">Could not process</h2>
            <p className="text-sm text-text-secondary max-w-xs">{errorMsg}</p>
            <div className="w-full space-y-2.5 pt-2">
              <Button fullWidth onClick={handleReset}>
                Try Again
              </Button>
              <Button variant="outline" fullWidth onClick={() => navigate('/work/add')}>
                Enter Manually
              </Button>
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
