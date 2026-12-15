/**
 * TradeLog - PAGAIDU datu slānis (tikai prototipam).
 *
 * Šis fails aizstāj serveri un datu bāzi, kamēr tās vēl nav. Visas funkcijas ir
 * asinhronas (atgriež Promise), tāpēc vēlāk katru no tām var aizstāt ar
 * pieprasījumu uz PHP, piemēram:
 *
 *   saraksts: (filtri) => fetch("api/darijumi.php?" + new URLSearchParams(filtri)).then(r => r.json())
 *
 * Lauku nosaukumi (snake_case) sakrīt ar plānotajām datu bāzes kolonnām.
 * Dati glabājas pārlūka localStorage, tāpēc tie redzami tikai šajā pārlūkā.
 *
 * SVARĪGI: tiesību pārbaudes šeit ir tikai, lai prototips uzvestos pareizi.
 * Īstajā lietotnē tās OBLIGĀTI jāveic PHP pusē (DRS-02).
 */
(function () {
  "use strict";

  const TL = (window.TL = window.TL || {});
  const KRATUVES_ATSLEGA = "tradelog-prototips-v1";
  const SESIJAS_ATSLEGA = "tl-sesija";
  const DEMO_PAROLE = "Parole123";

  /* ---------- Palīgfunkcijas ---------- */

  /** Atkārtojams pseidonejaušu skaitļu ģenerators, lai testa dati katru reizi būtu vienādi. */
  function generators(sekla) {
    let s = sekla >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Prototipa "jaukšana", lai paroles nekad negulētu atklātā tekstā pat localStorage.
   * PHP versijā izmanto password_hash() / password_verify() (DRS-01).
   */
  function jaukt(teksts) {
    let h = 0x811c9dc5;
    for (let i = 0; i < teksts.length; i++) {
      h ^= teksts.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return "proto$" + (h >>> 0).toString(16);
  }

  const klons = (x) => JSON.parse(JSON.stringify(x));
  const tagad = () => new Date().toISOString();
  const kavet = () => new Promise((r) => setTimeout(r, 0));

  /* ---------- Sākotnējie testa dati ---------- */

  function izveidotTestaDatus() {
    const st = {
      versija: 1,
      id: {},
      lietotaji: [],
      instrumentuVeidi: [],
      instrumenti: [],
      emocijas: [],
      strategijas: [],
      darijumi: [],
      komentari: [],
      piekluves: [],
      zurnals: [],
      rezerves: [],
      iestatijumi: {
        ekranuznemuma_max_mb: 5,
        csv_max_mb: 2,
        sesijas_ilgums_min: 30,
        kludainie_meginajumi: 5,
        blokesanas_ilgums_min: 15,
      },
      meginajumi: {},
    };
    const nakamais = (tabula) => (st.id[tabula] = (st.id[tabula] || 0) + 1);
    const dienasAtpakal = (n, h = 10, min = 0) => {
      const t = TL.laiks.rigasDalas(new Date());
      const d = new Date(Date.UTC(t.g, t.m - 1, t.d - n));
      return TL.laiks.rigaUzDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h, min).toISOString();
    };

    // Lietotāji
    const lietotajs = (vards, epasts, loma, papildus = {}) => {
      const l = {
        id: nakamais("lietotaji"),
        vards,
        epasts,
        loma,
        paroles_jaucejvertiba: jaukt(DEMO_PAROLE),
        statuss: "aktivs",
        valuta: "EUR",
        registrets: dienasAtpakal(220),
        pedeja_pieslegsanas: dienasAtpakal(1, 18, 5),
        ...papildus,
      };
      st.lietotaji.push(l);
      return l;
    };
    const emils = lietotajs("Emīls Skābardis", "emils@tradelog.lv", "tirgotajs", { valuta: "USD", registrets: dienasAtpakal(210) });
    const anna = lietotajs("Anna Kalniņa", "anna@tradelog.lv", "tirgotajs", { registrets: dienasAtpakal(160) });
    const janis = lietotajs("Jānis Ozols", "janis@tradelog.lv", "mentors", { registrets: dienasAtpakal(200) });
    lietotajs("Laura Bērziņa", "laura@tradelog.lv", "mentors", { registrets: dienasAtpakal(40), pedeja_pieslegsanas: dienasAtpakal(12, 9, 30) });
    const admins = lietotajs("Kristaps Admins", "admin@tradelog.lv", "administrators", { registrets: dienasAtpakal(230) });
    const peteris = lietotajs("Pēteris Liepa", "peteris@tradelog.lv", "tirgotajs", { statuss: "blokets", registrets: dienasAtpakal(90), pedeja_pieslegsanas: dienasAtpakal(30, 20, 0) });

    // Instrumentu veidi un instrumenti (klasifikatori, ko pārvalda administrators)
    const veids = (nosaukums) => {
      const v = { id: nakamais("instrumentuVeidi"), nosaukums, aktivs: true };
      st.instrumentuVeidi.push(v);
      return v.id;
    };
    const vFut = veids("Nākotnes līgums (futures)");
    const vAkc = veids("Akcija");
    const vVal = veids("Valūtu pāris");
    const vKri = veids("Kriptovalūta");

    const instruments = (nosaukums, apraksts, veids_id, punkta_vertiba, autors_id = null) => {
      const i = { id: nakamais("instrumenti"), nosaukums, apraksts, veids_id, punkta_vertiba, aktivs: true, autors_id };
      st.instrumenti.push(i);
      return i;
    };
    const I = {
      ES: instruments("ES", "E-mini S&P 500", vFut, 50),
      MES: instruments("MES", "Micro E-mini S&P 500", vFut, 5),
      NQ: instruments("NQ", "E-mini Nasdaq-100", vFut, 20),
      MNQ: instruments("MNQ", "Micro E-mini Nasdaq-100", vFut, 2),
      CL: instruments("CL", "Jēlnafta (WTI)", vFut, 1000),
      GC: instruments("GC", "Zelts", vFut, 100),
      AAPL: instruments("AAPL", "Apple Inc.", vAkc, 1),
      TSLA: instruments("TSLA", "Tesla Inc.", vAkc, 1),
      EURUSD: instruments("EUR/USD", "Eiro pret ASV dolāru", vVal, 1),
      BTCUSD: instruments("BTC/USD", "Bitkoins pret ASV dolāru", vKri, 1),
    };
    instruments("MGC", "Micro zelts", vFut, 10, emils.id);
    const ym = instruments("YM", "E-mini Dow", vFut, 5);
    ym.aktivs = false;

    // Emocionālie stāvokļi
    const emocija = (nosaukums) => {
      const e = { id: nakamais("emocijas"), nosaukums, aktivs: true };
      st.emocijas.push(e);
      return e.id;
    };
    const emocijas = ["mierīgs", "pārliecināts", "satraukts", "pārāk pārliecināts", "noguris", "nepacietīgs"].map(emocija);

    // Stratēģijas (katram tirgotājam savs saraksts)
    const strategija = (lietotajs_id, nosaukums, aktivs = true) => {
      const s = { id: nakamais("strategijas"), lietotajs_id, nosaukums, aktivs };
      st.strategijas.push(s);
      return s;
    };
    const S = {
      orb: strategija(emils.id, "Atvēršanas diapazona pārrāvums"),
      vwap: strategija(emils.id, "Atgriešanās pie VWAP"),
      trends: strategija(emils.id, "Trenda turpinājums"),
      apgr: strategija(emils.id, "Apgriešanās no līmeņa"),
    };
    strategija(emils.id, "Ziņu tirdzniecība", false);
    const SA = { breakout: strategija(anna.id, "Pārrāvums"), swing: strategija(anna.id, "Svinga darījums") };
    const SP = strategija(peteris.id, "Skalpēšana");

    // Darījumu ģenerēšana
    const rnd = generators(20261027);
    const starp = (a, b) => a + rnd() * (b - a);
    const izvele = (saraksts) => saraksts[Math.floor(rnd() * saraksts.length)];
    const solis = (x, s) => Math.round(Math.round(x / s) * s * 1e8) / 1e8;

    const piezimes = [
      "Ieeja pēc atvēršanas diapazona pārrāvuma, apjoms virs vidējā.",
      "Gaidīju apstiprinājumu pie VWAP, ieeja pēc otrā pieskāriena.",
      "Pārāk agri pārvietoju stop-loss uz ieeju.",
      "Izgāju pirms mērķa, jo tirgus palēninājās pirms ziņām.",
      "Turēju līdz mērķim, viss pēc plāna.",
      "Atriebības darījums pēc iepriekšējā zaudējuma. Nevajadzēja.",
      "Labs trenda turpinājums, ieeja pēc atvilkuma uz 20 EMA.",
      "Līmenis no vakardienas maksimuma noturējās.",
      "Ieeja par vēlu, risks lielāks nekā plānots.",
      "Ievēroju dienas zaudējumu limitu, pēc šī darījuma beidzu.",
    ];

    const profili = {
      ES: { cena: 6640, s: 0.25, uzv: [2, 12], zaud: [1.5, 7], kom: 4.1, q: [1, 3] },
      MES: { cena: 6640, s: 0.25, uzv: [2, 14], zaud: [1.5, 8], kom: 1.24, q: [1, 6] },
      NQ: { cena: 24480, s: 0.25, uzv: [10, 50], zaud: [6, 30], kom: 4.1, q: [1, 2] },
      MNQ: { cena: 24480, s: 0.25, uzv: [10, 60], zaud: [6, 35], kom: 1.24, q: [1, 5] },
      CL: { cena: 68.4, s: 0.01, uzv: [0.12, 0.7], zaud: [0.08, 0.45], kom: 4.3, q: [1, 2] },
      GC: { cena: 3960, s: 0.1, uzv: [3, 16], zaud: [2, 10], kom: 4.5, q: [1, 1] },
      AAPL: { cena: 232, s: 0.01, uzv: [1.2, 6], zaud: [0.8, 4], kom: 1, q: [10, 60] },
      TSLA: { cena: 412, s: 0.01, uzv: [3, 18], zaud: [2, 12], kom: 1, q: [5, 30] },
      EURUSD: { cena: 1.162, s: 0.00001, uzv: [0.0015, 0.006], zaud: [0.001, 0.004], kom: 3, q: [10000, 50000] },
      BTCUSD: { cena: 104500, s: 0.5, uzv: [800, 4200], zaud: [600, 2800], kom: 6, q: [0.02, 0.25] },
    };

    function darijums(lietotajs_id, atsl, strategija_id, ieeja, iespejaUzvarai, papildus = {}) {
      const p = profili[atsl];
      const inst = I[atsl];
      p.cena *= 1 + starp(-0.006, 0.006); // cena lēnām mainās
      const virziens = rnd() < 0.58 ? "pirkums" : "pardosana";
      const zime = virziens === "pirkums" ? 1 : -1;
      const ieejas_cena = solis(p.cena, p.s);
      let apjoms;
      if (p.q[0] >= 1000) apjoms = Math.round(starp(p.q[0], p.q[1]) / 1000) * 1000;
      else if (p.q[0] >= 1) apjoms = Math.floor(starp(p.q[0], p.q[1] + 1));
      else apjoms = solis(starp(p.q[0], p.q[1]), 0.01);
      const reizes = p.q[0] >= 1 && p.q[1] <= 6 ? apjoms : 1;
      const komisija = Math.round(p.kom * reizes * 100) / 100;
      const riskaAttalums = starp(p.zaud[0], p.zaud[1]);
      const merkaAttalums = starp(p.uzv[0], p.uzv[1]);
      const slVeids = rnd();
      let stop_loss = solis(ieejas_cena - zime * riskaAttalums, p.s);
      let take_profit = solis(ieejas_cena + zime * merkaAttalums, p.s);
      if (slVeids > 0.95) { stop_loss = null; take_profit = null; }
      else if (slVeids > 0.85) take_profit = null;

      const r = rnd();
      let izejas_cena;
      if (r < 0.03) izejas_cena = ieejas_cena; // izgāja uz ieejas cenas
      else if (r < iespejaUzvarai) {
        izejas_cena = rnd() < 0.55 && take_profit ? take_profit : solis(ieejas_cena + zime * merkaAttalums * starp(0.4, 1), p.s);
      } else {
        izejas_cena = rnd() < 0.65 && stop_loss ? stop_loss : solis(ieejas_cena - zime * riskaAttalums * starp(0.3, 1), p.s);
      }
      const ilgums = Math.round(starp(3, 95)) * 60000;

      const d = {
        id: nakamais("darijumi"),
        lietotajs_id,
        instruments_id: inst.id,
        virziens,
        ieejas_laiks: ieeja.toISOString(),
        ieejas_cena,
        izejas_laiks: new Date(ieeja.getTime() + ilgums).toISOString(),
        izejas_cena,
        apjoms,
        stop_loss,
        take_profit,
        komisija,
        strategija_id,
        emocionalais_stavoklis_id: rnd() < 0.75 ? izvele(emocijas) : null,
        piezimes: rnd() < 0.45 ? izvele(piezimes) : "",
        ekranuznemums: null,
        izveidots: new Date(ieeja.getTime() + ilgums + 15 * 60000).toISOString(),
        ...papildus,
      };
      if (papildus.atverts) {
        d.izejas_laiks = null;
        d.izejas_cena = null;
        delete d.atverts;
      }
      d.pl = TL.aprekini.pl(d, inst.punkta_vertiba);
      d.rr = TL.aprekini.rr(d);
      st.darijumi.push(d);
      return d;
    }

    const sodiena = TL.laiks.rigasDalas(new Date());
    const rigasLaiks = (dienas, h, min) => {
      const x = new Date(Date.UTC(sodiena.g, sodiena.m - 1, sodiena.d - dienas));
      return TL.laiks.rigaUzDate(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), h, min);
    };
    const darbaDiena = (dienas) => {
      const x = new Date(Date.UTC(sodiena.g, sodiena.m - 1, sodiena.d - dienas)).getUTCDay();
      return x !== 0 && x !== 6;
    };

    // Emīls: futures, ~7 mēneši
    const emilaInstr = ["ES", "ES", "ES", "MES", "MES", "MES", "NQ", "NQ", "MNQ", "MNQ", "CL", "GC"];
    const emilaStrat = [
      { s: S.orb, p: 0.6 },
      { s: S.orb, p: 0.6 },
      { s: S.vwap, p: 0.56 },
      { s: S.vwap, p: 0.56 },
      { s: S.trends, p: 0.5 },
      { s: S.apgr, p: 0.38 },
    ];
    for (let n = 205; n >= 1; n--) {
      if (!darbaDiena(n)) continue;
      const r = rnd();
      const skaits = r < 0.25 ? 0 : r < 0.72 ? 1 : 2;
      for (let k = 0; k < skaits; k++) {
        const st_ = izvele(emilaStrat);
        const ieeja = rigasLaiks(n, 16 + Math.floor(rnd() * 5) + (k ? 1 : 0), Math.floor(rnd() * 12) * 5);
        darijums(emils.id, izvele(emilaInstr), st_.s.id, ieeja, st_.p);
      }
    }
    // Atvērtie darījumi
    darijums(emils.id, "GC", S.trends.id, rigasLaiks(2, 17, 10), 0.5, { atverts: true });
    const tagadR = TL.laiks.rigasDalas(new Date());
    const sodienIeeja = new Date(Date.now() - 50 * 60000);
    if (tagadR.h >= 1) darijums(emils.id, "MES", S.orb.id, sodienIeeja, 0.5, { atverts: true, emocionalais_stavoklis_id: emocijas[0] });

    // Daži darījumi ar ekrānuzņēmumu (paraugs)
    const emilaSlegti = st.darijumi.filter((d) => d.lietotajs_id === emils.id && d.pl !== null);
    emilaSlegti.slice(-12).forEach((d, i) => {
      if (i % 3 === 0) d.ekranuznemums = "assets/img/paraugs-grafiks.svg";
    });

    // Anna: akcijas, valūtas, kripto
    for (let n = 150; n >= 3; n--) {
      if (!darbaDiena(n) || rnd() < 0.72) continue;
      const atsl = izvele(["AAPL", "AAPL", "TSLA", "EURUSD", "EURUSD", "BTCUSD"]);
      const s = rnd() < 0.6 ? SA.breakout : SA.swing;
      darijums(anna.id, atsl, s.id, rigasLaiks(n, 10 + Math.floor(rnd() * 8), Math.floor(rnd() * 60)), s === SA.breakout ? 0.52 : 0.6);
    }
    // Pēteris (bloķēts)
    for (let n = 60; n >= 32; n -= 4) {
      if (darbaDiena(n)) darijums(peteris.id, "MNQ", SP.id, rigasLaiks(n, 17, 30), 0.4);
    }

    // Mentora piekļuve (2.1.7.)
    st.piekluves.push(
      { id: nakamais("piekluves"), tirgotajs_id: emils.id, mentors_id: janis.id, pieskirts: dienasAtpakal(76, 19, 20) },
      { id: nakamais("piekluves"), tirgotajs_id: anna.id, mentors_id: janis.id, pieskirts: dienasAtpakal(40, 11, 0) }
    );

    // Komentāri
    const komentars = (darijums_id, autors_id, teksts, laiks) =>
      st.komentari.push({ id: nakamais("komentari"), darijums_id, autors_id, teksts, izveidots: laiks });
    const emilaPedejie = emilaSlegti.slice(-25);
    const zaud = emilaPedejie.filter((d) => d.pl < 0);
    const pel = emilaPedejie.filter((d) => d.pl > 0);
    if (zaud[1]) {
      komentars(zaud[1].id, janis.id, "Stop-loss bija pārāk tuvu - zem pēdējā minimuma būtu bijis drošāk. Pirms ieejas atzīmē līmeni ekrānuzņēmumā.", dienasAtpakal(6, 20, 15));
      komentars(zaud[1].id, emils.id, "Sapratu. Nākamreiz likšu aiz minimuma un samazināšu apjomu, lai risks paliek tāds pats.", dienasAtpakal(6, 21, 2));
    }
    if (pel[2]) komentars(pel[2].id, janis.id, "Ļoti tīra ieeja. Tieši šādus darījumus vajag vairāk - pacietīgi gaidīji apstiprinājumu.", dienasAtpakal(4, 19, 40));
    if (zaud[3]) komentars(zaud[3].id, janis.id, "Šis izskatās pēc atriebības darījuma. Ko darīsi, lai pēc zaudējuma ieturētu pauzi?", dienasAtpakal(2, 18, 30));

    // Administratora darbību žurnāls (2.1.8.)
    const zurnals = (dienas, h, darbiba, apraksts) =>
      st.zurnals.push({ id: nakamais("zurnals"), administrators_id: admins.id, laiks: dienasAtpakal(dienas, h, 12), darbiba, apraksts });
    zurnals(45, 10, "Klasifikators", "Pievienoja instrumentu GC (Zelts), punkta vērtība 100");
    zurnals(38, 14, "Lietotāji", "Bloķēja lietotāju Pēteris Liepa (peteris@tradelog.lv)");
    zurnals(21, 9, "Iestatījumi", "Mainīja maksimālo ekrānuzņēmuma izmēru: 4 MB → 5 MB");
    zurnals(14, 16, "Klasifikators", "Padarīja neaktīvu instrumentu YM (E-mini Dow)");
    zurnals(9, 11, "Rezerves kopija", "Izveidoja rezerves kopiju manuāli");
    zurnals(3, 15, "Klasifikators", "Pievienoja emocionālo stāvokli „nepacietīgs“");

    // Rezerves kopijas (pēdējās 7 dienas, UZT-01)
    for (let n = 7; n >= 1; n--) {
      st.rezerves.push({
        id: nakamais("rezerves"),
        izveidots: dienasAtpakal(n, 3, 0),
        veids: "automatiska",
        izmers_kb: Math.round(4180 + (7 - n) * 23.5),
      });
    }

    return st;
  }

  /* ---------- Stāvoklis un saglabāšana ---------- */

  let st = null;
  let bridinatsParKvotu = false;

  function ieladet() {
    if (st) return st;
    try {
      const v = localStorage.getItem(KRATUVES_ATSLEGA);
      if (v) {
        const nolasits = JSON.parse(v);
        if (nolasits && nolasits.versija === 1) st = nolasits;
      }
    } catch (e) {
      /* localStorage nav pieejams - strādājam tikai atmiņā */
    }
    if (!st) {
      st = izveidotTestaDatus();
      saglabat();
    }
    return st;
  }

  function saglabat() {
    try {
      localStorage.setItem(KRATUVES_ATSLEGA, JSON.stringify(st));
    } catch (e) {
      if (!bridinatsParKvotu) {
        bridinatsParKvotu = true;
        console.warn("Prototips: pārlūka krātuve ir pilna vai nav pieejama, izmaiņas pazudīs pēc lapas pārlādes.", e);
      }
    }
  }

  const nakamaisId = (tabula) => (st.id[tabula] = (st.id[tabula] || 0) + 1);
  const atrast = (tabula, id) => st[tabula].find((x) => x.id === Number(id)) || null;

  function zurnalaIeraksts(administrators_id, darbiba, apraksts) {
    st.zurnals.push({ id: nakamaisId("zurnals"), administrators_id, laiks: tagad(), darbiba, apraksts });
  }

  /** Sesijas lietotājs (PHP: $_SESSION['lietotajs_id']). */
  function sesijasLietotajs() {
    try {
      const v = sessionStorage.getItem(SESIJAS_ATSLEGA);
      if (!v) return null;
      const { lietotajs_id } = JSON.parse(v);
      const l = atrast("lietotaji", lietotajs_id);
      if (!l || l.statuss !== "aktivs") return null;
      return l;
    } catch (e) {
      return null;
    }
  }

  function prasitLietotaju(loma) {
    const l = sesijasLietotajs();
    if (!l) throw new TL.Kluda("Sesija ir beigusies. Pieslēdzies vēlreiz.");
    if (loma && l.loma !== loma) throw new TL.Kluda("Piekļuve liegta");
    return l;
  }

  function publiskaisLietotajs(l) {
    if (!l) return null;
    const { paroles_jaucejvertiba, ...parejais } = l;
    return klons(parejais);
  }

  function irPiekluve(mentors_id, tirgotajs_id) {
    return st.piekluves.some((p) => p.mentors_id === mentors_id && p.tirgotajs_id === Number(tirgotajs_id));
  }

  /** Vai pašreizējais lietotājs drīkst skatīt šī tirgotāja datus (tirgotājs pats vai mentors ar piekļuvi). */
  function drikstSkatit(tirgotajs_id) {
    const l = prasitLietotaju();
    if (l.loma === "tirgotajs" && l.id === Number(tirgotajs_id)) return l;
    if (l.loma === "mentors" && irPiekluve(l.id, tirgotajs_id)) return l;
    throw new TL.Kluda("Piekļuve liegta");
  }

  const EPASTA_FORMATS = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* ---------- Publiskās funkcijas ---------- */

  TL.dati = {
    /** Atjauno sākotnējos testa datus. */
    atiestatit() {
      st = izveidotTestaDatus();
      saglabat();
    },

    /* ----- Autentifikācija (2.1.1.) ----- */
    sesija: {
      async pasreizejais() {
        ieladet();
        await kavet();
        return publiskaisLietotajs(sesijasLietotajs());
      },

      /**
       * Pieslēgšanās ar bloķēšanu pēc N kļūdām (DRS-04).
       * @returns {Promise<object>} lietotājs
       */
      async pieslegties(epasts, parole) {
        ieladet();
        await kavet();
        const e = String(epasts || "").trim().toLowerCase();
        const iest = st.iestatijumi;
        const m = st.meginajumi[e] || { skaits: 0, bloketsLidz: null };

        if (m.bloketsLidz && new Date(m.bloketsLidz) > new Date()) {
          const min = Math.ceil((new Date(m.bloketsLidz) - new Date()) / 60000);
          throw new TL.Kluda(`Pārāk daudz neveiksmīgu mēģinājumu. Konts bloķēts vēl ${min} min.`);
        }
        const l = st.lietotaji.find((x) => x.epasts.toLowerCase() === e);
        if (!l || l.paroles_jaucejvertiba !== jaukt(String(parole || ""))) {
          m.skaits++;
          if (m.skaits >= iest.kludainie_meginajumi) {
            m.skaits = 0;
            m.bloketsLidz = new Date(Date.now() + iest.blokesanas_ilgums_min * 60000).toISOString();
            st.meginajumi[e] = m;
            saglabat();
            throw new TL.Kluda(`Pārāk daudz neveiksmīgu mēģinājumu. Konts bloķēts uz ${iest.blokesanas_ilgums_min} min.`);
          }
          st.meginajumi[e] = m;
          saglabat();
          throw new TL.Kluda("Nepareizs e-pasts vai parole");
        }
        if (l.statuss !== "aktivs") throw new TL.Kluda("Konts ir bloķēts. Sazinies ar administratoru.");

        delete st.meginajumi[e];
        l.pedeja_pieslegsanas = tagad();
        saglabat();
        // PHP: session_regenerate_id(true) (DRS-03)
        sessionStorage.setItem(SESIJAS_ATSLEGA, JSON.stringify({ lietotajs_id: l.id }));
        return publiskaisLietotajs(l);
      },

      /** Pieslēgšanās prototipa demonstrācijai bez paroles ievades. */
      async demo(loma) {
        ieladet();
        const l = st.lietotaji.find((x) => x.loma === loma && x.statuss === "aktivs");
        sessionStorage.setItem(SESIJAS_ATSLEGA, JSON.stringify({ lietotajs_id: l.id }));
        return publiskaisLietotajs(l);
      },

      async iziet() {
        sessionStorage.removeItem(SESIJAS_ATSLEGA);
      },

      /** Reģistrācija (3. tabula). Validācija notiek arī formā. */
      async registret({ vards, epasts, parole, loma }) {
        ieladet();
        await kavet();
        const e = String(epasts).trim().toLowerCase();
        if (st.lietotaji.some((x) => x.epasts.toLowerCase() === e)) {
          throw new TL.Kluda("Šāds e-pasts jau ir reģistrēts", "epasts");
        }
        if (!["tirgotajs", "mentors"].includes(loma)) throw new TL.Kluda("Izvēlies lomu", "loma");
        const l = {
          id: nakamaisId("lietotaji"),
          vards: vards.trim(),
          epasts: e,
          loma,
          paroles_jaucejvertiba: jaukt(parole),
          statuss: "aktivs",
          valuta: "EUR",
          registrets: tagad(),
          pedeja_pieslegsanas: null,
        };
        st.lietotaji.push(l);
        if (loma === "tirgotajs") {
          st.strategijas.push({ id: nakamaisId("strategijas"), lietotajs_id: l.id, nosaukums: "Mana pirmā stratēģija", aktivs: true });
        }
        saglabat();
        return publiskaisLietotajs(l);
      },
    },

    /* ----- Lietotāja paša konts ----- */
    konts: {
      async atjaunotProfilu({ vards, epasts }) {
        ieladet();
        const l = prasitLietotaju();
        const e = String(epasts).trim().toLowerCase();
        if (st.lietotaji.some((x) => x.id !== l.id && x.epasts.toLowerCase() === e)) {
          throw new TL.Kluda("Šāds e-pasts jau ir reģistrēts", "epasts");
        }
        l.vards = vards.trim();
        l.epasts = e;
        saglabat();
        return publiskaisLietotajs(l);
      },
      async mainitParoli(pasreizeja, jauna) {
        ieladet();
        const l = prasitLietotaju();
        if (l.paroles_jaucejvertiba !== jaukt(pasreizeja)) throw new TL.Kluda("Pašreizējā parole nav pareiza", "pasreizeja_parole");
        l.paroles_jaucejvertiba = jaukt(jauna);
        saglabat();
      },
      async iestatitValutu(valuta) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        l.valuta = valuta;
        saglabat();
      },
      async dzestSavuKontu() {
        ieladet();
        const l = prasitLietotaju();
        if (l.loma === "administrators") throw new TL.Kluda("Administrators nevar dzēst pats savu kontu.");
        dzestLietotajaDatus(l.id);
        sessionStorage.removeItem(SESIJAS_ATSLEGA);
        saglabat();
      },
    },

    /* ----- Klasifikatori un vārdnīcas ----- */
    async vardnicas(tirgotajs_id) {
      ieladet();
      await kavet();
      const strategijas = tirgotajs_id ? st.strategijas.filter((s) => s.lietotajs_id === Number(tirgotajs_id)) : [];
      return klons({
        instrumenti: st.instrumenti,
        instrumentuVeidi: st.instrumentuVeidi,
        emocijas: st.emocijas,
        strategijas,
        iestatijumi: {
          ekranuznemuma_max_mb: st.iestatijumi.ekranuznemuma_max_mb,
          csv_max_mb: st.iestatijumi.csv_max_mb,
        },
      });
    },

    instrumenti: {
      /** Tirgotājs pievieno jaunu instrumentu no darījuma formas (4. tabula: "vai jauna vērtība"). */
      async pievienotNoFormas({ nosaukums, punkta_vertiba }) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        return pievienotInstrumentu({ nosaukums, punkta_vertiba, apraksts: "", veids_id: null, autors_id: l.id });
      },
    },

    strategijas: {
      async saraksts() {
        ieladet();
        await kavet();
        const l = prasitLietotaju("tirgotajs");
        return klons(
          st.strategijas
            .filter((s) => s.lietotajs_id === l.id)
            .map((s) => {
              const dar = st.darijumi.filter((d) => d.strategija_id === s.id);
              return { ...s, skaits: dar.length, pl: dar.reduce((a, d) => a + (d.pl || 0), 0) };
            })
        );
      },
      async pievienot(nosaukums) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        parbauditStrategijasNosaukumu(l.id, nosaukums);
        const s = { id: nakamaisId("strategijas"), lietotajs_id: l.id, nosaukums: nosaukums.trim(), aktivs: true };
        st.strategijas.push(s);
        saglabat();
        return klons(s);
      },
      async parsaukt(id, nosaukums) {
        ieladet();
        const s = savaStrategija(id);
        parbauditStrategijasNosaukumu(s.lietotajs_id, nosaukums, s.id);
        s.nosaukums = nosaukums.trim();
        saglabat();
      },
      async mainitStatusu(id, aktivs) {
        ieladet();
        savaStrategija(id).aktivs = !!aktivs;
        saglabat();
      },
      async dzest(id) {
        ieladet();
        const s = savaStrategija(id);
        if (st.darijumi.some((d) => d.strategija_id === s.id)) {
          throw new TL.Kluda("Stratēģija jau izmantota darījumos, tāpēc to var tikai padarīt neaktīvu.");
        }
        st.strategijas = st.strategijas.filter((x) => x.id !== s.id);
        saglabat();
      },
    },

    /* ----- Darījumi (2.1.2., 2.1.3.) ----- */
    darijumi: {
      /**
       * Tirgotāja darījumi, sakārtoti no jaunākā.
       * Periodu slēgtiem darījumiem salīdzina ar izejas laiku, atvērtiem - ar ieejas laiku.
       * @param {number} tirgotajs_id
       * @param {{no?:Date, lidz?:Date, instruments_id?:number, strategija_id?:number, meklet?:string}} [filtri]
       */
      async saraksts(tirgotajs_id, filtri = {}) {
        ieladet();
        await kavet();
        drikstSkatit(tirgotajs_id);
        const no = filtri.no ? new Date(filtri.no).getTime() : null;
        const lidz = filtri.lidz ? new Date(filtri.lidz).getTime() : null;
        const meklet = (filtri.meklet || "").trim().toLowerCase();
        const instr = new Map(st.instrumenti.map((i) => [i.id, i.nosaukums.toLowerCase()]));
        const rezultats = st.darijumi.filter((d) => {
          if (d.lietotajs_id !== Number(tirgotajs_id)) return false;
          const t = new Date(d.izejas_laiks || d.ieejas_laiks).getTime();
          if (no !== null && t < no) return false;
          if (lidz !== null && t > lidz) return false;
          if (filtri.instruments_id && d.instruments_id !== Number(filtri.instruments_id)) return false;
          if (filtri.strategija_id && d.strategija_id !== Number(filtri.strategija_id)) return false;
          if (meklet && !(d.piezimes || "").toLowerCase().includes(meklet) && !instr.get(d.instruments_id).includes(meklet)) return false;
          return true;
        });
        rezultats.sort((a, b) => new Date(b.ieejas_laiks) - new Date(a.ieejas_laiks));
        return klons(rezultats);
      },

      async iegut(id) {
        ieladet();
        await kavet();
        const d = atrast("darijumi", id);
        if (!d) throw new TL.Kluda("Darījums nav atrasts");
        drikstSkatit(d.lietotajs_id);
        return klons(d);
      },

      /**
       * Saglabā jaunu vai labotu darījumu un aprēķina P&L un RR.
       * PHP versijā šeit notiek arī visa validācija (validacija.php) un transakcija (UZT-05).
       */
      async saglabat(dati) {
        ieladet();
        await kavet();
        const l = prasitLietotaju("tirgotajs");
        const inst = atrast("instrumenti", dati.instruments_id);
        if (!inst) throw new TL.Kluda("Izvēlies instrumentu no saraksta", "instruments");
        const strat = atrast("strategijas", dati.strategija_id);
        if (!strat || strat.lietotajs_id !== l.id) throw new TL.Kluda("Izvēlies stratēģiju", "strategija_id");

        let d;
        if (dati.id) {
          d = atrast("darijumi", dati.id);
          if (!d || d.lietotajs_id !== l.id) throw new TL.Kluda("Piekļuve liegta");
        } else {
          d = { id: nakamaisId("darijumi"), lietotajs_id: l.id, izveidots: tagad() };
          st.darijumi.push(d);
        }
        const lauki = [
          "instruments_id", "virziens", "ieejas_laiks", "ieejas_cena", "izejas_laiks", "izejas_cena", "apjoms",
          "stop_loss", "take_profit", "komisija", "strategija_id", "emocionalais_stavoklis_id", "piezimes",
        ];
        for (const k of lauki) d[k] = dati[k] === undefined ? null : dati[k];
        d.komisija = d.komisija || 0;
        d.piezimes = d.piezimes || "";
        if (dati.ekranuznemums !== undefined) d.ekranuznemums = dati.ekranuznemums;
        d.pl = TL.aprekini.pl(d, inst.punkta_vertiba);
        d.rr = TL.aprekini.rr(d);
        saglabat();
        return klons(d);
      },

      async dzest(id) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        const d = atrast("darijumi", id);
        if (!d || d.lietotajs_id !== l.id) throw new TL.Kluda("Piekļuve liegta");
        st.darijumi = st.darijumi.filter((x) => x.id !== d.id);
        st.komentari = st.komentari.filter((k) => k.darijums_id !== d.id); // dzēš arī komentārus (2.1.3.)
        saglabat();
      },

      /** Dublikāta pārbaude importam: sakrīt instruments, ieejas laiks un ieejas cena (2.1.6.). */
      async esosieAtslegas() {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        return st.darijumi
          .filter((d) => d.lietotajs_id === l.id)
          .map((d) => `${d.instruments_id}|${new Date(d.ieejas_laiks).getTime()}|${d.ieejas_cena}`);
      },

      /** Saglabā vairākus darījumus vienā "transakcijā". */
      async importet(saraksts) {
        ieladet();
        await kavet();
        const l = prasitLietotaju("tirgotajs");
        const rezerve = JSON.stringify(st);
        try {
          for (const dati of saraksts) {
            const inst = atrast("instrumenti", dati.instruments_id);
            const d = { ...dati, id: nakamaisId("darijumi"), lietotajs_id: l.id, izveidots: tagad(), ekranuznemums: null, piezimes: "" };
            d.pl = TL.aprekini.pl(d, inst.punkta_vertiba);
            d.rr = TL.aprekini.rr(d);
            st.darijumi.push(d);
          }
          saglabat();
        } catch (k) {
          st = JSON.parse(rezerve); // atceļ visu (UZT-05)
          throw k;
        }
        return saraksts.length;
      },
    },

    /* ----- Komentāri (2.1.7.) ----- */
    komentari: {
      async saraksts(darijums_id) {
        ieladet();
        await kavet();
        const d = atrast("darijumi", darijums_id);
        if (!d) return [];
        drikstSkatit(d.lietotajs_id);
        return st.komentari
          .filter((k) => k.darijums_id === d.id)
          .sort((a, b) => new Date(a.izveidots) - new Date(b.izveidots))
          .map((k) => {
            const a = atrast("lietotaji", k.autors_id);
            return { ...k, autors: a ? a.vards : "Dzēsts lietotājs", autora_loma: a ? a.loma : null };
          });
      },
      async pievienot(darijums_id, teksts) {
        ieladet();
        const d = atrast("darijumi", darijums_id);
        if (!d) throw new TL.Kluda("Darījums nav atrasts");
        const l = drikstSkatit(d.lietotajs_id);
        const t = String(teksts || "").trim();
        if (t.length < 1) throw new TL.Kluda("Ieraksti komentāru", "teksts");
        if (t.length > 1000) throw new TL.Kluda(`Komentārs var būt līdz 1000 rakstzīmēm (tagad ${t.length})`, "teksts");
        st.komentari.push({ id: nakamaisId("komentari"), darijums_id: d.id, autors_id: l.id, teksts: t, izveidots: tagad() });
        saglabat();
      },
    },

    /* ----- Mentora piekļuve (2.1.7.) ----- */
    mentori: {
      /** Tirgotāja mentori. */
      async mani() {
        ieladet();
        await kavet();
        const l = prasitLietotaju("tirgotajs");
        return st.piekluves
          .filter((p) => p.tirgotajs_id === l.id)
          .map((p) => {
            const m = atrast("lietotaji", p.mentors_id);
            return { mentors_id: m.id, vards: m.vards, epasts: m.epasts, pieskirts: p.pieskirts };
          });
      },
      async pieskirt(epasts) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        const e = String(epasts || "").trim().toLowerCase();
        const m = st.lietotaji.find((x) => x.epasts.toLowerCase() === e && x.loma === "mentors" && x.statuss === "aktivs");
        if (!m) throw new TL.Kluda("Mentors ar šādu e-pastu nav atrasts", "epasts");
        if (irPiekluve(m.id, l.id)) throw new TL.Kluda("Šim mentoram jau ir piekļuve", "epasts");
        st.piekluves.push({ id: nakamaisId("piekluves"), tirgotajs_id: l.id, mentors_id: m.id, pieskirts: tagad() });
        saglabat();
        return { vards: m.vards };
      },
      async atsaukt(mentors_id) {
        ieladet();
        const l = prasitLietotaju("tirgotajs");
        st.piekluves = st.piekluves.filter((p) => !(p.tirgotajs_id === l.id && p.mentors_id === Number(mentors_id)));
        saglabat();
      },
      /** Mentora tirgotāji ar īsu kopsavilkumu par pašreizējo mēnesi. */
      async manitirgotaji() {
        ieladet();
        await kavet();
        const l = prasitLietotaju("mentors");
        const menesis = TL.laiks.periods("menesis").no.getTime();
        return st.piekluves
          .filter((p) => p.mentors_id === l.id)
          .map((p) => {
            const t = atrast("lietotaji", p.tirgotajs_id);
            const visi = st.darijumi.filter((d) => d.lietotajs_id === t.id);
            const sm = visi.filter((d) => d.izejas_laiks && new Date(d.izejas_laiks).getTime() >= menesis);
            const pedejais = visi.reduce((a, d) => (!a || d.ieejas_laiks > a ? d.ieejas_laiks : a), null);
            return {
              id: t.id,
              vards: t.vards,
              epasts: t.epasts,
              valuta: t.valuta,
              pieskirts: p.pieskirts,
              menesaSkaits: sm.length,
              menesaPl: sm.reduce((a, d) => a + d.pl, 0),
              menesaWinRate: sm.length ? (sm.filter((d) => d.pl > 0).length / sm.length) * 100 : null,
              pedejais,
            };
          });
      },
      /** Tirgotāja dati, ko var redzēt pašreizējais lietotājs. */
      async tirgotajs(id) {
        ieladet();
        await kavet();
        drikstSkatit(id);
        const t = atrast("lietotaji", id);
        return { id: t.id, vards: t.vards, epasts: t.epasts, valuta: t.valuta };
      },
    },

    /* ----- Administrēšana (2.1.8.) ----- */
    admin: {
      async lietotaji() {
        ieladet();
        await kavet();
        prasitLietotaju("administrators");
        return st.lietotaji.map((l) => ({ ...publiskaisLietotajs(l), darijumi: st.darijumi.filter((d) => d.lietotajs_id === l.id).length }));
      },
      async izveidotLietotaju({ vards, epasts, loma, parole }) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const e = String(epasts).trim().toLowerCase();
        if (st.lietotaji.some((x) => x.epasts.toLowerCase() === e)) throw new TL.Kluda("Šāds e-pasts jau ir reģistrēts", "epasts");
        const l = {
          id: nakamaisId("lietotaji"), vards: vards.trim(), epasts: e, loma, paroles_jaucejvertiba: jaukt(parole),
          statuss: "aktivs", valuta: "EUR", registrets: tagad(), pedeja_pieslegsanas: null,
        };
        st.lietotaji.push(l);
        zurnalaIeraksts(a.id, "Lietotāji", `Izveidoja lietotāju ${l.vards} (${l.epasts}), loma: ${TL.lomasNosaukums(loma).toLowerCase()}`);
        saglabat();
      },
      async bloket(id, bloket) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const l = atrast("lietotaji", id);
        if (!l) throw new TL.Kluda("Lietotājs nav atrasts");
        if (l.id === a.id) throw new TL.Kluda("Administrators nevar bloķēt pats savu kontu.");
        l.statuss = bloket ? "blokets" : "aktivs";
        zurnalaIeraksts(a.id, "Lietotāji", `${bloket ? "Bloķēja" : "Atbloķēja"} lietotāju ${l.vards} (${l.epasts})`);
        saglabat();
      },
      async dzestLietotaju(id) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const l = atrast("lietotaji", id);
        if (!l) throw new TL.Kluda("Lietotājs nav atrasts");
        if (l.id === a.id) throw new TL.Kluda("Administrators nevar dzēst pats savu kontu.");
        dzestLietotajaDatus(l.id);
        zurnalaIeraksts(a.id, "Lietotāji", `Dzēsa lietotāju ${l.vards} (${l.epasts}) un visus viņa datus`);
        saglabat();
      },

      /** Klasifikatori ar izmantojuma skaitu. */
      async klasifikatori() {
        ieladet();
        await kavet();
        prasitLietotaju("administrators");
        const skaits = (lauks, id) => st.darijumi.filter((d) => d[lauks] === id).length;
        return {
          instrumenti: st.instrumenti.map((i) => ({
            ...i,
            izmantots: skaits("instruments_id", i.id),
            autors: i.autors_id ? (atrast("lietotaji", i.autors_id) || {}).vards || "Dzēsts lietotājs" : null,
          })),
          instrumentuVeidi: st.instrumentuVeidi.map((v) => ({ ...v, izmantots: st.instrumenti.filter((i) => i.veids_id === v.id).length })),
          emocijas: st.emocijas.map((e) => ({ ...e, izmantots: skaits("emocionalais_stavoklis_id", e.id) })),
        };
      },
      async saglabatInstrumentu(dati) {
        ieladet();
        const a = prasitLietotaju("administrators");
        if (dati.id) {
          const i = atrast("instrumenti", dati.id);
          const veca = i.punkta_vertiba;
          parbauditInstrumentaNosaukumu(dati.nosaukums, i.id);
          Object.assign(i, { nosaukums: dati.nosaukums.trim(), apraksts: dati.apraksts.trim(), veids_id: dati.veids_id, punkta_vertiba: dati.punkta_vertiba });
          if (veca !== i.punkta_vertiba) {
            // Punkta vērtība mainīta - pārrēķina saglabāto P&L
            st.darijumi.filter((d) => d.instruments_id === i.id).forEach((d) => (d.pl = TL.aprekini.pl(d, i.punkta_vertiba)));
          }
          zurnalaIeraksts(a.id, "Klasifikators", `Laboja instrumentu ${i.nosaukums}` + (veca !== i.punkta_vertiba ? `, punkta vērtība ${TL.apjoms(veca)} → ${TL.apjoms(i.punkta_vertiba)}` : ""));
        } else {
          const i = pievienotInstrumentu({ ...dati, autors_id: null });
          zurnalaIeraksts(a.id, "Klasifikators", `Pievienoja instrumentu ${i.nosaukums}, punkta vērtība ${TL.apjoms(i.punkta_vertiba)}`);
        }
        saglabat();
      },
      async saglabatVienkarsu(tabula, dati) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const nos = String(dati.nosaukums || "").trim();
        if (nos.length < 2 || nos.length > 50) throw new TL.Kluda("Nosaukumam jābūt 2-50 rakstzīmes garam", "nosaukums");
        if (st[tabula].some((x) => x.id !== Number(dati.id) && x.nosaukums.toLowerCase() === nos.toLowerCase())) {
          throw new TL.Kluda("Šāda vērtība jau ir sarakstā", "nosaukums");
        }
        const vards = tabula === "emocijas" ? "emocionālo stāvokli" : "instrumenta veidu";
        if (dati.id) {
          atrast(tabula, dati.id).nosaukums = nos;
          zurnalaIeraksts(a.id, "Klasifikators", `Laboja ${vards} „${nos}“`);
        } else {
          st[tabula].push({ id: nakamaisId(tabula), nosaukums: nos, aktivs: true });
          zurnalaIeraksts(a.id, "Klasifikators", `Pievienoja ${vards} „${nos}“`);
        }
        saglabat();
      },
      async mainitKlasifikatoraStatusu(tabula, id, aktivs) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const x = atrast(tabula, id);
        x.aktivs = !!aktivs;
        zurnalaIeraksts(a.id, "Klasifikators", `${aktivs ? "Aktivizēja" : "Padarīja neaktīvu"}: ${x.nosaukums}`);
        saglabat();
      },
      async dzestKlasifikatoru(tabula, id) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const x = atrast(tabula, id);
        const lauks = { instrumenti: "instruments_id", emocijas: "emocionalais_stavoklis_id" }[tabula];
        const izmantots = lauks
          ? st.darijumi.some((d) => d[lauks] === x.id)
          : st.instrumenti.some((i) => i.veids_id === x.id);
        if (izmantots) throw new TL.Kluda("Vērtība jau izmantota, tāpēc to var tikai padarīt neaktīvu.");
        st[tabula] = st[tabula].filter((y) => y.id !== x.id);
        zurnalaIeraksts(a.id, "Klasifikators", `Dzēsa: ${x.nosaukums}`);
        saglabat();
      },

      async iestatijumi() {
        ieladet();
        await kavet();
        prasitLietotaju("administrators");
        return klons(st.iestatijumi);
      },
      async saglabatIestatijumus(jauni) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const nosaukumi = {
          ekranuznemuma_max_mb: "maksimālo ekrānuzņēmuma izmēru",
          csv_max_mb: "maksimālo CSV faila izmēru",
          sesijas_ilgums_min: "sesijas ilgumu",
          kludainie_meginajumi: "kļūdaino mēģinājumu skaitu",
          blokesanas_ilgums_min: "bloķēšanas ilgumu",
        };
        for (const [k, v] of Object.entries(jauni)) {
          if (st.iestatijumi[k] !== v) {
            zurnalaIeraksts(a.id, "Iestatījumi", `Mainīja ${nosaukumi[k]}: ${st.iestatijumi[k]} → ${v}`);
            st.iestatijumi[k] = v;
          }
        }
        saglabat();
      },

      async rezerves() {
        ieladet();
        await kavet();
        prasitLietotaju("administrators");
        return klons(st.rezerves).sort((a, b) => new Date(b.izveidots) - new Date(a.izveidots));
      },
      async izveidotRezervi() {
        ieladet();
        const a = prasitLietotaju("administrators");
        const pedeja = st.rezerves[st.rezerves.length - 1];
        st.rezerves.push({ id: nakamaisId("rezerves"), izveidots: tagad(), veids: "manuala", izmers_kb: (pedeja ? pedeja.izmers_kb : 4000) + 3 });
        zurnalaIeraksts(a.id, "Rezerves kopija", "Izveidoja rezerves kopiju manuāli");
        saglabat();
      },
      async atjaunotNoRezerves(id) {
        ieladet();
        const a = prasitLietotaju("administrators");
        const r = atrast("rezerves", id);
        zurnalaIeraksts(a.id, "Rezerves kopija", `Atjaunoja datus no rezerves kopijas (${TL.laiks.datumsLaiks(r.izveidots)})`);
        saglabat();
      },

      async zurnals() {
        ieladet();
        await kavet();
        prasitLietotaju("administrators");
        return st.zurnals
          .map((z) => ({ ...z, administrators: (atrast("lietotaji", z.administrators_id) || {}).vards || "Dzēsts lietotājs" }))
          .sort((a, b) => new Date(b.laiks) - new Date(a.laiks));
      },
    },
  };

  /* ---------- Iekšējās palīgfunkcijas ---------- */

  function savaStrategija(id) {
    const l = prasitLietotaju("tirgotajs");
    const s = atrast("strategijas", id);
    if (!s || s.lietotajs_id !== l.id) throw new TL.Kluda("Piekļuve liegta");
    return s;
  }

  function parbauditStrategijasNosaukumu(lietotajs_id, nosaukums, izNemot) {
    const n = String(nosaukums || "").trim();
    if (n.length < 2 || n.length > 50) throw new TL.Kluda("Nosaukumam jābūt 2-50 rakstzīmes garam", "nosaukums");
    if (st.strategijas.some((s) => s.lietotajs_id === lietotajs_id && s.id !== izNemot && s.nosaukums.toLowerCase() === n.toLowerCase())) {
      throw new TL.Kluda("Tev jau ir stratēģija ar šādu nosaukumu", "nosaukums");
    }
  }

  function parbauditInstrumentaNosaukumu(nosaukums, izNemot) {
    const n = String(nosaukums || "").trim();
    if (n.length < 1 || n.length > 20) throw new TL.Kluda("Nosaukumam jābūt 1-20 rakstzīmes garam", "nosaukums");
    if (st.instrumenti.some((i) => i.id !== izNemot && i.nosaukums.toLowerCase() === n.toLowerCase())) {
      throw new TL.Kluda("Šāds instruments jau ir sarakstā", "nosaukums");
    }
  }

  function pievienotInstrumentu({ nosaukums, punkta_vertiba, apraksts, veids_id, autors_id }) {
    parbauditInstrumentaNosaukumu(nosaukums);
    if (!(punkta_vertiba > 0)) throw new TL.Kluda("Punkta vērtībai jābūt lielākai par 0", "punkta_vertiba");
    const i = {
      id: nakamaisId("instrumenti"),
      nosaukums: nosaukums.trim().toUpperCase(),
      apraksts: (apraksts || "").trim(),
      veids_id: veids_id || null,
      punkta_vertiba,
      aktivs: true,
      autors_id,
    };
    st.instrumenti.push(i);
    saglabat();
    return klons(i);
  }

  /** Dzēš lietotāju un visus viņa datus (DAP-05). */
  function dzestLietotajaDatus(id) {
    const dar = new Set(st.darijumi.filter((d) => d.lietotajs_id === id).map((d) => d.id));
    st.darijumi = st.darijumi.filter((d) => d.lietotajs_id !== id);
    st.komentari = st.komentari.filter((k) => !dar.has(k.darijums_id));
    st.strategijas = st.strategijas.filter((s) => s.lietotajs_id !== id);
    st.piekluves = st.piekluves.filter((p) => p.tirgotajs_id !== id && p.mentors_id !== id);
    st.lietotaji = st.lietotaji.filter((l) => l.id !== id);
    // Mentora komentāri pie citu darījumiem paliek, bet autors tiek rādīts kā "Dzēsts lietotājs".
  }

  TL.DEMO_PAROLE = DEMO_PAROLE;
  TL.EPASTA_FORMATS = EPASTA_FORMATS;
})();
