# TradeLog - saskarnes prototips (HTML, CSS, JS)

Statisks prototips ar testa datiem. Tajā strādā visas lapas un darbības, bet dati glabājas tikai pārlūkā (localStorage). Nākamajā solī šo datu slāni aizstāj PHP un MariaDB.

## Kā atvērt

- **Ātrāk:** atver `public/index.html` pārlūkā (dubultklikšķis).
- **Caur XAMPP:** iekopē repozitorija mapi uz `C:\xampp\htdocs\tradelog` un atver `http://localhost/tradelog/public/`.

Pieslēgšanās lapā ir pogas „Ieiet kā tirgotājs / mentors / administrators“. Var ieiet arī ar e-pastu (piem., `emils@tradelog.lv`, `janis@tradelog.lv`, `admin@tradelog.lv`) un paroli `Parole123`.

Sānu izvēlnē ir poga „Atiestatīt testa datus“, kas atjauno sākotnējos datus.

Mape `paraugi/` satur divus CSV failus importa pārbaudei:
- `brokera_eksports_paraugs.csv` - angļu kolonnas, komats, punkts decimāldaļai, ar tīšām kļūdām (5 derīgas, 4 izlaistas rindas);
- `darijumi_latviski.csv` - latviešu kolonnas, semikols, komats decimāldaļai.

![Panelis](ekranuznemumi/2_panelis.png)

## Struktūra

```
public/                         tīmekļa saknes mape (vēlāk Apache DocumentRoot)
  index.html                    pieslēgšanās
  registracija.html             reģistrācija (3. tabula)
  privatuma-politika.html       DAP-02
  konts.html                    "Mans konts" visām lomām
  kluda.html                    kļūdas lapa (UZT-06), ?kods=403/404
  tirgotajs/                    panelis, darījumi, forma, skats, imports, stratēģijas, mentori
  mentors/                      tirgotāju saraksts, tirgotāja panelis, darījuma skats
  admin/                        lietotāji, klasifikatori, iestatījumi, rezerves kopijas, žurnāls
  assets/
    css/style.css               viss dizains (tumšā tēma, responsivitāte)
    fonts/                      IBM Plex Sans (lokāli, bez CDN)
    img/                        ikona un ekrānuzņēmuma paraugs
    js/
      kopejais.js               formāti, laika josla, izkārtojums, dialogi, kļūdas
      aprekini.js               P&L, win rate, RR (2.1.4.)
      validacija.js             darījuma, paroles, e-pasta noteikumi (4. tabula)
      dati.js                   PAGAIDU datu slānis (aizstās PHP)
      moduli/                   viens fails katram 1.7. apakšnodaļas modulim
      vendor/chart.umd.min.js   Chart.js 4.6.1 (lokāli)
paraugi/                        testa CSV faili
wireframes/                     24 lapu wireframes (PNG)
ekranuznemumi/                  prototipa ekrānuzņēmumi
```

### Moduļi (UZR-01)

| 1.7. modulis | Fails |
|---|---|
| Autentifikācijas un lomu | `moduli/autentifikacija.js` |
| Darījumu pārvaldības | `moduli/darijumi.js`, `moduli/strategijas.js` |
| Datu importa | `moduli/imports.js` |
| Aprēķinu | `aprekini.js` |
| Pārskatu un vizualizācijas | `moduli/parskati.js` |
| Mentora piekļuves un komentāru | `moduli/mentori.js` |
| Administrēšanas | `moduli/administresana.js` |
| Datu bāze | `dati.js` (pagaidām) |

## Pāreja uz PHP

1. **`dati.js`** - katra funkcija ir asinhrona un atgriež tos pašus datus, ko atgrieztu serveris. Lauku nosaukumi (`ieejas_cena`, `strategija_id` u.c.) jau sakrīt ar plānotajām DB kolonnām. Funkcijas pa vienai aizstāj ar `fetch()` uz PHP failiem, kas atgriež JSON.
2. **Formas** jau ir ar `method="post"`, `action="...php"` un slēptu lauku `csrf_token`. PHP tajā ieliek marķieri (DRS-07).
3. **Galvene un izvēlne** tagad tiek ievietota ar JS (`kopejais.js`). PHP versijā to pārnes uz `includes/galvene.php`.
4. **Tiesību pārbaudes** prototipā notiek pārlūkā. PHP versijā tās OBLIGĀTI jāveic serverī katram pieprasījumam (DRS-02).
5. **Paroles** prototipā tiek "jauktas" ar vienkāršu funkciju. PHP versijā - `password_hash()` / `password_verify()`.
6. Validācijas noteikumi (`validacija.js`) un formulas (`aprekini.js`) jāatkārto PHP pusē, jo klienta pārbaudi var apiet.
7. Bloks „Prototips ar testa datiem“ pieslēgšanās lapā un sānu izvēlnē jāizdzēš.

## Prototipā pieņemtie lēmumi, kas jāieraksta dokumentācijā

- **Futures punkta vērtība.** Instrumentam ir lauks `punkta_vertiba`; `PL = (P_izej - P_ieej) × V_punkts × Q - K` (pārdošanai otrādi). Akcijām, valūtām un kriptovalūtām `V_punkts = 1`.
- **Instrumentu saraksts.** Kopējs (pārvalda administrators), bet tirgotājs formā var ievadīt jaunu instrumentu - tad jānorāda punkta vērtība. Administrators redz, kurš tirgotājs to pievienojis.
- **Perioda filtrs.** Slēgtus darījumus ieskaita pēc izejas laika, atvērtos - pēc ieejas laika.
- **Stratēģiju lapa.** Tirgotājs pievieno, pārsauc, padara neaktīvu; izmantotu stratēģiju nevar dzēst (tāpat kā klasifikatorus 2.1.8.).
- **"Mans konts".** Profila maiņa, paroles maiņa, konta valūta, visu darījumu CSV eksports, konta dzēšana (DAP-04, DAP-05).
- **Administrators var izveidot lietotāju** ar jebkuru lomu (arī administratoru) un pagaidu paroli.
- **CSV imports.** Nezināms instruments → rinda tiek izlaista ar iemeslu. Futures līguma mēnesis tiek atpazīts (`ESZ6` → `ES`). Virziens atpazīst Buy/Sell, Long/Short, Pirkšana/Pārdošana. Kodējums UTF-8 vai Windows-1257.
- **Izejas cena bez izejas laika** tiek uzskatīta par kļūdu (abi lauki kopā vai neviens).
- **CSV eksports** - semikols un komats decimāldaļai, lai fails pareizi atveras latviešu Excel.
