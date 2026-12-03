# Uzupełnienie sprawozdania „Rozproszona baza danych bramki płatności internetowych z autoryzacją kart”

Dokument zawiera wszystko, czego brakuje w sprawozdaniu z 6 listopada 2026 względem wytycznych prowadzącego („Rozproszone bazy danych – projekt. Szczegółowe wytyczne”):

- **część A**: poprawki do sekcji 1–3, w których opis odbiega od implementacji (gotowe teksty do podmiany),
- **sekcje 4–7**: gotowy tekst do wklejenia,
- **część B**: lista zrzutów ekranu do zrobienia ręcznie.

Pomiary wykonano 3 grudnia 2026 na działającym systemie. Skrypty i surowe wyniki są w `docs/sprawozdanie/pomiary/`, wykresy w `docs/sprawozdanie/wykresy/`, zapytania SQL w `docs/sprawozdanie/zapytania-testowe.sql`, schemat do ERD w `docs/sprawozdanie/erd.dbml`.

---

## A. Poprawki do sekcji 1–3

### A1. Rysunek 1 i opis architektury (sekcja 1)

Na rysunku 1 bramka jest opisana jako „Spring Boot + Thymeleaf”. Implementacja nie używa Thymeleaf: bramka to REST API w Spring Boot, a panel to osobna aplikacja React. Na rysunku trzeba zmienić podpis bramki na **„Spring Boot – REST API, routing po BIN”** i dodać nad nią blok **„Panel administracyjny (React)”** połączony z bramką strzałką „REST / JSON”. Akapit pod rysunkiem zastąpić tekstem:

> Bramka jest aplikacją Spring Boot 4 (Java 21) udostępniającą REST API. Sklepy wywołują je z kluczem API, a operatorzy i administrator korzystają z panelu WWW napisanego w React, który komunikuje się z tym samym API. Bramka nie ma własnej bazy: każde żądanie kieruje do węzła sieci karty (rozpoznanej po numerze BIN), a operacje obejmujące kilka sieci wykonuje przez węzeł 1, który przechowuje kopię główną danych wspólnych i replikuje ją na pozostałe węzły. Bramka udostępnia też kanał ISO 8583 (standard komunikatów kartowych), z którego korzysta generator ruchu.

Na końcu sekcji „Które elementy mogą działać w różnych lokalizacjach?” dopisać:

> Każdy węzeł to instancja Oracle AI Database 26ai Free (23.26.3) w osobnym kontenerze Docker. Schemat tworzą migracje Flyway uruchamiane przez `docker compose`.

### A2. Wymagania funkcjonalne (sekcja 1.1)

Podmienić opisy w tabeli:

| ID | Nowy opis |
|---|---|
| FR2 | Sklep przesyła numer karty, kwotę, walutę i własny identyfikator żądania (`idZadania`), uwierzytelniając się kluczem API. Bramka sprawdza długość i sumę Luhna numeru oraz rozpoznaje sieć po 8-cyfrowym BIN; błędny numer jest odrzucany bez wywołania węzła. Węzeł sprawdza kartę i środki, zapisuje transakcję i zwraca decyzję z kodem odpowiedzi ISO 8583 (np. 00 – zatwierdzona, 51 – brak środków, 54 – karta przeterminowana, 62 – karta zablokowana, 91 – sieć niedostępna). Ponowienie żądania z tym samym `idZadania` zwraca zapisany wynik i nie obciąża karty drugi raz. |
| FR3 | Zwrot całości lub części kwoty wskazuje transakcję pierwotną numerem RRN; bramka kieruje go do węzła po cyfrze węzła zapisanej w RRN. Suma zwrotów nie może przekroczyć kwoty autoryzacji (kod 13). |
| FR4 | Dodawanie, edycja, wyszukiwanie i usuwanie klientów. Usunięcie jest logiczne (status USUNIETY) i możliwe tylko wtedy, gdy klient nie ma aktywnych kart w żadnej sieci. |
| FR5 | Dodawanie, edycja, wyszukiwanie i logiczne usuwanie sklepów oraz generowanie klucza API sklepu (w bazie zapisywany jest tylko jego skrót SHA-256). |
| FR6 | Wydanie karty klientowi (numer generuje bramka: BIN wydawcy, numer rachunku, cyfra kontrolna Luhna; pełny numer jest pokazywany jeden raz), zmiana limitu, blokada i odblokowanie pojedynczej karty. |
| FR7 | Jednoczesna blokada wszystkich kart klienta. Operacja wykonuje się na wszystkich węzłach albo na żadnym (2PC). Przy niedostępnym węźle zwraca błąd z nazwą niedostępnej sieci. |

### A3. Wymagania niefunkcjonalne (sekcja 1.2)

W NFR6 dopisać na końcu: „Panel: token JWT ważny 30 minut, hasła bcrypt, najwyżej 5 nieudanych logowań na 5 minut; sklepy: klucz API, w bazie tylko jego skrót SHA-256.”

### A4. Scenariusz 1 (sekcja 1.3)

Krok 2 zamienić na:

> 2. Sklep wysyła do bramki żądanie autoryzacji z kluczem API sklepu: numer karty, kwotę, walutę i identyfikator żądania (`idZadania`), który chroni przed podwójnym obciążeniem przy ponowieniu.

Krok 6 zamienić na:

> 6. Bramka zwraca sklepowi decyzję, kod odpowiedzi i numer RRN transakcji.

### A5. Projekt bazy (sekcja 2)

1. Zdanie „Baza składa się z siedmiu tabel” zamienić na:

> Baza składa się z ośmiu tabel. Dwie z nich (karta, transakcja) przechowują dane konkretnej sieci, pięć to dane wspólne dla całego systemu, a tabela `zadanie_panelu` jest lokalną tabelą techniczną każdego węzła.

