// Test 6.4: zatrzymanie węzła 2 (MasterCard) i powrót.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const API = 'http://localhost:8080/api/v1';
const K = { VISA: '4111111111111111', MC: '5555555555554444', AMEX: '378282246310005' };
async function z(metoda, sciezka, { token, kluczApi, cialo, idem } = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  if (kluczApi) h['X-Api-Key'] = kluczApi;
  if (idem) h['Idempotency-Key'] = randomUUID();
  const t0 = performance.now();
  const r = await fetch(API + sciezka, { method: metoda, headers: h, body: cialo ? JSON.stringify(cialo) : undefined });
  const t = await r.text();
  return { status: r.status, dane: t ? JSON.parse(t) : null, ms: Math.round(performance.now() - t0) };
}
const nip = () => { const w=[6,5,7,2,3,4,5,6,7]; for(;;){const c=Array.from({length:9},(_,i)=>i?Math.floor(Math.random()*10):1+Math.floor(Math.random()*9)); const k=c.reduce((s,v,i)=>s+v*w[i],0)%11; if(k<10) return c.join('')+k;} };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const log = []; const L = (...a) => { const s = a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); log.push(s); };
const token = (await z('POST', '/auth/logowanie', { cialo: { login: 'admin', haslo: process.env.ADMIN_PASSWORD } })).dane.token;
const sklep = (await z('POST', '/sklepy', { token, idem: true, cialo: { nazwa: 'Sklep test awarii', nip: nip(), kategoriaMcc: '5732', emailKontaktowy: 'awaria@example.com' } })).dane;
const klucz = (await z('POST', `/sklepy/${sklep.id}/klucz-api`, { token, idem: true })).dane.kluczApi;
const plac = (siec) => z('POST', '/platnosci/autoryzacje', { kluczApi: klucz, cialo: { idZadania: `awaria-${randomUUID().slice(0, 12)}`, numerKarty: K[siec], kwota: 100, waluta: 'PLN' } });
for (let i = 0; i < 40; i++) { const r = await Promise.all(['MC', 'AMEX'].map(plac)); if (r.every((x) => x.status === 200 || x.status === 201)) break; await sleep(3000); }
const od = encodeURIComponent(new Date(Date.now() - 86400000).toISOString()), doo = encodeURIComponent(new Date(Date.now() + 86400000).toISOString());
async function stan(etap) {
  L(`--- ${etap}`);
  for (const s of ['VISA', 'MC', 'AMEX']) { const r = await plac(s); L(`autoryzacja ${s}:`, r.status, r.dane?.decyzja ?? r.dane?.kod, r.dane?.komunikat ?? '', `${r.ms} ms`); }
  const kl = await z('GET', '/klienci?rozmiar=5', { token }); L('lista klientow:', kl.status, `elementow ${kl.dane?.elementy?.length}`, `zrodlo ${kl.dane?.zrodlo ?? '-'}`, `${kl.ms} ms`);
  const tr = await z('GET', '/transakcje?rozmiar=5', { token }); L('lista transakcji:', tr.status, `czesciowy ${tr.dane?.czesciowy}`, `brakujace ${JSON.stringify(tr.dane?.brakujaceSieci ?? [])}`, `${tr.ms} ms`);
  const ra = await z('GET', `/raporty/obroty-sklepu?idSklepu=${sklep.id}&od=${od}&do=${doo}`, { token }); L('raport obrotow:', ra.status, `czesciowy ${ra.dane?.czesciowy}`, `brakujace ${JSON.stringify(ra.dane?.brakujaceSieci)}`, `${ra.ms} ms`);
  const ka = await z('GET', '/karty?rozmiar=5&siec=MC', { token }); L('karty sieci MC:', ka.status, ka.dane?.kod ?? `elementow ${ka.dane?.elementy?.length}`, `${ka.ms} ms`);
  const nk = await z('POST', '/klienci', { token, idem: true, cialo: { imie: 'Awaria', nazwisko: etap.replace(/\W/g, '').slice(0, 20) || 'Test', email: `awaria.${randomUUID().slice(0, 8)}@example.com`, kraj: 'PL' } });
  L('dodanie klienta (wezel 1):', nk.status, nk.dane?.id ?? nk.dane?.kod, `${nk.ms} ms`);
  const w = await z('GET', '/wezly/stan', { token }); L('stan wezlow:', (w.dane?.wezly ?? []).map((x) => `${x.siec}:${x.dostepny ? 'ok' : 'NIEDOSTEPNY'}`).join(' '));
  return nk.dane?.email ?? null;
}
await stan('PRZED AWARIA');
execSync('docker stop mastercard-db'); const tStop = Date.now(); L('docker stop mastercard-db');
await stan('MASTERCARD ZATRZYMANY');
const nowy = (await z('POST', '/klienci', { token, idem: true, cialo: { imie: 'Podczas', nazwisko: 'Awarii', email: `podczas.awarii.${randomUUID().slice(0, 6)}@example.com`, kraj: 'PL' } })).dane;
L('klient dodany podczas awarii:', nowy?.id, nowy?.email);
execSync('docker start mastercard-db'); const tStart = Date.now(); L(`docker start mastercard-db (awaria trwała ${Math.round((tStart - tStop) / 1000)} s)`);
let tAut = null;
for (let i = 0; i < 200; i++) { const r = await plac('MC'); if (r.dane?.decyzja === 'ZATWIERDZONA') { tAut = Date.now(); break; } await sleep(2000); }
L(`pierwsza zatwierdzona autoryzacja MC po ${Math.round((tAut - tStart) / 1000)} s od startu kontenera`);
writeFileSync('awaria-wynik.json', JSON.stringify({ log, idKlientaPodczasAwarii: nowy?.id, email: nowy?.email, tStart }, null, 2));
await stan('PO POWROCIE');
