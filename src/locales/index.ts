import { Language } from '../types';
import { en } from './en';
import { ar } from './ar';

export function getTranslator(lang: Language) {
  const dict = lang === 'ar' ? ar : en;
  return (key: string): string => dict[key] ?? en[key] ?? key;
}