2. **Rysunek 3 (ERD) wymienić.** Obecny obrazek jest nieczytelny i nie ma nowych kolumn. Aktualny schemat jest w `docs/sprawozdanie/erd.dbml`: wkleić go na https://dbdiagram.io/d i wyeksportować PNG (Export → PNG).

3. W tabeli „Przeznaczenie tabel” zmienić wiersze i dodać jeden nowy:

| Tabela | Przeznaczenie | Najważniejsze pola | Klucze |
|---|---|---|---|
| siec_kartowa | słownik sieci kartowych i przypisanych im węzłów | kod (VISA / MC / AMEX), nazwa, nr_wezla | PK: id_sieci |
| zakres_bin | zakresy 8-cyfrowych numerów BIN sieci; na ich podstawie bramka kieruje żądanie do węzła | bin_od, bin_do, dlugosc_pan | PK: id_zakresu, FK: id_sieci |
| klient | posiadacze kart | imie, nazwisko, email, telefon, kraj, data_rejestracji, status (AKTYWNY / ZABLOKOWANY / USUNIETY) | PK: id_klienta |
| sklep | sklepy internetowe korzystające z bramki | nazwa, nip, kategoria_mcc, url, email_kontaktowy, status, hash_klucza_api | PK: id_sklepu |
| uzytkownik | konta operatorów i administratorów panelu | login, hash_hasla (bcrypt), rola (ADMIN / OPERATOR), status | PK: id_uzytkownika, FK: id_sieci (tylko dla operatora) |
| karta | karty płatnicze klientów | numer_maskowany (6+4), token (HMAC numeru), data_waznosci, limit_kredytowy, dostepne_srodki, waluta, status (AKTYWNA / ZABLOKOWANA), data_wydania | PK: id_karty, FK: id_klienta, id_sieci |
| transakcja | autoryzacje i zwroty | id_zadania, rrn, typ (AUTORYZACJA / ZWROT), kwota, waluta, data_transakcji, status (AUTORYZOWANA / ODRZUCONA / ZWROCONA), kod_odpowiedzi | PK: id_transakcji, FK: id_karty, id_sklepu, id_transakcji_pierwotnej; UNIQUE (id_sklepu, id_zadania) |
| zadanie_panelu | klucze idempotencji zapisów z panelu (nagłówek `Idempotency-Key`); lokalna na każdym węźle, niereplikowana, wiersze starsze niż 7 dni są usuwane | klucz, odcisk, status_http, odpowiedz | PK: (id_uzytkownika, klucz) |

4. Akapit o RRN zamienić (obecny opis jest odwrotny do implementacji):

> **RRN (Retrieval Reference Number)** to 12-cyfrowy numer referencyjny transakcji zwracany sklepowi. Sklep posługuje się nim przy reklamacjach i zwrotach, a zwrot otrzymuje własny RRN. Numer nadaje procedura węzła sieci w formacie `YDDD` (ostatnia cyfra roku i dzień roku) + cyfra węzła + 7 cyfr z lokalnej sekwencji `rrn_seq`. Cyfra węzła gwarantuje unikalność w całym systemie bez komunikacji między węzłami, a bramka po niej kieruje zwrot do właściwego węzła. Bramka nie ma własnej bazy, więc licznik w jej pamięci powtarzałby numery po restarcie, a wspólna sekwencja na węźle 1 uzależniłaby autoryzacje od jego dostępności (NFR3).

5. Na końcu sekcji 2 dodać: „Kwoty w bazie mają typ `NUMBER(12,2)` (złote), w API są liczbami całkowitymi w groszach.”

### A6. Rozproszenie danych (sekcja 3)

1. W tabeli węzłów do kolumny „Dane wyłączne” dopisać w każdym wierszu: „oraz lokalna tabela `zadanie_panelu`”.

2. Akapit „Replikacja” zamienić na:

> Tabele klient, sklep, siec_kartowa, zakres_bin i uzytkownik są **replikowane w całości** na wszystkie węzły w modelu master–replika. Kopia główna znajduje się na węźle 1 i ma logi widoków zmaterializowanych (`MATERIALIZED VIEW LOG WITH PRIMARY KEY`). Na węzłach 2 i 3 dane są widokami zmaterializowanymi `REFRESH FAST ON DEMAND` w grupie odświeżania `GRP_DANE_WSPOLNE`, którą co 30 sekund odświeża zadanie `DBMS_SCHEDULER` przez łącze bazodanowe. Zadanie harmonogramu ponawia odświeżanie bez końca i zapisuje nieudane próby, więc po awarii sieci replika sama dochodzi do stanu kopii głównej. Replikacja jest asynchroniczna: zmiana pojawia się na kopiach z opóźnieniem nie większym niż interwał odświeżania.

3. Punkt „Unikalne identyfikatory” zamienić na:

> **Unikalne identyfikatory.** Klucze w tabelach fragmentowanych są generowane przez kolumny IDENTITY z przesunięciem: `START WITH <numer węzła> INCREMENT BY 10` (Visa 1, 11, 21…, MasterCard 2, 12, 22…, American Express 3, 13, 23…). Dzięki temu po połączeniu fragmentów identyfikatory się nie powtarzają, a bramka rozpoznaje węzeł karty i transakcji po `id mod 10`. Krok 10 zamiast 3 pozwala dodać do 10 sieci bez zmiany istniejących tabel (NFR7). Dodatkowo `CHECK (id_sieci = <numer węzła>)` na tabeli karta pilnuje warunku fragmentu.

4. Punkt „Integralność referencyjna na kopiach” zamienić na:

> **Integralność referencyjna na kopiach.** Na węźle 1 klucze obce karty do klienta i transakcji do sklepu są zwykłymi ograniczeniami `FOREIGN KEY`. Na węzłach 2 i 3 tabele klient i sklep są widokami zmaterializowanymi, które nie powinny być celem `FOREIGN KEY`, więc istnienie klienta i sklepu sprawdzają pakiety PL/SQL przy zapisie. Gdy rekord nie dotarł jeszcze do repliki, bramka zwraca błąd `REPLIKACJA_W_TOKU` z informacją, po ilu sekundach ponowić.

