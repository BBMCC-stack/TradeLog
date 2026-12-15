/**
 * TradeLog - aprēķinu modulis (2.1.4.).
 *
 * Šīs pašas formulas vēlāk jāatkārto PHP pusē (aprekini.php), jo serveris ir
 * tas, kas saglabā P&L datu bāzē. Klienta pusē tās izmanto dzīvajam
 * priekšskatījumam formā un pārskatiem.
 *
 * Futures punkta vērtība (ielabots pēc lietotāja lēmuma, dokumentācijā vēl jāpapildina):
 *   PL = (P_izej - P_ieej) × V_punkts × Q - K     pirkšanai
 *   PL = (P_ieej - P_izej) × V_punkts × Q - K     pārdošanai
 * Akcijām, valūtām un kriptovalūtām V_punkts = 1, un formula sakrīt ar (1) un (2).
 */
(function () {
  "use strict";

  const TL = (window.TL = window.TL || {});

  /** Noapaļo, lai novērstu peldošā punkta "astes" (0.1 + 0.2). PHP pusē izmanto DECIMAL. */
  const tiriet = (n) => Math.round(n * 1e8) / 1e8;

  TL.aprekini = {
    /**
     * Darījuma peļņa vai zaudējumi konta valūtā.
     * @param {{virziens:string, ieejas_cena:number, izejas_cena:number|null, apjoms:number, komisija:number}} d
     * @param {number} punktaVertiba instrumenta vienas cenas vienības vērtība
     * @returns {number|null} null, ja darījums ir atvērts
     */
    pl(d, punktaVertiba = 1) {
      if (d.izejas_cena === null || d.izejas_cena === undefined) return null;
      const starpiba = d.virziens === "pardosana" ? d.ieejas_cena - d.izejas_cena : d.izejas_cena - d.ieejas_cena;
      return tiriet(starpiba * punktaVertiba * d.apjoms - (d.komisija || 0));
    },

    /**
     * Plānotā riska un peļņas attiecība, formula (4).
     * @returns {number|null} null, ja nav abu cenu vai stop-loss sakrīt ar ieeju
     */
    rr(d) {
      if (!d.stop_loss || !d.take_profit) return null;
      const risks = Math.abs(d.ieejas_cena - d.stop_loss);
      if (risks === 0) return null;
      return tiriet(Math.abs(d.take_profit - d.ieejas_cena) / risks);
    },

    /**
     * Formulas teksts ar konkrētiem skaitļiem (rāda darījuma formā un skatā).
     * @returns {string|null}
     */
    plFormula(d, punktaVertiba = 1) {
      if (d.izejas_cena === null || d.izejas_cena === undefined) return null;
      const [a, b] = d.virziens === "pardosana" ? [d.ieejas_cena, d.izejas_cena] : [d.izejas_cena, d.ieejas_cena];
      return `(${TL.cena(a)} - ${TL.cena(b)}) × ${TL.apjoms(punktaVertiba)} × ${TL.apjoms(d.apjoms)} - ${TL.skaitlis(d.komisija || 0)}`;
    },

    /**
     * Kopējie rādītāji (2.1.4. papildus rādītāji). Atvērtie darījumi netiek iekļauti.
     * @param {Array} darijumi ar aizpildītu lauku pl
     * @returns {object|null} null, ja nav neviena slēgta darījuma ("Nav datu")
     */
    kopsavilkums(darijumi) {
      const slegti = darijumi.filter((d) => d.pl !== null && d.pl !== undefined);
      const atverti = darijumi.length - slegti.length;
      if (slegti.length === 0) return { slegti: 0, atverti, navDatu: true };

      const uzvaras = slegti.filter((d) => d.pl > 0);
      const zaudejumi = slegti.filter((d) => d.pl < 0);
      const arRR = slegti.filter((d) => d.rr !== null && d.rr !== undefined);
      const summa = (s) => s.reduce((a, d) => a + d.pl, 0);

      return {
        navDatu: false,
        slegti: slegti.length,
        atverti,
        kopa: tiriet(summa(slegti)),
        uzvaras: uzvaras.length,
        zaudejumi: zaudejumi.length,
        nulle: slegti.length - uzvaras.length - zaudejumi.length,
        winRate: (uzvaras.length / slegti.length) * 100, // formula (3)
        vidPelna: uzvaras.length ? summa(uzvaras) / uzvaras.length : null,
        vidZaudejumi: zaudejumi.length ? summa(zaudejumi) / zaudejumi.length : null,
        vidRR: arRR.length ? arRR.reduce((a, d) => a + d.rr, 0) / arRR.length : null,
        rrSkaits: arRR.length,
      };
    },

    /**
     * Uzkrātā P&L līkne pa dienām (pēc izejas datuma Rīgas laikā).
     * @returns {Array<{diena:string, laiks:string, pl:number, uzkrats:number}>}
     */
    uzkratais(darijumi) {
      const slegti = darijumi
        .filter((d) => d.pl !== null && d.pl !== undefined)
        .sort((a, b) => new Date(a.izejas_laiks) - new Date(b.izejas_laiks));
      const dienas = new Map();
      for (const d of slegti) {
        const atslega = TL.laiks.dienasAtslega(d.izejas_laiks);
        const ieraksts = dienas.get(atslega) || { diena: atslega, laiks: d.izejas_laiks, pl: 0 };
        ieraksts.pl += d.pl;
        dienas.set(atslega, ieraksts);
      }
      let uzkrats = 0;
      return [...dienas.values()].map((x) => {
        uzkrats += x.pl;
        return { ...x, pl: tiriet(x.pl), uzkrats: tiriet(uzkrats) };
      });
    },

    /**
     * P&L un skaits pa grupām (stratēģijām vai instrumentiem), sakārtots pēc P&L.
     * @param {Array} darijumi
     * @param {(d:object)=>string} nosaukums funkcija, kas atgriež grupas nosaukumu
     */
    pecGrupam(darijumi, nosaukums) {
      const grupas = new Map();
      for (const d of darijumi) {
        if (d.pl === null || d.pl === undefined) continue;
        const n = nosaukums(d);
        const g = grupas.get(n) || { nosaukums: n, pl: 0, skaits: 0, uzvaras: 0 };
        g.pl += d.pl;
        g.skaits++;
        if (d.pl > 0) g.uzvaras++;
        grupas.set(n, g);
      }
      return [...grupas.values()]
        .map((g) => ({ ...g, pl: tiriet(g.pl), winRate: (g.uzvaras / g.skaits) * 100 }))
        .sort((a, b) => b.pl - a.pl);
    },
  };
})();
