# Annualized Return – aktualność wycen i granice okresu

Status: specyfikacja zastosowana w implementacji po analizie metodologii. Przykład pochodzi z instancji testowej FukuFlow z 1.01.2027.

## Wniosek

Zachować obecną definicję Annualized Return i wymóg pełnego roku. Rozdzielić aktualność wyceny na dowolny dzień (Dashboard) od kompletności zamkniętego okresu kalendarzowego (Insights, Heatmap i miesięczne wskaźniki ryzyka). Dla Annualized Return stosować ruchomy termin ważności liczony od rzeczywistej daty Snapshotu, indywidualnie dla każdego aktywa i dla obu granic pomiaru. Przeniesiona wycena wciąż oznacza szacunek. Jeżeli okres nie ma wystarczających danych, pokazać przyczynę i ewentualnie wyraźnie datowany alternatywny wynik Trailing 12M.

## Co mówi metodologia finansowa

- CFA Institute w GIPS, punkt 2.A.12, wyklucza annualizację stopy zwrotu z okresu krótszego niż rok. Ekstrapolacja krótkiego okresu dawałaby symulację historycznego wyniku. [GIPS Standards Handbook for Firms, Provision 2.A.12](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/)
- Annualizacja jest średnią geometryczną. Dla skumulowanej stopy `R` (ułamek) i czasu `n` w latach wzór ma postać `(1 + R)^(1/n) − 1`. [GIPS Standards Handbook for Asset Owners, Provision 26.C.1](https://www.gipsstandards.org/standards/gips-standards-for-asset-owners/gips-standards-handbook-for-asset-owners/)
- Modified Dietz używa wartości początkowej i końcowej oraz ważonych czasem przepływów zewnętrznych. Duże przepływy w okresach silnej zmienności mogą pogorszyć dokładność estymacji. Częstsze wyceny i geometryczne łączenie stóp z podokresów mogą dać dokładniejsze oszacowanie TWR. [GIPS Standards Handbook for Firms, Modified Dietz Method](https://www.gipsstandards.org/standards/gips-standards-for-firms/gips-standards-handbook-for-firms/)
- GIPS wymaga dla typowych raportów TWR wyceny na koniec miesiąca lub w jego ostatnim dniu roboczym, a dla części niepublicznych inwestycji dopuszcza harmonogram kwartalny. Dla raportowanych zwrotów MWR obowiązują osobne wymagania wyceny na koniec mierzonego okresu. To reguły raportowania zgodnego z GIPS dla instytucji. [GIPS Standards Handbook for Asset Owners, Provisions 22.A.20 i 22.A.30](https://www.gipsstandards.org/standards/gips-standards-for-asset-owners/gips-standards-handbook-for-asset-owners/) oraz [Introduction to the GIPS Standards for Asset Owners](https://www.gipsstandards.org/wp-content/uploads/2025/07/introduction-to-the-gips-standards-for-asset-owners-requirements.pdf#page=24)
- Raport może jawnie kończyć się na ostatnim zamkniętym miesiącu lub kwartale. GIPS opisuje takie konwencje przy prezentacji rocznych wyników w materiałach informacyjnych. [GIPS Standards Handbook for Asset Owners, Provision 26.C.1](https://www.gipsstandards.org/standards/gips-standards-for-asset-owners/gips-standards-handbook-for-asset-owners/)
- Interactive Brokers PortfolioAnalyst stosuje pełnookresowy Modified Dietz przy pomiarze MWR i osobną metodę powiązanych podokresów dla TWR. Raportuje zwroty dla pełnych dostępnych okresów. [PortfolioAnalyst methodology](https://www.ibkrguides.com/portfolioanalyst/pa-white-papers-ca.pdf#page=12) oraz [Report Pages in a Detailed Custom Report](https://www.ibkrguides.com/portfolioanalyst/performanceandstatements/pa_reportpages.htm)

FukuFlow udostępnia prywatny pomiar portfela, w którym Snapshots są wpisywane z różną częstotliwością. Czerpanie z GIPS uzasadnia wymóg pełnego roku, spójność dat oraz jawne oznaczenie przybliżenia. Ruchome okno ważności opisane dalej jest decyzją projektową FukuFlow; standardy finansowe nie gwarantują aktualności ceny przez określony czas po jej obserwacji.

## Obecna implementacja i odtworzenie problemu

Na instancji testowej zakres 1Y miał daty 1.01.2026–1.01.2027. Ostatnie zarejestrowane wyceny ośmiu aktywów pochodziły z 18–30.12.2026. Period Return wynosił +20,78%, a Annualized Return pokazywał kreskę z komunikatem `Update overdue valuations`. Wszystkie trzy filtry właściciela również wykazywały problem. Zakres Custom 31.12.2025–31.12.2026 dał Period Return +21,10% i Annualized Return +21,03%; ponowny wybór 1Y przywrócił kreskę. To obserwacje z testowej instancji, bez zapisywania wycen.

Źródła w repozytorium i ich znaczenie:

- [`valuationFreshness.ts`](../src/utils/valuationFreshness.ts) porównuje miesiące `YYYY-MM`. Dla częstotliwości miesięcznej granica to początek miesiąca pomiaru. Wycena z 31 grudnia jest więc aktualna tego dnia, a 1 stycznia uznawana za zaległą. Dla częstotliwości 3, 6 i 12 miesięcy występuje analogiczne nagłe odcięcie.
- [`annualizedReturnDetails`](../src/utils/performance.ts#L490) sprawdza poprawność danych i pełny rok, potem aktualność wycen otwarcia i zamknięcia dla każdego aktywa z ekspozycją. Zwraca `null`, jeśli choć jedna wycena jest zaległa.
- [`usePortfolioPerformance`](../src/hooks/usePortfolioPerformance.ts) próbuje awaryjnie policzyć 1Y do tej samej daty końcowej. Dla głównego problemu powtarza więc ten sam warunek świeżości.
- [`portfolioRange`](../src/utils/dateRange.ts) opiera bieżące zakresy na dacie raportowania. [`calculatePerformance`](../src/utils/performance.ts#L190) traktuje początek jako pierwszy uwzględniony dzień; mierzy od zamknięcia poprzedniego dnia albo pierwszej udokumentowanej wyceny otwarcia. Dlatego liczba lat powinna wynikać z efektywnych `openingDate` i `closingDate`. Wspomniany Custom zaczyna się 31.12.2025, co daje granicę otwarcia 30.12.2025 i tłumaczy niewielką różnicę między +21,10% i +21,03%.
- [`insights.ts`](../src/utils/insights.ts) używa tej samej funkcji aktualności do ustalenia kompletności okresu. [`performanceRisk.ts`](../src/utils/performanceRisk.ts) sprawdza niezależnie, czy wyceny obejmują odpowiednie miesiące. Globalne poluzowanie aktualności bez rozróżnienia tych znaczeń zmieniłoby historyczne raporty i mogłoby uznać powtarzane stare wyceny za nowe miesięczne obserwacje.
- Obecna dokumentacja świadomie wymaga aktualności wg częstotliwości aktywa i tej samej kalendarzowej reguły co Insights. Przyjęcie rekomendacji wymaga zaktualizowania [definicji w ADR](adr/0001-performance-view-shows-period-return.md#annualized-return), [dokumentacji metryk](performance.md) i [glosariusza](../CONTEXT.md).

## Rekomendowany model

### Aktualność na dzień pomiaru

Niech `valuationDate` to data ostatniego Snapshotu na danej granicy, `boundaryDate` to efektywna data granicy pomiaru, a `months` to 1, 3, 6 lub 12 zgodnie z konfiguracją aktywa (domyślnie 1).

```text
expiresOn = calendarMonthAnniversary(valuationDate, months)
current = valuationDate <= boundaryDate <= expiresOn
```

Termin jest włącznie do dnia odpowiedniej miesięcznej rocznicy. Jeśli miesiąc docelowy nie ma takiego dnia, przypada na jego ostatni dzień. Ponadto rekomenduję zachowanie harmonogramu końca miesiąca, gdy rzeczywista wycena pochodzi z ostatniego dnia miesiąca. Wycena 28.02.2027 jest wtedy ważna do 31.03.2027, dzięki czemu regularny cykl 31.01 → 28.02 → 31.03 jest poprawny. To decyzja produktowa zapewniająca spójność z harmonogramem końca miesiąca. Alternatywny ruchomy model oparty wyłącznie na numerze dnia dawałby 28.03 jako datę wygaśnięcia. Operację wykonać na datach kalendarzowych UTC, bez wpływu lokalnej strefy czasowej. Przykładowo 31.01 + 1 miesiąc daje 28.02 albo 29.02, 30.11 + 3 miesiące daje 28.02 albo 29.02. Liczyć od oryginalnej daty wyceny, bez kolejnego dodawania pojedynczych miesięcy i narastającego przesunięcia końca miesiąca. Przyszłe, błędne lub nieistniejące dane nie kwalifikują się.

Wycena spełniająca granicę ważności nadal jest `carried-valuation`, jeśli jej rzeczywista data jest wcześniejsza od `boundaryDate`. Przy braku odpowiedniej wyceny otwarcia lub zamknięcia dla aktywa z ekspozycją wynik całego wybranego portfela jest niedostępny. Wyjątki dla udokumentowanego pierwszego finansowania oraz aktywów zlikwidowanych przed okresem pozostają zgodne z obecnym modelem. Aktywo bez wyceny wymaga informacji o braku danych, a nie informacji o opóźnieniu. Termin ważności powinien być sprawdzany także dla wycen zerowych, jeżeli aktywo nadal miało ekspozycję w okresie. W przypadku likwidacji w trakcie okresu można zrezygnować z ponownych wycen na końcu tylko przy udokumentowanym zamknięciu ekspozycji (pełne rozliczenie wartości i przepływów, bez późniejszego finansowania lub innych zmian). Zero samo w sobie nie dowodzi sprzedaży, ponieważ może oznaczać całkowitą stratę lub wartość chwilową. Jeśli model nie przechowuje wystarczającego dowodu likwidacji, utrzymać dotychczasowe warunki aktualności dla tego przypadku do czasu rozstrzygnięcia modelu danych.

Zachować kalendarzowy test kompletności dla zamkniętych raportów Insights i wymóg rzeczywistej miesięcznej obserwacji w Monthly Max Drawdown / Monthly Volatility. W otwartym miesiącu Insights jego brak jest stanem niepełnego bieżącego okresu. Można pokazywać bieżącą aktualność jako oddzielną informację. Dla aktywów wycenianych kwartalnie lub rzadziej ograniczona częstotliwość nie daje podstaw do generowania miesięcznych zwrotów przez wstawianie fikcyjnych Snapshots.

### Granice okresu i liczba lat

Przyjmujemy zamknięcie dnia jako granicę pomiaru. `B` oznacza efektywną granicę otwarcia, `E` granicę zamknięcia. Uwzględniamy wszystkie ruchy z dni `B < d <= E`. Dla zakresu Custom od 1.01.2026 do 31.12.2026 efektywne `B` to 31.12.2025, a `E` to 31.12.2026. Jeżeli historia zaczyna się później od udokumentowanego otwarcia, używamy rzeczywistej efektywnej daty otwarcia. Przeniesienie wcześniejszej wyceny nie przesuwa granicy pomiaru.

Presety 6M, 1Y, 2Y i 5Y wyznaczamy od wybranej daty zamknięcia `E`, a efektywne `B` odpowiada pełnym 6, 12, 24 lub 60 miesiącom kalendarzowym wstecz. Do API przyjmującego pierwszy uwzględniony dzień przekazujemy dzień po `B`. YTD zaczyna się 1 stycznia, Custom pozostaje zakresem inkluzywnym, a MAX korzysta z dostępnej historii. To decyzja zmieniająca obecne granice presetów. Dashboard, wykres i karty aktywów używają tych samych granic, aby zachować zgodność wyników.

Przy liczeniu lat stosujemy rocznice zakotwiczone w dacie zamknięcia, z zachowaniem końca miesiąca według tej samej reguły kalendarzowej co ważność wycen. Dla całkowitej liczby lat `k` definiujemy `A(k) = calendarMonthAnniversary(E, -12 * k)`. Znajdujemy największe nieujemne `k`, dla którego `A(k) >= B`. Wtedy:

```text
n = k + daysBetween(B, A(k)) / daysBetween(A(k + 1), A(k))
```

Jeśli `B = A(k)`, wynik to dokładnie `k`. Dzięki temu 1Y zawsze oznacza jeden rok, również dla dat 29.02.2028 i 28.02.2029. Pomiar od 1.01.2026 do 1.01.2027 ma dokładnie 1 rok, a odpowiadający mu zakres inkluzywny zaczyna się 2.01.2026. MAX i Custom o identycznych efektywnych granicach dają identyczne wyniki. Jest to jawna konwencja FukuFlow dotycząca części lat; GIPS nie narzuca tej szczegółowej arytmetyki.

### Wyliczenie Annualized Return

1. Policzyć dotychczasowe `calculatePerformance` dla wybranego okresu i zakresu właścicieli, rozliczając Investment Changes i Transfers według istniejących zasad.
2. Sprawdzić kompletność granic, aktualność każdego aktywa, rzeczywistą długość pomiaru co najmniej rok, dodatni ważony kapitał, skończoność stopy i warunki kapitalizacji. `R = −100%` daje `−100%`; `R < −100%`, brak poprawnej podstawy lub niepełny zakres dają niedostępny wynik.
3. Dla wszystkich aktywów w zakresie najpierw zsumować wartości i datowane przepływy zewnętrzne. Nie uśredniać stóp poszczególnych aktywów. Przyjąć `V_B` i `V_E` jako wartości portfela, `F_i` jako podpisany przepływ zewnętrzny w dniu `d_i`, `D = daysBetween(B, E)` oraz `w_i = daysBetween(d_i, E) / D`. Obliczyć `G = V_E - V_B - sum(F_i)`, `C = V_B + sum(w_i * F_i)`, `R = G / C`. Dla poprawnej podstawy i `n >= 1` wynik procentowy to `100 * ((1 + R)^(1/n) - 1)`. Dla `n = 1` użyć bezpośrednio `100 * R`. Zaokrąglić dopiero w interfejsie. Ruch na zamknięciu ma wagę zero w konwencji EOD.
4. Pokazać daty mierzonego okresu i informację `Estimated` tam, gdzie występuje wycena przeniesiona lub kwalifikacja przepływów oparta na historycznym typie danych. Przy braku wartości zwrócić konkretny stan wraz z nazwą aktywa, datą obserwacji, oczekiwaną granicą i terminem ważności.

Brak zewnętrznych przepływów jest poprawnym przypadkiem (`C = V_B`). Wewnętrzny Transfer jest neutralny, gdy obie strony należą do zakresu. Przy jednej stronie podlega zasadom istniejącego wspólnego modelu. Pełnookresowy Modified Dietz pozostaje przybliżeniem, także przy długich okresach i dużych przepływach.

### Co zrobić, kiedy bieżący wynik naprawdę jest niedostępny

Proponowana kolejność jest stała dla każdego presetu i Custom:

1. Obliczyć Annualized Return dla wybranego okresu. Jeżeli przejdzie kontrolę danych, pokazać właśnie ten wynik.
2. Jeżeli wybrany wynik jest niedostępny, spróbować pełnego Trailing 12M zakończonego w `E`, chyba że jest to identyczny okres. Pokazać etykietę `Trailing 12M` i jego rzeczywiste granice w szczegółach.
3. Jeżeli oba wyniki są niedostępne i co najmniej jedna graniczna wycena zamknięcia jest zaległa, spróbować pełnego Trailing 12M zakończonego w ostatnim dniu poprzedniego miesiąca kalendarzowego względem `E`. To jedyny automatyczny wcześniejszy okres. Może wykraczać poza początek wybranego okresu, podobnie jak zwykły Trailing 12M dla YTD. Jeżeli nie daje poprawnego pełnego roku, pominąć wariant. Każdy wariant ma ten sam zakres właścicieli, ponownie wyliczone wszystkie wartości, przepływy i kontrolę danych.
4. Jeśli żadna próba nie jest poprawna, pokazać kreskę oraz przyczynę niedostępności wybranego okresu. W szczegółach wskazać również przyczyny odrzucenia Trailing 12M, jeżeli był sprawdzany.

W trzecim wariancie widoczna etykieta zawiera `Trailing 12M · as of 31 Dec 2026`, a szczegóły wskazują zaległe wyceny wybranego okresu. Dla długiego zakresu 5Y jest to jawnie alternatywna metryka dwunastomiesięczna. Wyceny poszczególnych aktywów mogą mieć różne daty przy wspólnym dniu pomiaru portfela i kontroli każdej wyceny. Granica historyczna pochodzi z kalendarza, a nie z daty jednego wybranego aktywa. Dalsza historia pozostaje dostępna przez Custom.

Wynik powinien przechowywać wartość (lub `null`), rodzaj okresu (`selected`, `trailing` albo `previous-month-trailing`), efektywne granice, jakość (`measured`, `estimated`, `unavailable`) oraz przyczyny z listą aktywów. Dla każdej nieaktualnej granicy podajemy nazwę aktywa, częstotliwość, datę granicy, rzeczywistą datę ostatniej wyceny i ostatni dzień jej ważności. Dla braku wyceny pole daty pozostaje puste, a komunikat mówi o brakującej wycenie. Wartość `0%` pozostaje poprawnym zmierzonym wynikiem gdy `R = 0` i wszystkie warunki są spełnione.

### Przykład działania na instancji testowej

1.01.2027 preset 1Y wyznacza granice zamknięć 1.01.2026 i 1.01.2027. Wyceny z 18–30.12.2026 są aktualne na granicy zamknięcia dla wszystkich czterech częstotliwości. Jeżeli otwarcie i pozostałe dane spełniają warunki, roczny wynik jest dostępny jako `Estimated` i równy Period Return dla nowego, dokładnie rocznego okna. Obecne +20,78% zostało policzone dla innego okna o jeden dzień dłuższego, dlatego dokładną nową wartość należy zweryfikować po implementacji.

Przykład późniejszy: wycena miesięczna z 18.12.2026 jest ważna do 18.01.2027. Dnia 19.01 staje się zaległa. Jeśli co najmniej jedno eksponowane aktywo ma zaległą wycenę zamknięcia, a poprzedni pełny rok do 31.12.2026 spełnia wszystkie kryteria, Dashboard wyświetli ten historyczny wynik z etykietą `Trailing 12M · as of 31 Dec 2026`. Od 1.02 wcześniejszy wariant kończy się już 31.01.2027 i również odpadnie, jeśli brakuje aktualnych wycen. Przez cały czas szczegóły pokazują, które aktywa trzeba zaktualizować.

## Scenariusze akceptacyjne

| Sytuacja | Oczekiwane zachowanie wg rekomendacji |
|---|---|
| Wycena 30.12.2026, pomiar 1.01.2027, miesięczna | Wycena aktualna, wynik przy innych poprawnych warunkach dostępny jako szacunek. |
| Wycena 18.12.2026, pomiar 1.01.2027, miesięczna | Aktualna do 18.01.2027 włącznie. |
| Wycena 31.01.2027, pomiar 28.02 i 1.03 | Aktualna 28.02, zaległa 1.03. |
| Wycena 31.01.2028, pomiar 29.02 i 1.03 | Aktualna 29.02, zaległa 1.03. |
| Wycena 28.02.2027, pomiar 31.03 i 1.04 | Aktualna 31.03 zgodnie z zachowaniem końca miesiąca, zaległa 1.04. |
| Wycena 29.02.2028, częstotliwość roczna | Termin 28.02.2029 włącznie. |
| Wycena 15.10.2026, częstotliwość kwartalna | Aktualna 1.01 i 15.01, zaległa 16.01. |
| Wycena 30.09.2026, częstotliwość półroczna | Aktualna do 31.03.2027 włącznie zgodnie z zachowaniem końca miesiąca. |
| Dwie daty graniczne; otwarcie zaległe, aktualne zamknięcie | Annualized Return niedostępny, wskazanie błędnej granicy i aktywa. |
| Zaległa wycena w jednym z wielu aktywów | Niedostępny wynik całego wybranego zakresu, można policzyć inne zakresy właścicieli ze spójnymi danymi. |
| Wycena po dacie mierzonego zamknięcia | Nie może być wykorzystana do tego okresu. |
| Znane pierwsze finansowanie w pierwszym dniu; brak wcześniejszego aktywa | Dotychczasowy wyjątek przy prawidłowej podstawie i kompletnej reszcie danych. |
| Brak wyceny aktywa już istniejącego lub brak wymaganej informacji o przepływach | Zablokować wynik z odpowiednią przyczyną; udokumentowany brak faktycznych przepływów (suma 0) jest poprawny, a kwalifikacja danych legacy nadal podlega dotychczasowym zasadom szacowania. |
| Aktywo zerowe przez cały okres, zlikwidowane wcześniej bez ruchów | Nie wymaga nowej wyceny. |
| Aktywo rzeczywiście zlikwidowane podczas okresu i udokumentowana zerowa ekspozycja na zamknięciu | Możliwe zwolnienie z kolejnej wyceny zamknięcia po potwierdzeniu danych o likwidacji; otwarcie i przepływy muszą być poprawne. |
| Zerowa wycena aktywa bez dowodu trwałej likwidacji | Nie zakładać likwidacji; zachować warunki aktualności. |
| Okres efektywny krótszy od roku o jeden dzień | Brak annualizacji tego okresu, ewentualnie jawny pełny Trailing 12M. |
| 1Y zakończony 29.02.2028, otwarcie 28.02.2027, R = +10% | Annualized Return +10%. |
| 1Y zakończony 28.02.2029, otwarcie 29.02.2028, R = +10% | Annualized Return +10%. |
| 1Y zakończony 1.01.2027 | Ruchy od 2.01.2026 włącznie; dokładnie 1 rok. |
| 2 lata, R = +21% | Annualized Return +10%. |
| Prawidłowa stopa R = −100% | Annualized Return −100%. |
| R < −100% lub ważony kapitał ≤ 0 | Brak annualizacji. |
| X dni bez nowego Snapshotu w nowym miesiącu; ostatnia wycena wciąż ważna | Brak nowej miesięcznej obserwacji ryzyka, ale bieżący szacunek roczny dostępny. |
| Bieżące wyceny rzeczywiście zaległe, pełny rok do ostatniego dnia poprzedniego miesiąca poprawny | Osobny datowany Trailing 12M. |
| Poprzedni koniec miesiąca również nie kwalifikuje się | Kreska i przyczyny, bez dalszego automatycznego cofania daty. |
| Brak wpłat i wypłat, dodatnia wartość początkowa, V_B = V_E | 0% przy prawidłowych wycenach i co najmniej roku. |
| Wszystkie stopy liczone na tych samych datach z MAX i Custom | Identyczna kwalifikacja oraz wynik. |

## Kryteria wdrożenia

- Nowa funkcja przyjmuje pełne daty graniczne i jest niezależna od bieżącego dnia systemowego. Stare dane bez skonfigurowanej częstotliwości zachowują domyślne `monthly`.
- Annualized Return zgłasza powody niespełnienia wymagań dla konkretnych granic i zachowuje daty użytych wycen. Nie zmienia kapitalizacji, przepływów ani wyceny historycznej.
- Testy regresyjne pokrywają powyższą tabelę, szczególnie 1 stycznia oraz ostatni dzień miesiąca, lata przestępne, zakresy historyczne, wszystkie częstotliwości, mieszaną ekspozycję i kompletność zamkniętych raportów.
- Dokumentacja oraz rozwijane Metric details opisują termin ważności, przybliżony charakter przeniesionej wyceny i interpretację ewentualnej alternatywnej daty pomiaru.
