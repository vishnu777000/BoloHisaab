import { useState, useRef, useCallback, useEffect } from 'react';

const LANG_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

export function useVoiceRecognition(language = 'en') {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const isSupported = Boolean(SpeechRecognition);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    setInterimTranscript('');

    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Please type your details below or use Chrome/Edge.');
      return false;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = LANG_MAP[language] || 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += piece;
          } else {
            interim += piece;
          }
        }
        if (final) {
          setTranscript((prev) => (prev ? `${prev} ${final}`.trim() : final.trim()));
        }
        setInterimTranscript(interim);
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission denied. Please allow microphone access or type your entry below.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Please speak clearly and try again.');
        } else if (event.error === 'language-not-supported') {
          setError(`Selected language (${language}) is not supported by your browser speech engine. Please type or switch to English.`);
        } else {
          setError(`Speech recognition error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      return true;
    } catch (err) {
      setIsListening(false);
      setError(err.message || 'Could not start microphone.');
      return false;
    }
  }, [SpeechRecognition, language]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    setError(null);
  }, []);

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    error,
    setTranscript,
    startListening,
    stopListening,
    resetTranscript,
  };
}

export default useVoiceRecognition;
