# Panel bramki płatności (frontend)

React 18, TypeScript i Vite. Panel korzysta z REST API opisanego w [`../api/openapi.yaml`](../api/openapi.yaml), zasady są w [`../docs/notatka-dla-frontendu.md`](../docs/notatka-dla-frontendu.md).

## Uruchomienie

Wymagany Node.js 20.19+.

```bash
cd frontend
npm install
```

| Tryb | Co uruchomić wcześniej | Komenda | Adres |
|---|---|---|---|
| Mock z kontraktu (bez Javy i baz) | `docker compose --profile mock up -d mock-api` albo `npx @stoplight/prism-cli@5 mock api/openapi.yaml -p 4010` | `npm run dev:mock` | http://localhost:5173 |
| Prawdziwy backend | `docker compose --profile aplikacja up -d --build` | `npm run dev` | http://localhost:5173 |

Front zawsze woła `/api/v1/...`, a Vite przekazuje żądania do backendu (`:8080`) albo mocka (`:4010`). Inny adres backendu ustawisz w `frontend/.env.local`: `API_TARGET=http://host:port`.

Na mocku można zalogować się dowolnym loginem i hasłem. Na backendzie używasz kont `admin`, `operator.visa`, `operator.mastercard`, `operator.amex` z hasłami z `.env`.

Lint: `npm run lint`. Build: `npm run build` (wynik w `dist/`).

## Ekrany

| Ekran | Wymaganie | Kto | Co można zrobić |
|---|---|---|---|
| Logowanie | FR1 | wszyscy | logowanie, wylogowanie po 30 min albo po 401 |
| Klienci | FR4, FR7 | admin; operator tylko podgląd | dodanie, edycja, usunięcie, karty klienta, blokada we wszystkich sieciach |
| Sklepy | FR5 | admin; operator tylko podgląd | dodanie, edycja, usunięcie, nowy klucz API |
| Karty | FR6 | operator swojej sieci; admin podgląd | wydanie karty, limit, blokada |
| Transakcje | FR8 | wszyscy, operator tylko swoja sieć | filtry, sortowanie, szczegóły ze zwrotami |
| Obroty sklepu | FR9 | admin | raport za okres z podziałem na sieci |
| Statystyki sieci | FR10 | admin | liczba transakcji, suma, odsetek odrzuceń |
| Stan węzłów | FR11 | admin | dostępność, opóźnienie replik, transakcje 2PC, historia z 3 min |
| Symulator sklepu | FR2, FR3 | wszyscy, z kluczem API sklepu | płatność, zwrot, test obciążenia |

## Jak działa

- Każdy zapis z panelu wysyła `Idempotency-Key`. Po błędzie sieci albo 5xx ponowienie idzie z tym samym kluczem, po sukcesie powstaje nowy (`src/lib/useZapis.ts`).
- Błędy API (`{ kod, komunikat, szczegoly }`) są tłumaczone w `src/lib/bledy.ts`, błędy walidacji trafiają pod pola formularza.
- Gdy węzeł nie odpowiada, listy pokazują baner „dane częściowe”, a przy niedostępnej Visie „odczyt z repliki” i wyłączone przyciski zapisu.
- Kwoty są w groszach, daty w UTC; przeliczenie dzieje się tylko przy wyświetlaniu (`src/lib/format.ts`).

Style są w `src/styles.css`, fonty IBM Plex są dołączone lokalnie, ikony z Phosphor.