5. Punkt „Operacje na wielu węzłach” uzupełnić zdaniem:

> Łącza bazodanowe logują się jako osobny użytkownik `wezel_link` z minimalnymi uprawnieniami (odczyt tabel wspólnych na węźle 1; odczyt kart i transakcji oraz zmiana statusu karty na węzłach sieci).

6. Punkt „Przezroczystość lokalizacji” uzupełnić zdaniem:

> Widoki globalne `v_transakcja_globalna` i `v_karta_globalna` są na węźle 1. Raporty w aplikacji odpytują węzły równolegle, żeby przy awarii jednego z nich zwrócić wynik częściowy z listą brakujących sieci; widok globalny wymaga dostępności wszystkich węzłów.

7. Na końcu sekcji 3 dodać punkt:

> **Idempotencja w obrębie sieci.** Unikalność `(id_sklepu, id_zadania)` jest sprawdzana na węźle sieci karty, bo tabela transakcji jest fragmentowana. Ten sam identyfikator żądania użyty dla kart dwóch różnych sieci nie zostanie wykryty: wymagałoby to odpytania wszystkich węzłów przy każdej autoryzacji, co wydłużyłoby czas odpowiedzi (NFR1) i uzależniło autoryzację od dostępności innych sieci (NFR3).

---

## 4. Implementacja

### 4.1. Środowisko i technologie

| Element | Technologia |
|---|---|
| Węzły bazy | 3 × Oracle AI Database 26ai Free 23.26.3 (obraz `gvenzl/oracle-free`), każdy w osobnym kontenerze Docker |
| Schemat i dane | migracje Flyway 13: tabele, pakiety PL/SQL, logi MV, widoki zmaterializowane, łącza bazodanowe, widoki globalne |
| Bramka | Spring Boot 4.1, Java 21, Spring JDBC i procedury PL/SQL (bez JPA), sterownik `ojdbc17`, REST API opisane w `api/openapi.yaml`, kanał ISO 8583 (jPOS) |
| Panel | React 18 + TypeScript + Vite; ekrany: klienci, karty, sklepy, transakcje, raporty, stan węzłów, symulator sklepu |
| Monitoring (opcjonalnie) | Prometheus + Grafana, generator ruchu |

Cały system uruchamia się poleceniem `docker compose --profile aplikacja up -d`; instrukcja jest w `README.md` repozytorium.

### 4.2. Przykładowe dane

Przy pierwszym uruchomieniu migracje (`database/seed/visa/R__dane_demo.sql`) i bramka (klasa `DaneDemo`) wprowadzają dane demonstracyjne – 54 rekordy:

| Tabela | Rekordów | Gdzie |
|---|---|---|
| siec_kartowa | 3 | węzeł 1, repliki na 2 i 3 |
| zakres_bin | 5 | węzeł 1, repliki na 2 i 3 |
| uzytkownik | 4 (admin i trzech operatorów sieci) | węzeł 1, repliki na 2 i 3 |
| klient | 8 | węzeł 1, repliki na 2 i 3 |
| sklep | 6 | węzeł 1, repliki na 2 i 3 |
| karta | 7 (Visa 2, MasterCard 3, AmEx 2) | węzeł swojej sieci |
| transakcja | 21 (każda karta w trzech sklepach) | węzeł sieci karty |

Klientka Anna Kowalska ma karty we wszystkich trzech sieciach, więc jej karty leżą na trzech różnych węzłach. To ją wykorzystują przykłady operacji rozproszonych.

Do testów z sekcji 6 dane zostały automatycznie powiększone: w chwili pomiarów węzły zawierały łącznie ok. 213 tys. transakcji (Visa ok. 61 tys., MasterCard ok. 91 tys., AmEx ok. 61 tys.).

### 4.3. Operacje CRUD

Wszystkie operacje są dostępne w panelu i przez REST API. Każdy zapis z panelu ma nagłówek `Idempotency-Key`, więc ponowienie po błędzie sieci nie wykona operacji drugi raz.

| Operacja | Przykład w panelu | Węzeł |
|---|---|---|
| CREATE | dodanie klienta (Klienci → Dodaj), wydanie karty (szczegóły klienta → Wydaj kartę), dodanie sklepu | klient i sklep: węzeł 1; karta: węzeł sieci |
| READ | lista klientów z wyszukiwaniem, lista transakcji z filtrami (sieć, karta, sklep, RRN, status, typ, daty, kwoty) | dane wspólne: lokalna kopia; transakcje: węzły sieci |
| UPDATE | edycja klienta, zmiana limitu karty, blokada i odblokowanie karty | klient: węzeł 1; karta: węzeł sieci |
| DELETE | usunięcie klienta bez aktywnych kart, usunięcie sklepu (logiczne, status USUNIETY) | węzeł 1, zmiana trafia na repliki |

*[Zrzuty 4.1–4.4 z listy w części B]*

### 4.4. Operacje wykorzystujące dane z więcej niż jednego węzła

1. **Karty klienta ze wszystkich sieci** (szczegóły klienta). Administrator otwiera klienta, a bramka pobiera jego karty równolegle z trzech węzłów i łączy je w jedną listę. Dla Anny Kowalskiej lista zawiera karty Visa, MasterCard i AmEx z trzech różnych baz.
2. **Raport obrotów sklepu (FR9)**. Bramka wysyła zapytanie o transakcje sklepu w wybranym okresie do trzech węzłów, każdy zwraca liczbę i sumę, a bramka łączy wyniki i liczy wartości łączne. Gdy węzeł nie odpowiada, raport jest częściowy i wskazuje brakującą sieć.
3. **Blokada klienta we wszystkich sieciach (FR7)**. Procedura na węźle 1 zmienia status klienta i, przez łącza bazodanowe, status jego kart na węzłach 2 i 3 w jednej transakcji rozproszonej. Oracle zatwierdza ją protokołem dwufazowym (2PC), więc zmiana jest na wszystkich węzłach albo na żadnym.

