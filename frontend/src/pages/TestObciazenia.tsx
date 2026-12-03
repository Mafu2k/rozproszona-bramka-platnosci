import { useEffect, useRef, useState } from 'react';
import { DownloadSimple, Lightning, Stop } from '@phosphor-icons/react';
import { api } from '../api/client';
import type { WynikPlatnosci } from '../api/types';
import { Pole, Potwierdzenie } from '../components/ui';
import { jakoApiError, opisBledu } from '../lib/bledy';
import { KARTY_TESTOWE, noweIdZadania, skrotKarty } from '../lib/kartyTestowe';
import { kwota as formatKwoty, naGrosze, procent } from '../lib/format';

const PROGI = [1, 10, 100, 1_000, 10_000, 100_000];
const ROWNOLEGLOSC = [1, 6, 20, 50];
/** Od tej liczby zapytań prosimy o potwierdzenie (dużo zapisów w bazach, test trwa minuty). */
const PROG_POTWIERDZENIA = 10_000;
const WSZYSTKIE = 'wszystkie';

interface WynikTestu {
  n: number;
  wyslane: number;
  karty: string;
  rownoleglosc: number;
  kwota: number;
  calkowityMs: number;
  przepustowosc: number;
  sredniMs: number;
  p50: number;
  p95: number;
  p99: number;
  maxMs: number;
  zatwierdzone: number;
  odrzucone: number;
  bledy: number;
  przerwany: boolean;
  przykladBledu?: string;
}

interface Postep {
  gotowe: number;
  n: number;
  uplynelo: number;
  bledy: number;
}

interface Pomiar {
  wyslane: number;
  calkowityMs: number;
  czasy: Float64Array;
  zatwierdzone: number;
  odrzucone: number;
  bledy: number;
  przykladBledu?: string;
}

/**
 * Wysyła n autoryzacji przez `rownoleglosc` „wątków” pobierających kolejne numery zapytań.
 * Funkcja poza komponentem: pomiar czasu nie jest częścią renderowania.
 */
async function wykonajTest(opcje: {
  n: number;
  rownoleglosc: number;
  karty: string[];
  grosze: number;
  kluczApi: string;
  przerwano: () => boolean;
  onPostep: (p: Postep) => void;
}): Promise<Pomiar> {
  const { n, rownoleglosc, karty, grosze, kluczApi, przerwano, onPostep } = opcje;
  const czasy = new Float64Array(n);
  let nastepny = 0;
  let gotowe = 0;
  let zatwierdzone = 0;
  let odrzucone = 0;
  let bledy = 0;
  let przykladBledu: string | undefined;
  const start = performance.now();
  onPostep({ gotowe: 0, n, uplynelo: 0, bledy: 0 });

  // Odświeżanie paska postępu najwyżej co 200 ms, żeby nie przeciążać przeglądarki przy 100 000 zapytań.
  const odswiezanie = window.setInterval(() => {
    onPostep({ gotowe, n, uplynelo: performance.now() - start, bledy });
  }, 200);

  async function watek() {
    while (!przerwano()) {
      const i = nastepny++;
      if (i >= n) return;
      const t0 = performance.now();
      try {
        const { dane } = await api.sklep<WynikPlatnosci>('POST', '/platnosci/autoryzacje', kluczApi, {
          idZadania: noweIdZadania('test'),
          numerKarty: karty[i % karty.length],
          kwota: grosze,
          waluta: 'PLN',
        });
        if (dane.decyzja === 'ZATWIERDZONA') zatwierdzone++;
        else odrzucone++;
      } catch (e) {
        bledy++;
        przykladBledu ??= opisBledu(jakoApiError(e));
      }
      czasy[i] = performance.now() - t0;
      gotowe++;
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(rownoleglosc, n) }, watek));
  } finally {
    window.clearInterval(odswiezanie);
  }

  return {
    wyslane: gotowe,
    calkowityMs: performance.now() - start,
    czasy: czasy.slice(0, gotowe).sort(),
    zatwierdzone,
    odrzucone,
    bledy,
    przykladBledu,
  };
}

function percentyl(posortowane: Float64Array, p: number): number {
  if (posortowane.length === 0) return 0;
  const i = Math.min(posortowane.length - 1, Math.ceil((p / 100) * posortowane.length) - 1);
  return posortowane[Math.max(0, i)];
}

