import { useApp } from '../contexts/AppContext';

export function useTranslation() {
  const { language, setLanguage, t } = useApp();
  return { language, setLanguage, t };
}

export default useTranslation;