*[Zrzuty 4.5–4.7 z listy w części B]*

---

## 5. Zapytania testowe

Zapytania uruchomiono bezpośrednio na węzłach jako użytkownik `bramka` (sqlplus w kontenerze; to samo można wykonać w DBeaverze lub SQL Developerze). Pełny skrypt: `docs/sprawozdanie/zapytania-testowe.sql`. Czasy podaje sqlplus (`SET TIMING ON`). Dodatkowe zapytania pokazujące samą rozproszoną budowę bazy (rekonstrukcja i rozłączność fragmentów, 2PC przez łącze, aktualność replik) są w `database/queries/zapytania_rozproszone.md`.

### Z1. Wyszukanie konkretnego rekordu (węzeł 1 – Visa)

```sql
SELECT id_klienta, imie, nazwisko, email, kraj, status
  FROM klient
 WHERE email = 'anna.kowalska@example.com';
```

**Cel:** odczyt klienta po unikalnym adresie e-mail (indeks unikalny `klient_email_uk`).

**Wynik** (1 wiersz, 0,01 s):

```
ID_KLIENTA IMIE  NAZWISKO  EMAIL                      KR STATUS
---------- ----- --------- -------------------------- -- -------
         5 Anna  Kowalska  anna.kowalska@example.com  PL AKTYWNY
```

### Z2. Pobranie danych według kryterium (węzeł 2 – MasterCard)

```sql
SELECT rrn, typ, kwota, waluta, status, kod_odpowiedzi,
       TO_CHAR(data_transakcji, 'YYYY-MM-DD HH24:MI') AS data
  FROM transakcja
 WHERE kwota > 200
 ORDER BY kwota DESC
 FETCH FIRST 10 ROWS ONLY;
```

**Cel:** transakcje sieci MasterCard powyżej 200 zł. Zapytanie działa na lokalnym fragmencie, więc widzi wyłącznie transakcje kart MasterCard.

**Wynik** (5 wierszy, 0,05 s):

```
RRN          TYP          KWOTA  WAL STATUS       KOD DATA
------------ ----------- ------- --- ------------ --- ----------------
631720000006 AUTORYZACJA  449.71 PLN AUTORYZOWANA 00  2026-11-13 16:41
631720000005 AUTORYZACJA  376.40 PLN AUTORYZOWANA 00  2026-11-13 16:41
631720000004 AUTORYZACJA  303.09 PLN AUTORYZOWANA 00  2026-11-13 16:41
631720000003 AUTORYZACJA  229.78 PLN AUTORYZOWANA 00  2026-11-13 16:41
631720000009 AUTORYZACJA  219.64 PLN AUTORYZOWANA 00  2026-11-13 16:41
```

Piąta cyfra RRN to numer węzła (2 = MasterCard).

### Z3. Dodanie nowego rekordu (węzeł 1 – Visa) i jego widoczność na replice

```sql
-- węzeł 1 (Visa, kopia główna)
INSERT INTO klient (imie, nazwisko, email, telefon)
VALUES ('Jan', 'Testowy', 'jan.testowy@example.com', '+48500100200');
COMMIT;

-- węzeł 2 (MasterCard, replika)
SELECT id_klienta, imie, nazwisko, email, status
  FROM klient
 WHERE email = 'jan.testowy@example.com';
```

**Cel:** nowy klient zapisany w kopii głównej; sprawdzenie, kiedy trafi na replikę.

**Wynik:** `1 row created` (0,01 s). Zapytanie na węźle MasterCard zaraz po `COMMIT`: `no rows selected`. To samo zapytanie po 32 s:

```
ID_KLIENTA IMIE  NAZWISKO  EMAIL                    STATUS
---------- ----- --------- ------------------------ -------
        21 Jan   Testowy   jan.testowy@example.com  AKTYWNY
```

Replikacja jest asynchroniczna; zmiana dotarła przy najbliższym odświeżeniu (co 30 s).

### Z4. Aktualizacja danych (węzeł 1 – Visa)

```sql
UPDATE klient
   SET telefon = '+48600700800'
 WHERE email = 'jan.testowy@example.com';
COMMIT;
```

**Cel:** zmiana danych klienta. Zmiana trafia do logu MV (`MLOG$_KLIENT`) i przy najbliższym odświeżeniu na repliki.

**Wynik:** `1 row updated` (0,02 s).

### Z5. Usunięcie danych (węzeł 1 – Visa)

```sql
DELETE FROM klient
 WHERE email = 'jan.testowy@example.com';
COMMIT;
```

**Cel:** usunięcie klienta bez kart. Aplikacja usuwa klientów logicznie (status USUNIETY), bo transakcje klienta muszą zostać w historii; klienta bez historii można usunąć fizycznie.

**Wynik:** `1 row deleted` (0,01 s).

### Z6. Pobranie danych z kilku węzłów (węzeł 1 – Visa)

```sql
SELECT k.siec, k.id_karty, k.numer_maskowany, k.dostepne_srodki, k.status
  FROM v_karta_globalna k
  JOIN klient c ON c.id_klienta = k.id_klienta
 WHERE c.email = 'anna.kowalska@example.com'
 ORDER BY k.siec;
```

**Cel:** wszystkie karty klientki ze wszystkich sieci. Widok `v_karta_globalna` łączy (`UNION ALL`) tabelę lokalną z tabelami węzłów 2 i 3 przez łącza bazodanowe.

**Wynik** (3 wiersze z trzech węzłów, 0,36 s):

```
SIEC  ID_KARTY NUMER_MASKOWANY   DOSTEPNE_SRODKI STATUS
---- --------- ----------------- --------------- -------
AMEX         3 378282*****0005           3497.16 AKTYWNA
MC           2 555555******4444          3996.58 AKTYWNA
VISA         1 411111******1111          3936.02 AKTYWNA
```