function czasTekst(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)} s`;
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

const liczba = (n: number) => n.toLocaleString('pl-PL');

/**
 * Test obciążenia (6.2 / 6.5): N autoryzacji wysyłanych przez stałą liczbę równoległych „wątków”.
 * Każde żądanie ma własne idZadania, więc każde tworzy nową transakcję w węźle sieci karty.
 */
export function TestObciazenia({ kluczApi }: { kluczApi: string }) {
  const [n, setN] = useState(100);
  const [innaLiczba, setInnaLiczba] = useState('');
  const [rownoleglosc, setRownoleglosc] = useState(6);
  const [karta, setKarta] = useState(WSZYSTKIE);
  const [kwotaTekst, setKwotaTekst] = useState('0,01');
  const [postep, setPostep] = useState<Postep | null>(null);
  const [wyniki, setWyniki] = useState<WynikTestu[]>([]);
  const [potwierdzenie, setPotwierdzenie] = useState(false);
  const zatrzymaj = useRef(false);
  const trwa = postep !== null;

  // Przerwanie testu przy wyjściu ze strony panelu i ostrzeżenie przy zamykaniu karty przeglądarki.
  useEffect(() => () => void (zatrzymaj.current = true), []);
  useEffect(() => {
    if (!trwa) return;
    const ostrzez = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ostrzez);
    return () => window.removeEventListener('beforeunload', ostrzez);
  }, [trwa]);

  const grosze = naGrosze(kwotaTekst);
  const karty = karta === WSZYSTKIE ? KARTY_TESTOWE.map((k) => k.numer) : [karta];
  // Karty demo mają limit 5000 zł – ostrzegamy, gdy test może wyczerpać środki i dać same odmowy 51.
  const obciazenieKarty = grosze ? (grosze * n) / karty.length : 0;
  const ryzykoLimitu = obciazenieKarty > 400_000;

  function kliknijStart() {
    if (n >= PROG_POTWIERDZENIA) setPotwierdzenie(true);
    else void uruchom();
  }

  async function uruchom() {
    setPotwierdzenie(false);
    if (!grosze || grosze < 1) return;
    zatrzymaj.current = false;

    const m = await wykonajTest({
      n,
      rownoleglosc,
      karty,
      grosze,
      kluczApi,
      przerwano: () => zatrzymaj.current,
      onPostep: setPostep,
    });
    const suma = m.czasy.reduce((s, v) => s + v, 0);
    setWyniki((w) => [
      {
        n,
        wyslane: m.wyslane,
        karty: karta === WSZYSTKIE ? `${karty.length} karty (3 sieci)` : skrotKarty(karta),
        rownoleglosc,
        kwota: grosze,
        calkowityMs: Math.round(m.calkowityMs),
        przepustowosc: m.wyslane / (m.calkowityMs / 1000),
        sredniMs: m.wyslane ? Math.round(suma / m.wyslane) : 0,
        p50: Math.round(percentyl(m.czasy, 50)),
        p95: Math.round(percentyl(m.czasy, 95)),
        p99: Math.round(percentyl(m.czasy, 99)),
        maxMs: Math.round(m.czasy[m.czasy.length - 1] ?? 0),
        zatwierdzone: m.zatwierdzone,
        odrzucone: m.odrzucone,
        bledy: m.bledy,
        przerwany: m.wyslane < n,
        przykladBledu: m.przykladBledu,
      },
      ...w,
    ]);
    setPostep(null);
  }

  function eksportujCsv() {
    const naglowek = [
      'zapytan', 'wykonanych', 'karty', 'rownoleglosc', 'kwota_gr', 'czas_calkowity_ms', 'zapytan_na_s',
      'sredni_ms', 'p50_ms', 'p95_ms', 'p99_ms', 'max_ms', 'zatwierdzone', 'odrzucone', 'bledy', 'przerwany',
    ];
    const wiersze = [...wyniki].reverse().map((w) =>
      [
        w.n, w.wyslane, `"${w.karty}"`, w.rownoleglosc, w.kwota, w.calkowityMs, w.przepustowosc.toFixed(1),
        w.sredniMs, w.p50, w.p95, w.p99, w.maxMs, w.zatwierdzone, w.odrzucone, w.bledy, w.przerwany ? 'tak' : 'nie',
      ].join(';'),
    );
    const blob = new Blob([[naglowek.join(';'), ...wiersze].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `test-obciazenia-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const ukonczono = postep ? (postep.gotowe / postep.n) * 100 : 0;
  const uplynelo = postep?.uplynelo ?? 0;
  const tempo = postep && uplynelo > 0 ? postep.gotowe / (uplynelo / 1000) : 0;
  const zostalo = postep && tempo > 0 ? ((postep.n - postep.gotowe) / tempo) * 1000 : 0;

  return (
    <section className="panel">
      <div className="panel-naglowek">
        <h2>
          <Lightning aria-hidden /> Test obciążenia
        </h2>
        {wyniki.length > 0 && !trwa && (
          <button type="button" className="przycisk przycisk-maly" onClick={eksportujCsv}>
            <DownloadSimple aria-hidden /> Eksport CSV
          </button>
        )}
      </div>
      <p className="wyciszony maly">
        Wysyła N autoryzacji przez stałą liczbę równoległych połączeń i mierzy czasy (NFR2: średnio poniżej 1 s, bez
        błędów). Każde zapytanie zapisuje nową transakcję w węźle sieci karty, więc duży test zwiększa też ilość danych w
        bazach. Przeglądarka wysyła najwyżej ok. 6 żądań naraz do jednego serwera, więc wyższa równoległość tylko
        dokłada kolejkę po stronie przeglądarki i czasy są wyższe niż w samej bramce. Pomiar NFR2 bez tego narzutu jest w{' '}
        <code>docs/wyniki-testow.md</code>, a do większego ruchu służy generator ruchu backendu.
      </p>

      <div className="ustawienia-testu">
        <Pole etykieta="Liczba zapytań">
          <div className="segment" role="group" aria-label="Liczba zapytań">
            {PROGI.map((v) => (
              <button
                key={v}
                type="button"
                className={n === v && !innaLiczba ? 'aktywny' : undefined}
                aria-pressed={n === v && !innaLiczba}
                disabled={trwa}
                onClick={() => {
                  setInnaLiczba('');
                  setN(v);
                }}
              >
                {liczba(v)}
              </button>
            ))}
          </div>
        </Pole>
        <Pole etykieta="Inna liczba">
          <input
            type="number"
            min={1}
            max={1_000_000}
            value={innaLiczba}
            placeholder="np. 5000"
            disabled={trwa}
            onChange={(e) => {
              setInnaLiczba(e.target.value);
              const v = Math.floor(Number(e.target.value));
              if (v >= 1) setN(Math.min(v, 1_000_000));
            }}
          />
        </Pole>
        <Pole etykieta="Równoległość">
          <select value={rownoleglosc} onChange={(e) => setRownoleglosc(Number(e.target.value))} disabled={trwa}>
            {ROWNOLEGLOSC.map((r) => (
              <option key={r} value={r}>
                {r} {r === 1 ? '(jedno po drugim)' : r === 6 ? '(limit przeglądarki)' : ''}
              </option>
            ))}
          </select>
        </Pole>
        <Pole etykieta="Karty">
          <select value={karta} onChange={(e) => setKarta(e.target.value)} disabled={trwa}>
            <option value={WSZYSTKIE}>Wszystkie karty demo (Visa, MC, AmEx)</option>
            {KARTY_TESTOWE.map((k) => (
              <option key={k.numer} value={k.numer}>
                {k.siec} {skrotKarty(k.numer)}
              </option>
            ))}
          </select>
        </Pole>
        <Pole etykieta="Kwota jednej płatności (PLN)" blad={grosze === null || grosze < 1 ? 'Podaj kwotę, np. 0,01' : undefined}>
          <input value={kwotaTekst} onChange={(e) => setKwotaTekst(e.target.value)} inputMode="decimal" disabled={trwa} />
        </Pole>
      </div>

      {ryzykoLimitu && (
        <div className="baner baner-ostrzezenie maly">
          Każda karta zostanie obciążona ok. {formatKwoty(Math.round(obciazenieKarty))}, a karty demo mają limit 5000 zł.
          Część płatności dostanie odmowę 51 (brak środków). Zmniejsz kwotę albo wybierz wszystkie karty.
        </div>
      )}

      <div className="akcje">
        {!trwa ? (
          <button
            type="button"
            className="przycisk przycisk-glowny"
            disabled={!kluczApi || !grosze || grosze < 1}
            onClick={kliknijStart}
          >
            <Lightning aria-hidden /> Uruchom: {liczba(n)} {n === 1 ? 'zapytanie' : 'zapytań'}
          </button>
        ) : (
          <button type="button" className="przycisk przycisk-niebezpieczny" onClick={() => (zatrzymaj.current = true)}>
            <Stop aria-hidden weight="fill" /> Zatrzymaj
          </button>
        )}
        {!kluczApi && <span className="maly wyciszony">Wpisz najpierw klucz API sklepu.</span>}
      </div>

      {postep && (
        <div className="postep" role="status" aria-live="polite">
          <div
            className="postep-pasek"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={postep.n}
            aria-valuenow={postep.gotowe}
            aria-label="Postęp testu"
          >
            <span style={{ transform: `scaleX(${ukonczono / 100})` }} />
          </div>
          <div className="postep-opis maly">
            <strong>
              {liczba(postep.gotowe)} / {liczba(postep.n)}
            </strong>{' '}
            ({procent(ukonczono)}) · {tempo.toFixed(0)} zap./s · minęło {czasTekst(uplynelo)}
            {postep.gotowe > 0 && postep.gotowe < postep.n && ` · zostało ok. ${czasTekst(zostalo)}`}
            {postep.bledy > 0 && <span className="tekst-blad"> · błędy: {liczba(postep.bledy)}</span>}
          </div>
        </div>
      )}

      {wyniki.length > 0 && (
        <div className="tabela-kontener">
          <table className="tabela">
            <thead>
              <tr>
                <th className="liczba">Zapytań</th>
                <th>Karty</th>
                <th className="liczba">Równol.</th>
                <th className="liczba">Czas całkowity</th>
                <th className="liczba">Zap./s</th>
                <th className="liczba">Średni</th>
                <th className="liczba">p50</th>
                <th className="liczba">p95</th>
                <th className="liczba">p99</th>
                <th className="liczba">Maks.</th>
                <th className="liczba">Zatwierdz.</th>
                <th className="liczba">Odrzuc.</th>
                <th className="liczba">Błędy</th>
              </tr>
            </thead>
            <tbody>
              {wyniki.map((w, i) => (
                <tr key={i}>
                  <td className="liczba">
                    {liczba(w.n)}
                    {w.przerwany && (
                      <div className="maly tekst-ostrzezenie">przerwany po {liczba(w.wyslane)}</div>
                    )}
                  </td>
                  <td>{w.karty}</td>
                  <td className="liczba">{w.rownoleglosc}</td>
                  <td className="liczba">{czasTekst(w.calkowityMs)}</td>
                  <td className="liczba">{w.przepustowosc.toFixed(1)}</td>
                  <td className="liczba">{w.sredniMs} ms</td>
                  <td className="liczba">{w.p50} ms</td>
                  <td className="liczba">{w.p95} ms</td>
                  <td className="liczba">{w.p99} ms</td>
                  <td className="liczba">{w.maxMs} ms</td>
                  <td className="liczba">{liczba(w.zatwierdzone)}</td>
                  <td className="liczba">{liczba(w.odrzucone)}</td>
                  <td className={`liczba${w.bledy ? ' tekst-blad' : ''}`} title={w.przykladBledu}>
                    {liczba(w.bledy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {wyniki.some((w) => w.przykladBledu) && (
        <p className="maly wyciszony">
          Przykładowy błąd: {wyniki.find((w) => w.przykladBledu)?.przykladBledu}
        </p>
      )}

      {potwierdzenie && (
        <Potwierdzenie
          tytul={`Test na ${liczba(n)} zapytań`}
          tresc={
            <>
              <p>
                Test wyśle <strong>{liczba(n)}</strong> autoryzacji po {formatKwoty(grosze ?? 0)} i zapisze tyle samo
                transakcji w bazach węzłów.
              </p>
              <p className="wyciszony maly">
                Przy kilkuset zapytaniach na sekundę potrwa to kilka minut. Nie zamykaj tej karty przeglądarki. Test
                możesz w każdej chwili zatrzymać.
              </p>
            </>
          }
          przycisk="Uruchom test"
          onTak={() => void uruchom()}
          onNie={() => setPotwierdzenie(false)}
        />
      )}
    </section>
  );
}
