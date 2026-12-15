/**
 * TradeLog - kopējās funkcijas, ko izmanto visas lapas.
 *
 * - datu formatēšana (VAL-02, VAL-03) un laika josla Europe/Riga (SPE-03);
 * - teksta drošā izvade (DRS-06 analogs klienta pusē);
 * - lapas izkārtojums: galvene, sānu izvēlne, paziņojumi (DIZ-01, DIZ-05);
 * - apstiprinājuma dialogs (LIE-06) un lauku kļūdu attēlošana (VAL-04, DIZ-06).
 *
 * PHP versijā galvene un izvēlne tiks ģenerēta serverī (includes/galvene.php),
 * bet formatēšanas un dialogu funkcijas paliks šeit.
 */
(function () {
  "use strict";

  const TL = (window.TL = window.TL || {});
  TL.lapas = TL.lapas || {};

  /* ---------- Saknes ceļš (lai saites strādā no jebkuras mapes) ---------- */

  const skripts = document.currentScript;
  TL.sakne = skripts ? skripts.src.replace(/assets\/js\/kopejais\.js(\?.*)?$/, "") : "./";

  /** Izveido pilnu saiti relatīvi pret lietotnes sakni. */
  TL.saite = function (cels) {
    return TL.sakne + cels;
  };

  /* ---------- Kļūda, ko var parādīt lietotājam ---------- */

  /**
   * Kļūda ar lietotājam saprotamu tekstu un (pēc izvēles) lauka nosaukumu.
   * @param {string} teksts
   * @param {string} [lauks]
   */
  TL.Kluda = class extends Error {
    constructor(teksts, lauks) {
      super(teksts);
      this.lauks = lauks || null;
    }
  };

  /* ---------- Drošā izvade ---------- */

  /**
   * Aizstāj HTML speciālās rakstzīmes (līdzīgi kā PHP htmlspecialchars()).
   * @param {*} vertiba
   * @returns {string}
   */
  TL.esc = function (vertiba) {
    if (vertiba === null || vertiba === undefined) return "";
    return String(vertiba)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  /* ---------- Laiks un laika josla ---------- */

  const LAIKA_JOSLA = "Europe/Riga";
  const dalasFormats = new Intl.DateTimeFormat("en-GB", {
    timeZone: LAIKA_JOSLA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  /**
   * Sadala laika momentu Rīgas laika daļās.
   * @param {Date|string|number} laiks
   * @returns {{g:number,m:number,d:number,h:number,min:number,s:number,nedelasDiena:number}}
   */
  function rigasDalas(laiks) {
    const datums = laiks instanceof Date ? laiks : new Date(laiks);
    const p = {};
    for (const x of dalasFormats.formatToParts(datums)) p[x.type] = x.value;
    const g = +p.year, m = +p.month, d = +p.day;
    return {
      g, m, d,
      h: +p.hour, min: +p.minute, s: +p.second,
      nedelasDiena: new Date(Date.UTC(g, m - 1, d)).getUTCDay(), // 0 = svētdiena
    };
  }

  /**
   * Pārvērš Rīgas vietējo laiku par Date objektu (UTC moments).
   * @returns {Date}
   */
  function rigaUzDate(g, m, d, h = 0, min = 0, s = 0) {
    const merkis = Date.UTC(g, m - 1, d, h, min, s);
    let minejums = merkis;
    for (let i = 0; i < 3; i++) {
      const p = rigasDalas(new Date(minejums));
      const ka = Date.UTC(p.g, p.m - 1, p.d, p.h, p.min, p.s);
      const starpiba = ka - merkis;
      if (starpiba === 0) break;
      minejums -= starpiba;
    }
    return new Date(minejums);
  }

  const div = (n) => String(n).padStart(2, "0");

  TL.laiks = {
    rigasDalas,
    rigaUzDate,

    /** dd.mm.gggg. (VAL-02) */
    datums(laiks) {
      if (!laiks) return "";
      const p = rigasDalas(laiks);
      return `${div(p.d)}.${div(p.m)}.${p.g}.`;
    },
    /** hh:mm, 24 h formātā (VAL-02) */
    laiks(laiks) {
      if (!laiks) return "";
      const p = rigasDalas(laiks);
      return `${div(p.h)}:${div(p.min)}`;
    },
    /** dd.mm.gggg. hh:mm */
    datumsLaiks(laiks) {
      if (!laiks) return "";
      return `${TL.laiks.datums(laiks)} ${TL.laiks.laiks(laiks)}`;
    },
    /** Datums ievades laukam bez beigu punkta: dd.mm.gggg */
    datumsLaukam(laiks) {
      if (!laiks) return "";
      const p = rigasDalas(laiks);
      return `${div(p.d)}.${div(p.m)}.${p.g}`;
    },
    /** Rīgas kalendārā datuma atslēga grupēšanai: gggg-mm-dd */
    dienasAtslega(laiks) {
      const p = rigasDalas(laiks);
      return `${p.g}-${div(p.m)}-${div(p.d)}`;
    },

    /**
     * Nolasa datumu (dd.mm.gggg vai gggg-mm-dd) un laiku (hh:mm vai hh:mm:ss) Rīgas laikā.
     * @returns {Date|null} null, ja abi tukši; Invalid Date, ja formāts nav pareizs
     */
    nolasit(datumsTeksts, laiksTeksts) {
      const dt = (datumsTeksts || "").trim();
      const lt = (laiksTeksts || "").trim();
      if (!dt && !lt) return null;
      const nederigs = new Date(NaN);
      let g, m, d;
      let a = dt.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/);
      if (a) { d = +a[1]; m = +a[2]; g = +a[3]; }
      else {
        a = dt.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (!a) return nederigs;
        g = +a[1]; m = +a[2]; d = +a[3];
      }
      const b = lt.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (!b) return nederigs;
      const h = +b[1], min = +b[2], s = b[3] ? +b[3] : 0;
      if (m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || min > 59 || s > 59) return nederigs;
      const parbaude = new Date(Date.UTC(g, m - 1, d));
      if (parbaude.getUTCMonth() !== m - 1) return nederigs; // piem., 31.02.
      return rigaUzDate(g, m, d, h, min, s);
    },

    /**
     * Perioda sākums un beigas Rīgas laikā.
     * @param {"sodien"|"nedela"|"menesis"|"gads"|"viss"} periods
     * @returns {{no: Date|null, lidz: Date|null}}
     */
    periods(periods) {
      const t = rigasDalas(new Date());
      switch (periods) {
        case "sodien":
          return { no: rigaUzDate(t.g, t.m, t.d), lidz: null };
        case "nedela": {
          const atpakal = (t.nedelasDiena + 6) % 7; // pirmdiena = 0
          const pirmdiena = new Date(Date.UTC(t.g, t.m - 1, t.d - atpakal));
          return {
            no: rigaUzDate(pirmdiena.getUTCFullYear(), pirmdiena.getUTCMonth() + 1, pirmdiena.getUTCDate()),
            lidz: null,
          };
        }
        case "menesis":
          return { no: rigaUzDate(t.g, t.m, 1), lidz: null };
        case "gads":
          return { no: rigaUzDate(t.g, 1, 1), lidz: null };
        default:
          return { no: null, lidz: null };
      }
    },
  };

  /* ---------- Skaitļu formatēšana (VAL-03: 1 234,56) ---------- */

  /**
   * Formatē skaitli ar atstarpi tūkstošiem un komatu decimāldaļai.
   * @param {number} n
   * @param {number} [min=2] minimālais zīmju skaits aiz komata
   * @param {number} [max=min] maksimālais zīmju skaits aiz komata
   */
  TL.skaitlis = function (n, min = 2, max = min) {
    if (n === null || n === undefined || !isFinite(n)) return "-";
    let teksts = Math.abs(n).toFixed(max);
    if (max > min) {
      teksts = teksts.replace(/0+$/, "");
      const dala = teksts.split(".")[1] || "";
      if (dala.length < min) teksts = Math.abs(n).toFixed(min);
      teksts = teksts.replace(/\.$/, "");
    }
    let [vesela, dala] = teksts.split(".");
    vesela = vesela.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    const irNulle = /^[0.]+$/.test(teksts);
    return (n < 0 && !irNulle ? "-" : "") + vesela + (dala ? "," + dala : "");
  };

  /** Cena: vismaz 2, līdz 8 zīmēm aiz komata (SPE-01). */
  TL.cena = function (n) {
    return TL.skaitlis(n, 2, 8);
  };

  /** Apjoms: bez liekām nullēm, līdz 8 zīmēm. */
  TL.apjoms = function (n) {
    return TL.skaitlis(n, 0, 8);
  };

  /**
   * Peļņa vai zaudējumi ar zīmi un valūtu (DIZ-04), noapaļoti līdz 2 zīmēm (SPE-02).
   * @returns {string} HTML ar krāsas klasi
   */
  TL.plHtml = function (n, valuta) {
    if (n === null || n === undefined || !isFinite(n)) return '<span class="blavs">-</span>';
    const noapalots = Math.round(n * 100) / 100;
    const klase = noapalots > 0 ? "pelna" : noapalots < 0 ? "zaudejumi" : "";
    const zime = noapalots > 0 ? "+" : "";
    return `<span class="skaitlis ${klase}">${zime}${TL.skaitlis(noapalots)}${valuta ? " " + TL.esc(valuta) : ""}</span>`;
  };

  /** Teksta versija (CSV, grafiku rīkjoslas). */
  TL.plTeksts = function (n, valuta) {
    if (n === null || n === undefined || !isFinite(n)) return "-";
    const noapalots = Math.round(n * 100) / 100;
    return (noapalots > 0 ? "+" : "") + TL.skaitlis(noapalots) + (valuta ? " " + valuta : "");
  };

  /**
   * Nolasa skaitli, ko lietotājs ievadījis ar komatu vai punktu (SPE-05).
   * @returns {number|null} null, ja tukšs; NaN, ja nav skaitlis
   */
  TL.nolasitSkaitli = function (teksts) {
    if (teksts === null || teksts === undefined) return null;
    const t = String(teksts).trim().replace(/[\s ]/g, "");
    if (t === "") return null;
    const normalizets = t.replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(normalizets)) return NaN;
    return Number(normalizets);
  };

  /** Lietotāja lomas nosaukums. */
  TL.lomasNosaukums = function (loma) {
    return { tirgotajs: "Tirgotājs", mentors: "Mentors", administrators: "Administrators" }[loma] || loma;
  };

  /** Iniciāļi avataram. */
  TL.iniciali = function (vards) {
    return String(vards || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0].toUpperCase())
      .join("");
  };

  /** Nolasa URL parametru. */
  TL.parametrs = function (nosaukums) {
    return new URLSearchParams(location.search).get(nosaukums);
  };

  /* ---------- Paziņojumi (DIZ-05) ---------- */

  /**
   * Parāda paziņojumu lapas augšā.
   * @param {string} teksts
   * @param {"veiksme"|"bridinajums"|"kluda"} [veids="veiksme"]
   */
  TL.pazinojums = function (teksts, veids = "veiksme") {
    let vieta = document.getElementById("pazinojumi");
    if (!vieta) {
      vieta = document.createElement("div");
      vieta.id = "pazinojumi";
      vieta.className = "pazinojumu-vieta";
      const saturs = document.getElementById("saturs");
      if (saturs) saturs.before(vieta);
      else document.body.prepend(vieta);
    }
    const el = document.createElement("div");
    el.className = `pazinojums pazinojums-${veids}`;
    el.setAttribute("role", veids === "kluda" ? "alert" : "status");
    el.innerHTML = `<p>${TL.esc(teksts)}</p><button type="button" class="aizvert" aria-label="Aizvērt paziņojumu">×</button>`;
    el.querySelector(".aizvert").addEventListener("click", () => el.remove());
    vieta.replaceChildren(el);
    if (veids === "veiksme") {
      setTimeout(() => el.isConnected && el.remove(), 6000);
    }
    return el;
  };

  /** Saglabā paziņojumu, ko parādīt nākamajā lapā (pēc pāradresācijas). */
  TL.pazinotPec = function (teksts, veids = "veiksme") {
    try {
      sessionStorage.setItem("tl-pazinojums", JSON.stringify({ teksts, veids }));
    } catch (e) {
      /* sesijas krātuve nav pieejama - paziņojums netiks parādīts */
    }
  };

  function paraditSaglabatoPazinojumu() {
    try {
      const v = sessionStorage.getItem("tl-pazinojums");
      if (!v) return;
      sessionStorage.removeItem("tl-pazinojums");
      const { teksts, veids } = JSON.parse(v);
      TL.pazinojums(teksts, veids);
    } catch (e) {
      /* nav ko rādīt */
    }
  }

  /* ---------- Apstiprinājuma dialogs (LIE-06) ---------- */

  /**
   * Parāda apstiprinājuma dialogu.
   * @param {{virsraksts:string, teksts?:string, poga?:string, bistams?:boolean}} o
   * @returns {Promise<boolean>}
   */
  TL.apstiprinat = function (o) {
    return new Promise((atrisinat) => {
      const d = document.createElement("dialog");
      d.className = "dialogs";
      d.setAttribute("aria-labelledby", "dialoga-virsraksts");
      d.innerHTML = `
        <div class="dialoga-saturs">
          <h2 id="dialoga-virsraksts">${TL.esc(o.virsraksts)}</h2>
          ${o.teksts ? `<p>${TL.esc(o.teksts)}</p>` : ""}
        </div>
        <div class="dialoga-darbibas">
          <button type="button" class="poga" data-atbilde="ne">Atcelt</button>
          <button type="button" class="poga ${o.bistams ? "poga-bistama pilna" : "poga-galvena"}" data-atbilde="ja">${TL.esc(o.poga || "Apstiprināt")}</button>
        </div>`;
      document.body.append(d);
      let rezultats = false;
      d.addEventListener("click", (e) => {
        const p = e.target.closest("[data-atbilde]");
        if (p) {
          rezultats = p.dataset.atbilde === "ja";
          d.close();
        }
      });
      d.addEventListener("close", () => {
        d.remove();
        atrisinat(rezultats);
      });
      d.showModal();
      d.querySelector('[data-atbilde="ne"]').focus();
    });
  };

  /**
   * Atver dialogu ar formu. Formas iesniegšanu apstrādā izsaucējs.
   * @param {{virsraksts:string, saturs:string, poga:string, plats?:boolean,
   *          iesniegt:(forma:HTMLFormElement)=>Promise<boolean>|boolean}} o
   *        iesniegt atgriež true, ja dialogu var aizvērt
   */
  TL.formasDialogs = function (o) {
    const d = document.createElement("dialog");
    d.className = "dialogs" + (o.plats ? " plats" : "");
    d.innerHTML = `
      <form novalidate>
        <div class="dialoga-saturs">
          <h2>${TL.esc(o.virsraksts)}</h2>
          ${o.saturs}
        </div>
        <div class="dialoga-darbibas">
          <button type="button" class="poga" data-aizvert>Atcelt</button>
          <button type="submit" class="poga poga-galvena">${TL.esc(o.poga)}</button>
        </div>
      </form>`;
    document.body.append(d);
    const forma = d.querySelector("form");
    d.querySelector("[data-aizvert]").addEventListener("click", () => d.close());
    d.addEventListener("close", () => d.remove());
    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      try {
        if (await o.iesniegt(forma)) d.close();
      } catch (k) {
        TL.paraditKludu(k, forma);
      }
    });
    d.showModal();
    const pirmais = forma.querySelector("input, select, textarea");
    if (pirmais) pirmais.focus();
    return d;
  };

  /* ---------- Lauku kļūdas (VAL-04, DIZ-06) ---------- */

  TL.lauks = {
    /**
     * Parāda kļūdu pie lauka.
     * @param {HTMLElement} forma
     * @param {string} nosaukums lauka name vai data-lauks vērtība
     * @param {string} teksts
     */
    kluda(forma, nosaukums, teksts) {
      const konteiners =
        forma.querySelector(`[data-lauks="${nosaukums}"]`) ||
        (forma.querySelector(`[name="${nosaukums}"]`) || {}).closest?.(".lauks");
      if (!konteiners) {
        TL.pazinojums(teksts, "kluda");
        return;
      }
      konteiners.classList.add("ir-kluda");
      const id = "kluda-" + nosaukums;
      let p = konteiners.querySelector(".lauka-kluda");
      if (!p) {
        p = document.createElement("p");
        p.className = "lauka-kluda";
        p.id = id;
        konteiners.append(p);
      }
      p.textContent = teksts;
      konteiners.querySelectorAll("input, select, textarea").forEach((el) => {
        el.setAttribute("aria-invalid", "true");
        const esosais = (el.getAttribute("aria-describedby") || "").split(" ").filter(Boolean);
        if (!esosais.includes(id)) el.setAttribute("aria-describedby", [...esosais, id].join(" "));
      });
    },

    /** Noņem visas kļūdas formā. */
    notiritVisas(forma) {
      forma.querySelectorAll(".ir-kluda").forEach((k) => k.classList.remove("ir-kluda"));
      forma.querySelectorAll(".lauka-kluda").forEach((p) => p.remove());
      forma.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
        el.removeAttribute("aria-invalid");
        const palikusie = (el.getAttribute("aria-describedby") || "")
          .split(" ")
          .filter((x) => x && !x.startsWith("kluda-"));
        if (palikusie.length) el.setAttribute("aria-describedby", palikusie.join(" "));
        else el.removeAttribute("aria-describedby");
      });
    },

    /**
     * Parāda kļūdu objektu {lauks: teksts} un fokusē pirmo kļūdaino lauku.
     * @returns {boolean} true, ja bija kļūdas
     */
    paraditVisas(forma, kludas) {
      const atslegas = Object.keys(kludas);
      atslegas.forEach((k) => TL.lauks.kluda(forma, k, kludas[k]));
      if (atslegas.length) {
        const pirmais = forma.querySelector('[aria-invalid="true"]');
        if (pirmais) pirmais.focus();
        TL.pazinojums(
          atslegas.length === 1 ? "Formā ir 1 kļūda. Izlabo atzīmēto lauku." : `Formā ir ${atslegas.length} kļūdas. Izlabo atzīmētos laukus.`,
          "kluda"
        );
      }
      return atslegas.length > 0;
    },
  };

  /** Kad lietotājs labo lauku, tā kļūdas paziņojums pazūd. */
  function notiritLaukaKludu(e) {
    const konteiners = e.target.closest && e.target.closest(".ir-kluda");
    if (!konteiners) return;
    konteiners.classList.remove("ir-kluda");
    const p = konteiners.querySelector(".lauka-kluda");
    if (p) p.remove();
    konteiners.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute("aria-invalid"));
  }
  // Uztveršanas fāzē, lai notīrīšana notiktu pirms lapas apstrādātājiem, kas var parādīt jaunu kļūdu
  document.addEventListener("input", notiritLaukaKludu, true);
  document.addEventListener("change", notiritLaukaKludu, true);

  /** Parāda kļūdu no datu slāņa: pie lauka, ja tas norādīts, citādi paziņojumā. */
  TL.paraditKludu = function (k, forma) {
    if (k instanceof TL.Kluda) {
      if (k.lauks && forma) TL.lauks.kluda(forma, k.lauks, k.message);
      else TL.pazinojums(k.message, "kluda");
    } else {
      console.error(k);
      TL.pazinojums("Neizdevās izpildīt darbību. Mēģini vēlreiz.", "kluda");
    }
  };

  /** Rakstzīmju skaitītājs teksta laukam. */
  TL.skaititajs = function (lauks, max) {
    const s = document.createElement("span");
    s.className = "skaititajs";
    s.setAttribute("aria-live", "polite");
    const atjaunot = () => {
      const n = lauks.value.length;
      s.textContent = `${n} / ${max}`;
      s.classList.toggle("parsniegts", n > max);
    };
    lauks.addEventListener("input", atjaunot);
    lauks.after(s);
    atjaunot();
  };

  /** Lejupielādē teksta failu (CSV eksportam). */
  TL.lejupieladet = function (faila_nosaukums, saturs, tips = "text/csv;charset=utf-8") {
    const blob = new Blob(["﻿" + saturs], { type: tips }); // BOM, lai Excel pareizi rāda ā, ē, ī
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = faila_nosaukums;
    document.body.append(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 0);
  };

  /* ---------- Ikonas (vienkārši SVG, bez ārējām bibliotēkām) ---------- */

  const ik = (d) =>
    `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  TL.ikonas = {
    panelis: ik('<path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 14 4-4 3 3 5-6"/>'),
    darijumi: ik('<path d="M8 6h12"/><path d="M8 12h12"/><path d="M8 18h12"/><path d="M4 6h.01"/><path d="M4 12h.01"/><path d="M4 18h.01"/>'),
    jauns: ik('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    imports: ik('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>'),
    strategijas: ik('<path d="M4 7h10"/><path d="M4 17h6"/><circle cx="17" cy="7" r="3"/><circle cx="13" cy="17" r="3"/>'),
    mentori: ik('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5c1.8.8 3 2.9 3 5.5"/>'),
    konts: ik('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'),
    lietotaji: ik('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M17 11v6"/><path d="M14 14h6"/>'),
    klasifikatori: ik('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    iestatijumi: ik('<path d="M4 6h9"/><path d="M17 6h3"/><circle cx="15" cy="6" r="2"/><path d="M4 12h3"/><path d="M11 12h9"/><circle cx="9" cy="12" r="2"/><path d="M4 18h11"/><path d="M19 18h1"/><circle cx="17" cy="18" r="2"/>'),
    rezerves: ik('<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>'),
    zurnals: ik('<path d="M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>'),
    izvelne: ik('<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>'),
    iziet: ik('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>'),
    atpakal: ik('<path d="m15 18-6-6 6-6"/>'),
    labot: ik('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    dzest: ik('<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>'),
    lejupielade: ik('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>'),
  };

  TL.logoSvg = `<svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#1d2733" stroke="#405066"/>
      <path d="M9 22V12M16 24V8M23 20v-6" stroke="#8fa8ff" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M7 17h4M14 13h4M21 17h4" stroke="#e6ebf2" stroke-width="2" stroke-linecap="round"/>
    </svg>`;

  /* ---------- Izvēlnes katrai lomai ---------- */

  const IZVELNES = {
    tirgotajs: [
      { id: "panelis", teksts: "Panelis", saite: "tirgotajs/panelis.html", ikona: "panelis" },
      { id: "darijumi", teksts: "Darījumi", saite: "tirgotajs/darijumi.html", ikona: "darijumi" },
      { id: "darijums-forma", teksts: "Jauns darījums", saite: "tirgotajs/darijums-forma.html", ikona: "jauns" },
      { id: "imports", teksts: "Imports no CSV", saite: "tirgotajs/imports.html", ikona: "imports" },
      { id: "strategijas", teksts: "Stratēģijas", saite: "tirgotajs/strategijas.html", ikona: "strategijas" },
      { id: "mentori", teksts: "Mentora piekļuve", saite: "tirgotajs/mentori.html", ikona: "mentori" },
      { id: "konts", teksts: "Mans konts", saite: "konts.html", ikona: "konts" },
    ],
    mentors: [
      { id: "tirgotaji", teksts: "Mani tirgotāji", saite: "mentors/tirgotaji.html", ikona: "mentori" },
      { id: "konts", teksts: "Mans konts", saite: "konts.html", ikona: "konts" },
    ],
    administrators: [
      { id: "lietotaji", teksts: "Lietotāji", saite: "admin/lietotaji.html", ikona: "lietotaji" },
      { id: "klasifikatori", teksts: "Klasifikatori", saite: "admin/klasifikatori.html", ikona: "klasifikatori" },
      { id: "iestatijumi", teksts: "Iestatījumi", saite: "admin/iestatijumi.html", ikona: "iestatijumi" },
      { id: "rezerves-kopijas", teksts: "Rezerves kopijas", saite: "admin/rezerves-kopijas.html", ikona: "rezerves" },
      { id: "zurnals", teksts: "Darbību žurnāls", saite: "admin/zurnals.html", ikona: "zurnals" },
      { id: "konts", teksts: "Mans konts", saite: "konts.html", ikona: "konts" },
    ],
  };

  /** Lomas sākumlapa (2.1.1.: pēc pieslēgšanās atver lomas sākumlapu). */
  TL.sakumlapa = function (loma) {
    return TL.saite(
      { tirgotajs: "tirgotajs/panelis.html", mentors: "mentors/tirgotaji.html", administrators: "admin/lietotaji.html" }[loma] ||
        "index.html"
    );
  };

  /**
   * Ievieto galveni un sānu izvēlni (DIZ-01).
   * @param {object} lietotajs
   * @param {string} aktivaLapa
   * @param {string} [izvelnesId] kuru izvēlnes punktu iezīmēt
   */
  function izveidotIzkartojumu(lietotajs, aktivaLapa, izvelnesId) {
    document.body.classList.add("ar-izkartojumu");
    const punkti = IZVELNES[lietotajs.loma] || [];
    const aktivais = izvelnesId || aktivaLapa;

    const galvene = document.createElement("header");
    galvene.className = "galvene";
    galvene.innerHTML = `
      <button type="button" class="poga poga-klusa poga-ikona izvelnes-poga" aria-expanded="false" aria-controls="izvelne" aria-label="Atvērt izvēlni">${TL.ikonas.izvelne}</button>
      <a class="logo" href="${TL.sakumlapa(lietotajs.loma)}">${TL.logoSvg}<span>TradeLog</span></a>
      <div class="galvene-labaja">
        ${
          lietotajs.loma === "tirgotajs"
            ? `<a class="poga poga-galvena jauns-darijums" href="${TL.saite("tirgotajs/darijums-forma.html")}" aria-label="Jauns darījums">${TL.ikonas.jauns}<span class="teksts">Jauns darījums</span></a>`
            : ""
        }
        <div class="lietotajs-info">
          <span class="vards">${TL.esc(lietotajs.vards)}</span>
          <span class="loma">${TL.esc(TL.lomasNosaukums(lietotajs.loma))}</span>
        </div>
        <button type="button" class="poga poga-maza" data-iziet>${TL.ikonas.iziet}<span>Iziet</span></button>
      </div>`;

    const izvelne = document.createElement("nav");
    izvelne.className = "izvelne";
    izvelne.id = "izvelne";
    izvelne.setAttribute("aria-label", "Galvenā izvēlne");
    izvelne.innerHTML = `
      <ul>
        ${punkti
          .map(
            (p) => `<li><a href="${TL.saite(p.saite)}"${p.id === aktivais ? ' aria-current="page"' : ""}>${TL.ikonas[p.ikona]}<span>${TL.esc(p.teksts)}</span></a></li>`
          )
          .join("")}
      </ul>
      <div class="prototipa-josla">
        Prototips ar testa datiem. Izmaiņas glabājas tikai šajā pārlūkā.
        <button type="button" class="poga poga-maza" data-atiestatit>Atiestatīt testa datus</button>
      </div>`;

    const parlekt = document.createElement("a");
    parlekt.className = "pariet-uz-saturu";
    parlekt.href = "#saturs";
    parlekt.textContent = "Pāriet uz saturu";

    const saturs = document.getElementById("saturs");
    document.body.prepend(parlekt, galvene, izvelne);
    if (saturs) saturs.tabIndex = -1;

    // Izvēlne telefonā un planšetē (RES-02)
    const poga = galvene.querySelector(".izvelnes-poga");
    let aizsegs = null;
    const aizvert = () => {
      document.body.classList.remove("izvelne-atverta");
      poga.setAttribute("aria-expanded", "false");
      poga.setAttribute("aria-label", "Atvērt izvēlni");
      if (aizsegs) {
        aizsegs.remove();
        aizsegs = null;
      }
    };
    poga.addEventListener("click", () => {
      const atverta = document.body.classList.toggle("izvelne-atverta");
      poga.setAttribute("aria-expanded", String(atverta));
      poga.setAttribute("aria-label", atverta ? "Aizvērt izvēlni" : "Atvērt izvēlni");
      if (atverta) {
        aizsegs = document.createElement("div");
        aizsegs.className = "izvelnes-aizsegs";
        aizsegs.addEventListener("click", aizvert);
        document.body.append(aizsegs);
        izvelne.querySelector("a").focus();
      } else aizvert();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.body.classList.contains("izvelne-atverta")) {
        aizvert();
        poga.focus();
      }
    });

    galvene.querySelector("[data-iziet]").addEventListener("click", async () => {
      await TL.dati.sesija.iziet();
      location.href = TL.saite("index.html");
    });
    izvelne.querySelector("[data-atiestatit]").addEventListener("click", async () => {
      const ja = await TL.apstiprinat({
        virsraksts: "Atiestatīt testa datus?",
        teksts: "Visi šajā pārlūkā veiktie ieraksti tiks aizstāti ar sākotnējiem testa datiem.",
        poga: "Atiestatīt",
        bistams: true,
      });
      if (ja) {
        TL.dati.atiestatit();
        TL.pazinotPec("Testa dati atiestatīti.");
        location.reload();
      }
    });
  }

  /* ---------- Faila izvēles lauks latviski (VAL-01) ---------- */

  /**
   * Aizstāj pārlūka angļu valodas pogu "Choose File" ar latvisku pogu.
   * Pats input paliek lapā (paslēpts), tāpēc forma un tastatūras vadība strādā kā parasti.
   */
  TL.failaLauki = function (sakne = document) {
    sakne.querySelectorAll('input[type="file"]:not([data-gatavs])').forEach((ievade) => {
      ievade.dataset.gatavs = "1";
      const ietvars = document.createElement("div");
      ietvars.className = "faila-izvele";
      ievade.before(ietvars);
      ievade.classList.add("slepts");
      const poga = document.createElement("label");
      poga.className = "poga";
      poga.htmlFor = ievade.id;
      poga.textContent = "Izvēlēties failu";
      poga.setAttribute("aria-hidden", "true");
      const nosaukums = document.createElement("span");
      nosaukums.className = "faila-nosaukums blavs";
      const atjaunot = () => {
        nosaukums.textContent = ievade.files && ievade.files[0] ? ievade.files[0].name : "Fails nav izvēlēts";
      };
      ietvars.append(ievade, poga, nosaukums);
      ievade.addEventListener("change", atjaunot);
      if (ievade.form) ievade.form.addEventListener("reset", () => setTimeout(atjaunot, 0));
      ievade.atjaunotNosaukumu = atjaunot;
      atjaunot();
    });
  };

  /* ---------- Lapas palaišana ---------- */

  /**
   * Katrā lapā body elementam ir:
   *   data-lapa  - lapas identifikators (funkcija TL.lapas[...]);
   *   data-loma  - kurai lomai lapa pieejama ("publiska", ja visiem);
   *   data-izvelne (pēc izvēles) - kuru izvēlnes punktu iezīmēt.
   * Prototipā lomu pārbauda pārlūkā. PHP versijā TO OBLIGĀTI DARA SERVERIS (DRS-02).
   */
  async function palaist() {
    const lapa = document.body.dataset.lapa;
    const lomas = (document.body.dataset.loma || "publiska").split(" ");

    if (!lomas.includes("publiska")) {
      const lietotajs = await TL.dati.sesija.pasreizejais();
      if (!lietotajs) {
        TL.pazinotPec("Lūdzu, pieslēdzies, lai turpinātu.", "bridinajums");
        location.replace(TL.saite("index.html"));
        return;
      }
      if (!lomas.includes("visi") && !lomas.includes(lietotajs.loma)) {
        location.replace(TL.saite("kluda.html?kods=403"));
        return;
      }
      TL.lietotajs = lietotajs;
      izveidotIzkartojumu(lietotajs, lapa, document.body.dataset.izvelne);
    }

    paraditSaglabatoPazinojumu();
    TL.failaLauki();

    const fn = TL.lapas[lapa];
    if (fn) {
      try {
        await fn();
      } catch (k) {
        TL.paraditKludu(k);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", palaist);
})();