Identyfikatory 1, 2, 3 pokazują przesunięcie IDENTITY: końcówka identyfikatora to numer węzła.

### Z7. Zapytanie agregujące (węzeł 1 – Visa, dane z trzech węzłów)

```sql
SELECT siec,
       COUNT(*)             AS liczba,
       SUM(kwota)           AS suma,
       ROUND(AVG(kwota), 2) AS srednia,
       ROUND(100 * SUM(CASE WHEN status = 'ODRZUCONA' THEN 1 ELSE 0 END) / COUNT(*), 2) AS odrzucone_proc
  FROM v_transakcja_globalna
 GROUP BY siec
 ORDER BY siec;
```

**Cel:** liczba transakcji, suma i średnia kwota oraz odsetek odrzuconych w każdej sieci.

**Wynik** (0,35 s; ok. 213 tys. transakcji):

```
SIEC  LICZBA     SUMA  SREDNIA ODRZUCONE_PROC
---- ------- -------- -------- --------------
AMEX   61016  2445.43     0.04              0
MC     91406  3409.53     0.04              0
VISA   60942  2627.77     0.04              0
```

Średnia 0,04 zł wynika z tego, że większość transakcji to autoryzacje testowe po 0,01 zł z sekcji 6.

### Z8. Zestawienie danych z całego systemu (węzeł 1 – Visa)

```sql
SELECT NVL(s.nazwa, '== RAZEM ==')                                 AS sklep,
       CASE WHEN GROUPING(t.siec) = 1 THEN 'razem' ELSE t.siec END AS siec,
       COUNT(*)                                                    AS liczba,
       SUM(t.kwota)                                                AS obroty
  FROM v_transakcja_globalna t
  JOIN sklep s ON s.id_sklepu = t.id_sklepu
 WHERE t.typ = 'AUTORYZACJA' AND t.status <> 'ODRZUCONA'
 GROUP BY ROLLUP (s.nazwa, t.siec)
 ORDER BY s.nazwa NULLS LAST, t.siec NULLS LAST;
```

**Cel:** obroty każdego sklepu w rozbiciu na sieci, z sumą dla sklepu i sumą dla całego systemu (`ROLLUP`). Łączy dane wspólne (sklep) z fragmentami transakcji z trzech węzłów.

**Wynik** (25 wierszy, 0,50 s; fragment):

```
SKLEP                SIEC    LICZBA   OBROTY
-------------------- ----- -------- --------
Delikatesy Familia   AMEX         2   649.07
Delikatesy Familia   MC           3   899.13
Delikatesy Familia   VISA         2   699.77
Delikatesy Familia   razem        7  2247.97
Elektro Śląsk        AMEX         2   355.83
Elektro Śląsk        MC           3   459.27
Elektro Śląsk        VISA         2   406.53
Elektro Śląsk        razem        7  1221.63
...
== RAZEM ==          razem   213364  8482.73
```

*[Zrzuty 5.1–5.8 z listy w części B]*

---

## 6. Testy systemu rozproszonego

**Środowisko pomiarów:** Windows 11, AMD Ryzen 5 3600 (6 rdzeni), 32 GB RAM, Docker Desktop 29.9.3; trzy węzły Oracle i bramka w kontenerach na jednym komputerze. Pomiary z 3 grudnia 2026 wykonano skryptami z `docs/sprawozdanie/pomiary/` (żądania HTTP do bramki, czas od wysłania żądania do otrzymania odpowiedzi). Dodatkowo podano wyniki testów automatycznych z `docs/wyniki-testow.md` (13 listopada 2026, 26 testów integracyjnych, wszystkie zaliczone).

### 6.1. Test czasu odpowiedzi

**Metoda:** utworzono nowy sklep i automatycznie dodawano mu transakcje (po 0,01 zł, karty wszystkich trzech sieci) aż do 100, 1 000 i 10 000. Na każdym poziomie zmierzono: 30 kolejnych autoryzacji, 20 wywołań raportu obrotów sklepu (zapytanie do trzech węzłów) i 20 wywołań listy transakcji sklepu (pierwsza strona, 50 pozycji, trzy węzły). W bazach było wtedy dodatkowo ok. 92 tys. transakcji z wcześniejszych testów.

| Transakcji sklepu | Autoryzacja p50 / p95 | Raport obrotów p50 / p95 | Lista transakcji p50 / p95 |
|---|---|---|---|
| 100 | 22 / 51 ms | 16 / 22 ms | 21 / 32 ms |
| 1 000 | 14 / 22 ms | 11 / 15 ms | 14 / 18 ms |
| 10 000 | 8 / 10 ms | 11 / 14 ms | 15 / 19 ms |

![Czas odpowiedzi przy rosnącej liczbie danych](wykresy/6-1-czas-odpowiedzi.png)

Test automatyczny `WydajnoscIT`: przy 14 816 transakcjach w węźle MasterCard autoryzacja trwała w medianie 48 ms (p95 52 ms), statystyki sieci 14 ms, raport obrotów 11 ms.

**Wniosek:** czas odpowiedzi nie rośnie wraz z liczbą danych. Autoryzacja czyta kartę po kluczu i dopisuje jeden wiersz, a raport i lista korzystają z indeksów `(id_sklepu, data_transakcji)`. Wyższe czasy przy 100 transakcjach to rozgrzewanie aplikacji (pierwsze wywołania JVM i puli połączeń), nie skutek ilości danych. NFR1 (autoryzacja < 500 ms przy 10 000 transakcji, raport < 3 s) jest spełnione z dużym zapasem.

### 6.2. Test obciążenia

**Metoda:** N autoryzacji po 0,01 zł wysłanych jednocześnie, karty trzech sieci na zmianę, każde żądanie z własnym `idZadania`.

