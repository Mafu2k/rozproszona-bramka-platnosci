-- Zapytania testowe do sekcji 5 sprawozdania.
-- Połączenie: użytkownik bramka, service FREEPDB1. Węzeł podany przy każdym zapytaniu
-- (Visa: localhost:1521, MasterCard: 1522, AmEx: 1523; przy override portu Visy 1524).

-- Z1. Wyszukanie konkretnego rekordu (węzeł 1 – Visa)
-- Cel: odczyt klienta po unikalnym adresie e-mail.
SELECT id_klienta, imie, nazwisko, email, kraj, status
  FROM klient
 WHERE email = 'anna.kowalska@example.com';

-- Z2. Pobranie danych według kryterium (węzeł 2 – MasterCard)
-- Cel: transakcje demonstracyjne sieci MasterCard powyżej 200 zł, od największej.
SELECT rrn, typ, kwota, waluta, status, kod_odpowiedzi,
       TO_CHAR(data_transakcji, 'YYYY-MM-DD HH24:MI') AS data
  FROM transakcja
 WHERE kwota > 200
 ORDER BY kwota DESC
 FETCH FIRST 10 ROWS ONLY;

-- Z3. Dodanie nowego rekordu (węzeł 1 – Visa, kopia główna)
-- Cel: nowy klient zapisany w kopii głównej; na repliki trafi przy najbliższym odświeżeniu (co 30 s).
INSERT INTO klient (imie, nazwisko, email, telefon)
VALUES ('Jan', 'Testowy', 'jan.testowy@example.com', '+48500100200');
COMMIT;

-- Z3a. Ten sam klient na replice (węzeł 2 – MasterCard): od razu po COMMIT i po ok. 30 s
SELECT id_klienta, imie, nazwisko, email, status
  FROM klient
 WHERE email = 'jan.testowy@example.com';

-- Z4. Aktualizacja danych (węzeł 1 – Visa)
-- Cel: zmiana telefonu klienta; zmiana trafia do logu MV i dalej na repliki.
UPDATE klient
   SET telefon = '+48600700800'
 WHERE email = 'jan.testowy@example.com';
COMMIT;

-- Z5. Usunięcie danych (węzeł 1 – Visa)
-- Cel: usunięcie klienta bez kart. Aplikacja usuwa klientów logicznie (status USUNIETY),
-- bo ich transakcje muszą zostać w historii; klienta bez historii można usunąć fizycznie.
DELETE FROM klient
 WHERE email = 'jan.testowy@example.com';
COMMIT;

-- Z6. Pobranie danych z kilku węzłów (węzeł 1 – Visa, widok globalny przez database linki)
-- Cel: wszystkie karty klientki ze wszystkich sieci; karty leżą na trzech różnych węzłach.
SELECT k.siec, k.id_karty, k.numer_maskowany, k.dostepne_srodki, k.status
  FROM v_karta_globalna k
  JOIN klient c ON c.id_klienta = k.id_klienta
 WHERE c.email = 'anna.kowalska@example.com'
 ORDER BY k.siec;

-- Z7. Zapytanie agregujące (węzeł 1 – Visa, dane z trzech węzłów)
-- Cel: liczba transakcji, suma, średnia kwota i odsetek odrzuconych w każdej sieci.
SELECT siec,
       COUNT(*)                                                              AS liczba,
       SUM(kwota)                                                            AS suma,
       ROUND(AVG(kwota), 2)                                                  AS srednia,
       ROUND(100 * SUM(CASE WHEN status = 'ODRZUCONA' THEN 1 ELSE 0 END) / COUNT(*), 2) AS odrzucone_proc
  FROM v_transakcja_globalna
 GROUP BY siec
 ORDER BY siec;

-- Z8. Zestawienie z całego systemu (węzeł 1 – Visa)
-- Cel: obroty każdego sklepu w rozbiciu na sieci, z sumą dla sklepu i sumą ogólną (ROLLUP).
SELECT NVL(s.nazwa, '== RAZEM ==')                       AS sklep,
       CASE WHEN GROUPING(t.siec) = 1 THEN 'razem' ELSE t.siec END AS siec,
       COUNT(*)                                          AS liczba,
       SUM(t.kwota)                                      AS obroty
  FROM v_transakcja_globalna t
  JOIN sklep s ON s.id_sklepu = t.id_sklepu
 WHERE t.typ = 'AUTORYZACJA' AND t.status <> 'ODRZUCONA'
 GROUP BY ROLLUP (s.nazwa, t.siec)
 ORDER BY s.nazwa NULLS LAST, t.siec NULLS LAST;
