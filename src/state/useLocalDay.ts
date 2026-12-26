import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDate } from '../domain/ledger';

export function useLocalDay() {
  const [day, setDay] = useState(localDate);
  useEffect(() => {
    const update = () => { if (AppState.currentState === 'active') setDay(localDate()); };
    const listener = AppState.addEventListener('change', state => { if (state === 'active') setDay(localDate()); });
    const timer = setInterval(update, 60000);
    return () => { listener.remove(); clearInterval(timer); };
  }, []);
  return day;
}