| Zapytań | Równolegle | Czas całkowity | Średni czas | p95 | Maks. | Zatwierdzone | Błędy |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 9 ms | 9 ms | 9 ms | 9 ms | 1 | 0 |
| 10 | 10 | 29 ms | 24 ms | 28 ms | 28 ms | 10 | 0 |
| 100 | 100 | 262 ms | 188 ms | 242 ms | 246 ms | 100 | 0 |
| 100 | 20 | 220 ms | 43 ms | 71 ms | 80 ms | 100 | 0 |

Test automatyczny `ObciazenieIT`: 100 równoległych autoryzacji – średnio 160 ms, p95 259 ms; 60 równoległych żądań na kartę z limitem na 50 obciążeń – dokładnie 50 zatwierdzonych i 10 odmów z kodem 51, saldo karty nigdy nie spadło poniżej zera.

Test obciążenia jest też dostępny w panelu (Symulator sklepu → Test obciążenia) dla 1, 10, 100, 1 000, 10 000 i 100 000 zapytań. Przeglądarka wysyła do jednego serwera najwyżej ok. 6 żądań naraz, więc czasy z panelu zawierają kolejkowanie w przeglądarce i są wyższe niż w tabeli.

**Wniosek:** NFR2 (100 równoległych autoryzacji bez błędów, średnio < 1 s) jest spełnione: średnio 188 ms, zero błędów. Przy 100 żądaniach naraz czas rośnie, bo bramka ma pulę 20 połączeń na węzeł i część żądań czeka na wolne połączenie. Ograniczenie równoległości do 20 skraca średni czas do 43 ms i daje krótszy czas całkowity. Blokada wiersza karty (`SELECT … FOR UPDATE`) gwarantuje poprawne saldo przy równoczesnych obciążeniach tej samej karty.

### 6.3. Test spójności danych

| Test | Wynik |
|---|---|
| Nowy klient na węźle 1, odczyt na replice MC (zapytanie Z3) | zaraz po `COMMIT` brak klienta na replice, po 32 s klient widoczny |
| Zmiana klienta na węźle 1 (`ReplikacjaIT`) | zmiana widoczna na MasterCard po 28,5 s, na AmEx po 29,6 s |
| Odłączenie węzła MC od sieci na ok. 40 s w trakcie zmian (`OdlaczenieSieciIT`) | w tym czasie 3 nowych klientów i 2 zmiany na węźle 1; replika zgodna 22 s po podłączeniu, bez braków i duplikatów |
| Karty i transakcje | jedna kopia na węźle sieci, więc odczyt zawsze zwraca aktualny stan |

**Wniosek:** synchronizacja danych wspólnych nie jest natychmiastowa: opóźnienie wynosi do 30 s (interwał odświeżania), co mieści się w NFR5 (≤ 60 s). Zmiany z czasu awarii łącza czekają w logu MV i trafiają na replikę przy pierwszym udanym odświeżeniu. Dane kart i transakcji nie są replikowane, więc są spójne natychmiast.

### 6.4. Test awarii

**Węzeł 2 (MasterCard) wyłączony** (`docker stop mastercard-db`, 3 grudnia 2026):

| Operacja | Przed awarią | MasterCard wyłączony | Po ponownym uruchomieniu |
|---|---|---|---|
| Autoryzacja kartą Visa | zatwierdzona, 9 ms | zatwierdzona, 14 ms | zatwierdzona, 15 ms |
| Autoryzacja kartą AmEx | zatwierdzona, 9 ms | zatwierdzona, 9 ms | zatwierdzona, 13 ms |
| Autoryzacja kartą MasterCard | zatwierdzona, 7 ms | HTTP 503, kod 91 „Sieć niedostępna”, po 4,2 s | zatwierdzona, 12 ms |
| Lista klientów | 40 ms | działa, 11 ms | działa |
| Lista transakcji | pełna | częściowa: `brakujaceSieci: ["MC"]`, 2,0 s | pełna |
| Raport obrotów sklepu | pełny | częściowy: `brakujaceSieci: ["MC"]`, 2,0 s | pełny |
| Karty sieci MasterCard | 3 karty | brak danych | 3 karty |
| Dodanie klienta (zapis na węźle 1) | działa | działa | działa |
| Stan węzłów (FR11) | wszystkie dostępne | MasterCard niedostępny | MasterCard dostępny po kolejnym odczycie (co 5 s) |

Po `docker start mastercard-db` pierwsza zatwierdzona autoryzacja kartą MasterCard przeszła po 8 s. Klient dodany na węźle 1 w czasie awarii był na replice MC najpóźniej 16 s po starcie węzła.

**Węzeł 1 (Visa, kopia główna) wyłączony** (`AwariaWezlaGlownegoIT` i scenariusz obrony): autoryzacje kartami MasterCard i AmEx zatwierdzane bez przerwy (86–97% zatwierdzonych pod ruchem ok. 20 transakcji/s, reszta to celowe odmowy), logowanie do panelu działa dzięki replikom kont, lista klientów z repliki; zapis klienta i blokada globalna zwracają 503 z kodem 91, raport obrotów jest częściowy z `brakujaceSieci: ["VISA"]`.

**Awaria w trakcie 2PC** (`BlokadaGlobalnaIT`): przerwanie zatwierdzania blokady globalnej (`COMMIT COMMENT 'ORA-2PC-CRASH-TEST-4'`) dało błąd ORA-02054, a proces RECO rozstrzygnął transakcję po 134 ms; stan był spójny na trzech węzłach. Blokada przy zatrzymanym węźle AmEx: 503 z nazwą sieci AMEX, karty pozostałych sieci bez zmian.

**Odpowiedzi na pytania z wytycznych:**

