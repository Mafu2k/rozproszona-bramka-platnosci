// Pomiary do sprawozdania: 6.1 (czas odpowiedzi przy rosnącej liczbie danych) i 6.2/6.5 (obciążenie).
// Użycie: node pomiary.mjs <6.1|obciazenie> ; hasło administratora w zmiennej ADMIN_PASSWORD.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const API = 'http://localhost:8080/api/v1';
const KARTY = ['4111111111111111', '4012888888881881', '5555555555554444', '5105105105105100', '2223003122003222', '378282246310005', '371449635398431'];
const tryb = process.argv[2];
const wyjscie = process.argv[3];

async function zadanie(metoda, sciezka, { token, kluczApi, cialo, idem } = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  if (kluczApi) h['X-Api-Key'] = kluczApi;
  if (idem) h['Idempotency-Key'] = randomUUID();
  const t0 = performance.now();
  const r = await fetch(API + sciezka, { method: metoda, headers: h, body: cialo ? JSON.stringify(cialo) : undefined });
  const tekst = await r.text();
  const ms = performance.now() - t0;
  if (!r.ok) throw new Error(`${metoda} ${sciezka} -> ${r.status} ${tekst.slice(0, 200)}`);
  return { dane: tekst ? JSON.parse(tekst) : null, ms };
}

function nip() {
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  for (;;) {
    const c = Array.from({ length: 9 }, (_, i) => (i === 0 ? 1 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 10)));
    const k = c.reduce((s, v, i) => s + v * w[i], 0) % 11;
    if (k < 10) return c.join('') + k;
  }
}

const sortuj = (a) => Float64Array.from(a).sort();
const pc = (s, p) => (s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))] : 0);
const statystyki = (czasy) => {
  const s = sortuj(czasy);
  return { n: s.length, sr: s.reduce((a, b) => a + b, 0) / (s.length || 1), p50: pc(s, 50), p95: pc(s, 95), p99: pc(s, 99), max: s[s.length - 1] ?? 0 };
};

async function autoryzacje(kluczApi, n, rownoleglosc, prefiks) {
  let nastepny = 0, zatw = 0, odrz = 0, bledy = 0, przyklad;
  const czasy = [];
  const start = performance.now();
  async function watek() {
    for (;;) {
      const i = nastepny++;
      if (i >= n) return;
      try {
        const { dane, ms } = await zadanie('POST', '/platnosci/autoryzacje', {
          kluczApi,
          cialo: { idZadania: `${prefiks}-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 6)}`, numerKarty: KARTY[i % KARTY.length], kwota: 1, waluta: 'PLN' },
        });
        czasy.push(ms);
        dane.decyzja === 'ZATWIERDZONA' ? zatw++ : odrz++;
      } catch (e) {
        bledy++;
        przyklad ??= e.message;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(rownoleglosc, n) }, watek));
  const calkowity = performance.now() - start;
  return { n, rownoleglosc, calkowityMs: calkowity, przepustowosc: n / (calkowity / 1000), zatw, odrz, bledy, przyklad, ...statystyki(czasy) };
}

async function powtorz(k, f) {
  const czasy = [];
  for (let i = 0; i < k; i++) czasy.push((await f()).ms);
  return statystyki(czasy);
}

const token = (await zadanie('POST', '/auth/logowanie', { cialo: { login: 'admin', haslo: process.env.ADMIN_PASSWORD } })).dane.token;

async function nowySklep(nazwa) {
  const sklep = (await zadanie('POST', '/sklepy', { token, idem: true, cialo: { nazwa, nip: nip(), kategoriaMcc: '5732', url: 'https://pomiar.example.com', emailKontaktowy: 'pomiar@example.com' } })).dane;
  const klucz = (await zadanie('POST', `/sklepy/${sklep.id}/klucz-api`, { token, idem: true })).dane.kluczApi;
  // Sklep musi dotrzeć do replik MC i AmEx (odświeżanie co 30 s).
  for (let i = 0; i < 30; i++) {
    const r = await Promise.all([KARTY[2], KARTY[5]].map((numer) =>
      fetch(`${API}/platnosci/autoryzacje`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': klucz }, body: JSON.stringify({ idZadania: `rozgrzewka-${randomUUID().slice(0, 8)}`, numerKarty: numer, kwota: 1, waluta: 'PLN' }) }).then((x) => x.status)));
    if (r.every((s) => s === 200 || s === 201)) break;
    await new Promise((ok) => setTimeout(ok, 3000));
  }
  return { id: sklep.id, klucz };
}

const wyniki = { data: new Date().toISOString() };

if (tryb === '6.1') {
  const sklep = await nowySklep('Sklep pomiarowy 6.1');
  const od = new Date(Date.now() - 86400000).toISOString();
  const doo = new Date(Date.now() + 86400000).toISOString();
  wyniki.idSklepu = sklep.id;
  wyniki.poziomy = [];
  let jest = 2; // dwie autoryzacje rozgrzewające
  for (const poziom of [100, 1000, 10000]) {
    const pomiarAut = 30;
    if (poziom - pomiarAut - jest > 0) await autoryzacje(sklep.klucz, poziom - pomiarAut - jest, 20, 'dane61');
    const aut = await autoryzacje(sklep.klucz, pomiarAut, 1, 'pomiar61');
    jest = poziom;
    const raport = await powtorz(20, () => zadanie('GET', `/raporty/obroty-sklepu?idSklepu=${sklep.id}&od=${encodeURIComponent(od)}&do=${encodeURIComponent(doo)}`, { token }));
    const lista = await powtorz(20, () => zadanie('GET', `/transakcje?idSklepu=${sklep.id}&rozmiar=50`, { token }));
    const statSieci = await powtorz(10, () => zadanie('GET', `/raporty/statystyki-sieci?od=${encodeURIComponent(od)}&do=${encodeURIComponent(doo)}`, { token }));
    const wiersz = { poziom, autoryzacja: aut, raportObrotow: raport, listaTransakcji: lista, statystykiSieci: statSieci };
    wyniki.poziomy.push(wiersz);
    console.log(poziom, 'aut p50', aut.p50.toFixed(1), 'raport p50', raport.p50.toFixed(1), 'lista p50', lista.p50.toFixed(1), 'stat p50', statSieci.p50.toFixed(1));
  }
} else if (tryb === 'obciazenie') {
  const sklep = await nowySklep('Sklep pomiarowy 6.2');
  wyniki.idSklepu = sklep.id;
  wyniki.serie = [];
  for (const [n, r] of [[1, 1], [10, 10], [100, 100], [100, 20], [1000, 20], [10000, 20], [100000, 20]]) {
    const w = await autoryzacje(sklep.klucz, n, r, `obc-${n}`);
    delete w.przyklad;
    wyniki.serie.push(w);
    console.log(n, 'rown', r, 'calk', Math.round(w.calkowityMs), 'ms', 'tps', w.przepustowosc.toFixed(1), 'sr', w.sr.toFixed(1), 'p95', w.p95.toFixed(1), 'bledy', w.bledy, 'odrz', w.odrz);
  }
}
writeFileSync(wyjscie, JSON.stringify(wyniki, null, 2));
