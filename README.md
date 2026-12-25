# Lókönyv

Magyar nyelvű lovas kézikönyv egyetlen weboldalon, telefonra is.

1. **Betegség**: a leírt vagy bejelölt tünetekből megmutatja a lehetséges bajokat és a sürgősséget. Fényképet is fogad, ha a képelemzés be van kapcsolva.
2. **Sütik**: 160 lósütemény recept forráslinkkel és hozzávalós keresővel.
3. **Edzés**: heti beosztás konkrét feladatokkal. A ló kora, állapota, edzettsége és az eszközök alapján szűr, külön csúszkával a koránál technikailag fejlettebb lónak, napokra cserélhető feladatokkal.
4. **Földről**: 20 földi lecke és egy szakaszos felszállós lecke, felolvasott lépésekkel és gyakorlási idővel.

## Közzététel linkkel

A repóban: **Settings → Pages → Build and deployment → Deploy from a branch → `main`, `/ (root)` → Save**.
Egy-két perc múlva itt él az oldal: https://aradidavid02-creator.github.io/lo_kezikonyv/

## Képelemzés

A tünetlista, a mért értékek kiértékelése, a receptek, az edzésterv és a felolvasás kulcs nélkül működik. A fénykép értékeléséhez a látogató saját Anthropic API-kulcsa kell, amelyet az oldalon ad meg. A kulcs csak az adott böngészőlapban marad meg. **Kulcsot soha ne írj a kódba, mert a repó nyilvános.**

## Fájlok

| Fájl | Mi van benne |
|---|---|
| `adatok.js` | tünetek, betegségek, receptek, leckék, edzésfeladatok: itt bővítheted a tartalmat |
| `app.js` | működés |
| `kulcs.js` | képelemzés saját API-kulccsal |
| `index.html` | az oldal és a megjelenés |

Nem kell telepíteni semmit, az `index.html` megnyitva is működik.

A Lókönyv általános tájékoztató, nem helyettesíti az állatorvost.