- **Czy aplikacja nadal działa?** Tak. Bramka i panel działają, autoryzacje kartami pozostałych sieci przechodzą bez spowolnienia.
- **Które dane są dostępne?** Karty i transakcje działających sieci oraz dane wspólne (klienci, sklepy, konta) z lokalnych replik. Przy awarii węzła sieci można dalej dodawać i zmieniać klientów i sklepy.
- **Których danych nie można pobrać?** Kart i transakcji sieci wyłączonego węzła: raporty i listy są oznaczone jako częściowe z nazwą brakującej sieci, a autoryzacja kartą tej sieci kończy się kodem 91. Przy awarii węzła 1 nie da się zmieniać danych wspólnych ani wykonać blokady globalnej, bo kopia główna jest niedostępna.
- **Co dzieje się po ponownym uruchomieniu węzła?** System wraca do pełnego działania bez ręcznej interwencji: autoryzacje po ok. 8 s, replika dochodzi do stanu kopii głównej przy najbliższym odświeżeniu, niedokończone transakcje 2PC rozstrzyga automatycznie proces RECO. Dane są spójne.

*[Zrzuty 6.1–6.3 z listy w części B]*

### 6.5. Test skalowalności

**Rosnąca liczba operacji:** N autoryzacji wysyłanych przez min(N, 20) równoległych połączeń.

| Zapytań | Czas całkowity | Przepustowość | Średni czas | p95 | p99 | Błędy |
|---|---|---|---|---|---|---|
| 1 | 9 ms | 112 /s | 9 ms | 9 ms | 9 ms | 0 |
| 10 | 29 ms | 340 /s | 24 ms | 28 ms | 28 ms | 0 |
| 100 | 0,22 s | 454 /s | 43 ms | 71 ms | 79 ms | 0 |
| 1 000 | 1,6 s | 621 /s | 32 ms | 52 ms | 123 ms | 0 |
| 10 000 | 12,3 s | 816 /s | 25 ms | 35 ms | 52 ms | 0 |
| 100 000 | 2 min 2 s | 817 /s | 24 ms | 36 ms | 63 ms | 0 |

![Przepustowość przy rosnącej liczbie zapytań](wykresy/6-5-przepustowosc.png)

![Czas p95 przy rosnącej liczbie zapytań](wykresy/6-5-czas-p95.png)

Wszystkie 111 111 autoryzacji zostało zatwierdzonych, bez błędów.

**Rosnąca liczba danych:** wyniki z 6.1. Czas autoryzacji i raportów był taki sam przy 100, 1 000 i 10 000 transakcjach sklepu oraz przy ok. 213 tys. transakcji w całym systemie.

**Nowa sieć (NFR7, `SkalowalnoscIT` i scenariusz obrony):** czwarty węzeł (Discover, BIN 6011) utworzony z istniejących migracji; dane wspólne pojawiły się na nim po 29 s, karta i autoryzacje na nowym węźle działały (30/30 zatwierdzonych), tabele węzłów 1–3 bez zmian. Węzeł z migracjami i danymi był gotowy w 84–88 s.

**Wniosek:** czas całkowity rośnie liniowo z liczbą operacji, a przepustowość rośnie do ok. 800 autoryzacji na sekundę i się stabilizuje: przy małym N dominuje narzut nawiązania połączeń, przy dużym ograniczeniem jest pula 20 połączeń i zapis transakcji w Oracle. p95 nie rośnie przy 10 000 i 100 000 zapytań, więc system nie zwalnia pod długotrwałym obciążeniem. Dodanie sieci nie wymaga zmian w istniejących tabelach, a ruch nowej sieci obsługuje nowy serwer.

### 6.6. Zestawienie wyników

| Test | Wariant | Wynik / czas | Wniosek |
|---|---|---|---|
| Czas odpowiedzi | 100 transakcji sklepu | autoryzacja p50 22 ms, raport 16 ms | NFR1 spełnione |
| Czas odpowiedzi | 1 000 transakcji sklepu | autoryzacja p50 14 ms, raport 11 ms | czas nie rośnie |
| Czas odpowiedzi | 10 000 transakcji sklepu | autoryzacja p50 8 ms, raport 11 ms | indeksy, brak wpływu ilości danych |
| Obciążenie | 1 / 10 / 100 zapytań | całkowity 9 / 29 / 262 ms, średnio 9 / 24 / 188 ms | NFR2 spełnione, 0 błędów |
| Obciążenie | 1 000 / 10 000 / 100 000 zapytań | 1,6 s / 12,3 s / 2 min 2 s; ok. 800 /s | przepustowość stabilna, 0 błędów |
| Spójność | zmiana klienta na węźle 1 | widoczna na replikach po 28,5–32 s | NFR5 spełnione (≤ 60 s) |
| Spójność | odłączenie MC na 40 s | replika zgodna 22 s po podłączeniu | brak utraty zmian |
| Awaria | węzeł 2 (MC) wyłączony | Visa i AmEx działają; MC: kod 91; raporty częściowe | NFR3 spełnione |
| Awaria | węzeł 1 (Visa) wyłączony | MC i AmEx działają; zapis danych wspólnych: 503 | NFR3 spełnione, ograniczenie modelu master–replika |
| Awaria | przerwanie 2PC | RECO rozstrzyga po 134 ms, stan spójny | NFR4 spełnione |
| Skalowalność | czwarta sieć | gotowa w ok. 85 s, tabele bez zmian | NFR7 spełnione |

---

## 7. Wnioski

**Czy zastosowane rozproszenie danych działa poprawnie?** Tak. Karty i transakcje są fragmentowane według sieci, a każda autoryzacja wykonuje się na jednym węźle bez komunikacji z pozostałymi. Dane wspólne są replikowane na każdy węzeł, więc autoryzacja i logowanie korzystają z lokalnej kopii. Operacje wymagające kilku węzłów (raporty, karty klienta, blokada globalna) działają przez równoległe zapytania bramki albo łącza bazodanowe i 2PC.

**Czy dane pozostają spójne?** Tak. Dane kart i transakcji mają jedną kopię, więc są spójne natychmiast, a blokada wiersza karty chroni saldo przy równoczesnych płatnościach. Dane wspólne są spójne ostatecznie: repliki doganiają kopię główną w ciągu ok. 30 s, także po przerwie w łączności. Operacje na kilku węzłach są atomowe dzięki 2PC, a przerwana transakcja rozproszona jest rozstrzygana automatycznie.

