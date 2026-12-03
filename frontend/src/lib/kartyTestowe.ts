import type { KodSieci } from '../api/types';

/** Publiczne numery testowe z README backendu (karty demo wydawane przy pierwszym starcie, limit 5000 zł). */
export const KARTY_TESTOWE: { numer: string; siec: KodSieci }[] = [
  { numer: '4111111111111111', siec: 'VISA' },
  { numer: '4012888888881881', siec: 'VISA' },
  { numer: '5555555555554444', siec: 'MC' },
  { numer: '5105105105105100', siec: 'MC' },
  { numer: '2223003122003222', siec: 'MC' },
  { numer: '378282246310005', siec: 'AMEX' },
  { numer: '371449635398431', siec: 'AMEX' },
];

export const skrotKarty = (numer: string) => `${numer.slice(0, 4)}…${numer.slice(-4)}`;

export const noweIdZadania = (prefiks: string) =>
  `${prefiks}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