**Jak zmienia się czas odpowiedzi przy większej liczbie danych lub operacji?** Przy większej liczbie danych czas się nie zmienia (8–22 ms przy 100–10 000 transakcjach sklepu i ok. 213 tys. w systemie), bo zapytania korzystają z indeksów. Przy większej liczbie operacji czas całkowity rośnie liniowo, a przepustowość stabilizuje się na ok. 800 autoryzacji na sekundę przy p95 ok. 35 ms. Przy 100 żądaniach jednocześnie średni czas rośnie do ok. 190 ms przez kolejkę do puli połączeń, ale pozostaje daleko poniżej wymaganej 1 s.

**Co dzieje się podczas awarii jednego z węzłów?** Pozostałe sieci działają bez przerwy i bez spowolnienia. Niedostępne są tylko karty i transakcje wyłączonej sieci: autoryzacje dostają kod 91, raporty są częściowe z nazwą brakującej sieci. Awaria węzła 1 dodatkowo blokuje zmiany danych wspólnych i blokadę globalną. Po ponownym uruchomieniu węzeł wraca do pracy w kilka sekund, a repliki i transakcje 2PC wracają do spójnego stanu automatycznie.

**Zalety rozwiązania:**

- izolacja awarii: awaria jednej sieci nie wpływa na płatności kartami innych sieci,
- krótki i stały czas autoryzacji, niezależny od ilości danych w systemie,
- dane wspólne dostępne lokalnie na każdym węźle,
- atomowe operacje na wielu węzłach (2PC) i automatyczne rozstrzyganie po awarii,
- skalowanie przez dodanie węzła dla nowej sieci bez zmiany istniejących tabel,
- idempotencja płatności i zapisów z panelu: ponowienie żądania nie obciąża karty drugi raz.

**Ograniczenia rozwiązania:**

- **pojedynczy punkt zapisu danych wspólnych:** przy awarii węzła 1 nie można dodać ani zmienić klienta lub sklepu ani wykonać blokady globalnej,
- **opóźnienie replikacji do 30 s:** nowy klient lub sklep nie jest od razu widoczny na węzłach 2 i 3 (bramka zwraca wtedy `REPLIKACJA_W_TOKU`),
- **blokada globalna wymaga wszystkich węzłów:** awaria dowolnego węzła uniemożliwia jej wykonanie,
- **idempotencja tylko w obrębie sieci:** ten sam identyfikator żądania użyty dla kart dwóch różnych sieci nie zostanie wykryty, bo tabela transakcji jest fragmentowana, a globalna kontrola wymagałaby odpytania wszystkich węzłów przy każdej płatności,
- **dodanie sieci wymaga zmiany kodu:** tabele się nie zmieniają, ale pakiet `pkg_klienci` i widoki globalne trzeba rozszerzyć o łącze do nowego węzła,
- **środowisko testowe:** wszystkie węzły działały na jednym komputerze, więc pomiary nie uwzględniają opóźnień sieci między odległymi centrami danych.

---

## B. Zrzuty ekranu do zrobienia ręcznie

Panel: `cd frontend && npm run dev`, potem http://localhost:5173, logowanie jako `admin` (hasło `PANEL_ADMIN_PASSWORD` z `.env`). Zapytania SQL: DBeaver, użytkownik `bramka`, service `FREEPDB1`, porty 1521/1522/1523 (Visa na 1524, jeśli port jest zmieniony w `docker-compose.override.yml`).

| Nr | Sekcja | Co pokazać |
|---|---|---|
| 4.1 | 4.3 CREATE | Klienci → Dodaj klienta: wypełniony formularz i nowy klient na liście |
| 4.2 | 4.3 READ | Transakcje z filtrem (np. sieć MasterCard, status, zakres dat) |
| 4.3 | 4.3 UPDATE | Karty → zmiana limitu karty (okno i nowa wartość na liście) |
| 4.4 | 4.3 DELETE | Szczegóły klienta → Usuń → status USUNIETY |
| 4.5 | 4.4 | Szczegóły klientki Anna Kowalska: karty Visa, MasterCard i AmEx na jednej liście |
| 4.6 | 4.4 | Raporty → Obroty sklepu: tabela i wykres z podziałem na trzy sieci |
| 4.7 | 4.4 | Szczegóły klienta → Zablokuj we wszystkich sieciach → wynik z trzech węzłów (zrobić na kliencie testowym, nie na Annie Kowalskiej) |
| 5.1–5.8 | 5 | Wynik każdego zapytania Z1–Z8 w DBeaverze (Z3: dwa zrzuty – od razu i po 30 s) |
| 6.1 | 6.4 | Stan węzłów z wyłączonym MasterCardem (`docker stop mastercard-db`) |
| 6.2 | 6.4 | Raport obrotów lub Transakcje z banerem „dane częściowe – brak MC” |
| 6.3 | 6.4 | Symulator: płatność kartą MasterCard z odpowiedzią kod 91, płatność Visa zatwierdzona |
| 6.4 | 6.2 (opcjonalnie) | Symulator → Test obciążenia z wynikami dla 1, 10 i 100 zapytań |

Po zrobieniu zrzutów 6.1–6.3: `docker start mastercard-db`.

## C. Odtworzenie pomiarów

```bash
cd docs/sprawozdanie/pomiary
export ADMIN_PASSWORD=...   # PANEL_ADMIN_PASSWORD z .env
node pomiary.mjs 6.1 wyniki-6-1.json            # ok. 1 min
node pomiary.mjs obciazenie wyniki-obciazenie.json   # ok. 3 min, dodaje 111 111 transakcji
node awaria.mjs                                  # zatrzymuje i uruchamia mastercard-db
python wykresy.py ../wykresy .                   # wymaga matplotlib
```

Każdy pomiar tworzy nowy sklep i dodaje transakcje po 0,01 zł na kartach demonstracyjnych.
