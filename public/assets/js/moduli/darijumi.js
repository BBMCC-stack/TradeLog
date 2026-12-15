/**
 * TradeLog - darījumu pārvaldības modulis (2.1.2., 2.1.3.).
 *
 * Satur:
 *  - filtru joslu (izmanto arī pārskati un mentora skats);
 *  - darījumu tabulu (datorā tabula, telefonā kartītes - RES-04);
 *  - darījumu saraksta, ievades/labošanas un skata lapas;
 *  - CSV eksportu (2.1.5., DAP-04).
 */
(function () {
  "use strict";

  const TL = window.TL;

  /* ======================================================================
   * Palīgfunkcijas darbam ar vārdnīcām
   * ==================================================================== */

  /** Izveido ātrās meklēšanas kartes no vārdnīcām. */
  TL.kartes = function (v) {
    return {
      instr: new Map(v.instrumenti.map((i) => [i.id, i])),
      strat: new Map(v.strategijas.map((s) => [s.id, s])),
      emoc: new Map(v.emocijas.map((e) => [e.id, e])),
    };
  };

  TL.virzienaZetons = function (virziens) {
    return virziens === "pardosana"
      ? '<span class="zetons zetons-pardosana">Pārdošana</span>'
      : '<span class="zetons zetons-pirkums">Pirkšana</span>';
  };

  const rezultats = (d) => (d.pl === null ? "atverts" : d.pl > 0 ? "pelna" : d.pl < 0 ? "zaudejumi" : "nulle");

  /* ======================================================================
   * Filtru josla (2.1.5. ieejas dati)
   * ==================================================================== */

  const FILTRU_ATSLEGA = "tl-filtri";

  /**
   * Izveido filtru joslu.
   * @param {HTMLElement} konteiners
   * @param {{instrumenti:Array, strategijas:Array}} saraksti - tikai tie, kas jārāda
   * @param {{meklet?:boolean, mainits:(filtri:object)=>void}} o
   * @returns {{filtri:()=>object}}
   */
  TL.filtruJosla = function (konteiners, saraksti, o) {
    let saglabatie = {};
    try {
      saglabatie = JSON.parse(sessionStorage.getItem(FILTRU_ATSLEGA) || "{}");
    } catch (e) {
      saglabatie = {};
    }

    const periodi = [
      ["sodien", "Šodien"],
      ["nedela", "Šī nedēļa"],
      ["menesis", "Šis mēnesis"],
      ["gads", "Šis gads"],
      ["viss", "Viss"],
      ["intervals", "Intervāls"],
    ];
    const izv = saglabatie.periods || "viss";

    konteiners.innerHTML = `
      <fieldset class="lauks periods">
        <legend>Periods</legend>
        <div class="segmenti" role="radiogroup">
          ${periodi
            .map(
              ([v, t]) =>
                `<label><input type="radio" name="periods" value="${v}"${v === izv ? " checked" : ""}>${t}</label>`
            )
            .join("")}
        </div>
      </fieldset>
      <div class="intervals" ${izv === "intervals" ? "" : "hidden"}>
        <div class="lauks">
          <label for="filtrs-no">No</label>
          <input id="filtrs-no" name="no" type="text" inputmode="numeric" placeholder="dd.mm.gggg" autocomplete="off" value="${TL.esc(saglabatie.no || "")}">
        </div>
        <div class="lauks">
          <label for="filtrs-lidz">Līdz</label>
          <input id="filtrs-lidz" name="lidz" type="text" inputmode="numeric" placeholder="dd.mm.gggg" autocomplete="off" value="${TL.esc(saglabatie.lidz || "")}">
        </div>
      </div>
      <div class="lauks">
        <label for="filtrs-instruments">Instruments</label>
        <select id="filtrs-instruments" name="instruments_id">
          <option value="">Visi instrumenti</option>
          ${saraksti.instrumenti.map((i) => `<option value="${i.id}">${TL.esc(i.nosaukums)}</option>`).join("")}
        </select>
      </div>
      <div class="lauks">
        <label for="filtrs-strategija">Stratēģija</label>
        <select id="filtrs-strategija" name="strategija_id">
          <option value="">Visas stratēģijas</option>
          ${saraksti.strategijas.map((s) => `<option value="${s.id}">${TL.esc(s.nosaukums)}</option>`).join("")}
        </select>
      </div>
      ${
        o.meklet
          ? `<div class="lauks">
              <label for="filtrs-meklet">Meklēt</label>
              <input id="filtrs-meklet" name="meklet" type="search" placeholder="Instruments vai piezīmes" value="${TL.esc(saglabatie.meklet || "")}">
            </div>`
          : ""
      }
      <button type="button" class="poga poga-klusa" data-notirit>Notīrīt filtrus</button>`;

    const forma = konteiners;
    const f = forma.elements;
    if (saglabatie.instruments_id) f.instruments_id.value = saglabatie.instruments_id;
    if (saglabatie.strategija_id) f.strategija_id.value = saglabatie.strategija_id;

    function nolasit() {
      TL.lauks.notiritVisas(forma);
      const periods = f.periods.value;
      let no = null, lidz = null;
      if (periods === "intervals") {
        const sak = f.no.value.trim(), beig = f.lidz.value.trim();
        if (sak) {
          no = TL.laiks.nolasit(sak, "00:00");
          if (isNaN(no)) return { kluda: ["no", "Ievadi sākuma datumu formātā dd.mm.gggg"] };
        }
        if (beig) {
          lidz = TL.laiks.nolasit(beig, "23:59:59");
          if (isNaN(lidz)) return { kluda: ["lidz", "Ievadi beigu datumu formātā dd.mm.gggg"] };
        }
        if (no && lidz && lidz < no) return { kluda: ["lidz", "Beigu datums nevar būt agrāks par sākuma datumu"] };
      } else {
        ({ no, lidz } = TL.laiks.periods(periods));
      }
      const rez = {
        periods,
        no,
        lidz,
        instruments_id: f.instruments_id.value ? Number(f.instruments_id.value) : null,
        strategija_id: f.strategija_id.value ? Number(f.strategija_id.value) : null,
        meklet: f.meklet ? f.meklet.value : "",
      };
      try {
        sessionStorage.setItem(
          FILTRU_ATSLEGA,
          JSON.stringify({ periods, no: f.no.value, lidz: f.lidz.value, instruments_id: f.instruments_id.value, strategija_id: f.strategija_id.value, meklet: rez.meklet })
        );
      } catch (e) {
        /* nav svarīgi */
      }
      return { filtri: rez };
    }

    function piemerot() {
      const r = nolasit();
      if (r.kluda) {
        TL.lauks.kluda(forma, r.kluda[0], r.kluda[1]); // filtrs netiek piemērots (2.1.5.)
        return;
      }
      o.mainits(r.filtri);
    }

    forma.addEventListener("change", (e) => {
      if (e.target.name === "periods") {
        forma.querySelector(".intervals").hidden = f.periods.value !== "intervals";
        if (f.periods.value === "intervals" && !f.no.value) {
          f.no.focus();
          return;
        }
      }
      if (e.target.name === "meklet") return;
      piemerot();
    });
    let taimeris;
    if (f.meklet) {
      f.meklet.addEventListener("input", () => {
        clearTimeout(taimeris);
        taimeris = setTimeout(piemerot, 250);
      });
    }
    forma.addEventListener("submit", (e) => {
      e.preventDefault();
      piemerot();
    });
    forma.querySelector("[data-notirit]").addEventListener("click", () => {
      forma.querySelector('input[value="viss"]').checked = true;
      forma.querySelector(".intervals").hidden = true;
      f.no.value = "";
      f.lidz.value = "";
      f.instruments_id.value = "";
      f.strategija_id.value = "";
      if (f.meklet) f.meklet.value = "";
      piemerot();
    });

    return {
      sakotnejie() {
        const r = nolasit();
        return r.filtri || { periods: "viss", no: null, lidz: null };
      },
    };
  };

  /** Perioda apraksts virsrakstam. */
  TL.periodaTeksts = function (f) {
    const n = { sodien: "Šodien", nedela: "Šī nedēļa", menesis: "Šis mēnesis", gads: "Šis gads", viss: "Visi darījumi" }[f.periods];
    if (n) return n;
    if (f.no && f.lidz) return `${TL.laiks.datums(f.no)} - ${TL.laiks.datums(f.lidz)}`;
    if (f.no) return `No ${TL.laiks.datums(f.no)}`;
    if (f.lidz) return `Līdz ${TL.laiks.datums(f.lidz)}`;
    return "Visi darījumi";
  };

  /* ======================================================================
   * Darījumu tabula
   * ==================================================================== */

  /**
   * @param {HTMLElement} konteiners
   * @param {Array} darijumi
   * @param {object} v vārdnīcas
   * @param {{valuta:string, saite:(d)=>string, isa?:boolean, darbibas?:boolean, lapa?:number,
   *          dzests?:()=>void}} o
   */
  TL.darijumuTabula = function (konteiners, darijumi, v, o) {
    const k = TL.kartes(v);
    const LAPAS_IZMERS = 50;
    let radit = o.lapa || LAPAS_IZMERS;

    function zimet() {
      const redzami = o.isa ? darijumi : darijumi.slice(0, radit);
      const rindas = redzami
        .map((d) => {
          const i = k.instr.get(d.instruments_id) || { nosaukums: "?" };
          const s = k.strat.get(d.strategija_id) || { nosaukums: "-" };
          const saite = o.saite(d);
          const ieeja = `<a class="rindas-saite" href="${saite}">${TL.laiks.datums(d.ieejas_laiks)} <span class="blavs">${TL.laiks.laiks(d.ieejas_laiks)}</span></a>`;
          const pl = d.pl === null ? '<span class="zetons zetons-atverts">Atvērts</span>' : TL.plHtml(d.pl, o.valuta);
          if (o.isa) {
            return `<tr data-rezultats="${rezultats(d)}">
              <td data-nosaukums="Ieeja">${ieeja}</td>
              <td data-nosaukums="Instruments">${TL.esc(i.nosaukums)}</td>
              <td data-nosaukums="Virziens">${TL.virzienaZetons(d.virziens)}</td>
              <td data-nosaukums="Stratēģija">${TL.esc(s.nosaukums)}</td>
              <td data-nosaukums="P&amp;L" class="sk">${pl}</td>
            </tr>`;
          }
          return `<tr data-rezultats="${rezultats(d)}">
            <td data-nosaukums="Ieeja">${ieeja}</td>
            <td data-nosaukums="Instruments">${TL.esc(i.nosaukums)}</td>
            <td data-nosaukums="Virziens">${TL.virzienaZetons(d.virziens)}</td>
            <td data-nosaukums="Apjoms" class="sk">${TL.apjoms(d.apjoms)}</td>
            <td data-nosaukums="Ieejas cena" class="sk">${TL.cena(d.ieejas_cena)}</td>
            <td data-nosaukums="Izejas cena" class="sk">${d.izejas_cena === null ? '<span class="blavs">-</span>' : TL.cena(d.izejas_cena)}</td>
            <td data-nosaukums="Stratēģija" class="strategijas-kol">${TL.esc(s.nosaukums)}</td>
            <td data-nosaukums="RR" class="sk">${d.rr === null ? '<span class="blavs">-</span>' : TL.skaitlis(d.rr)}</td>
            <td data-nosaukums="P&amp;L" class="sk">${pl}</td>
            ${
              o.darbibas
                ? `<td class="darb">
                    <a class="poga poga-klusa poga-maza" href="${TL.saite("tirgotajs/darijums-forma.html?id=" + d.id)}" aria-label="Labot darījumu ${TL.esc(i.nosaukums)} ${TL.laiks.datumsLaiks(d.ieejas_laiks)}">${TL.ikonas.labot}<span>Labot</span></a>
                    <button type="button" class="poga poga-klusa poga-maza" data-dzest="${d.id}" aria-label="Dzēst darījumu ${TL.esc(i.nosaukums)} ${TL.laiks.datumsLaiks(d.ieejas_laiks)}">${TL.ikonas.dzest}<span>Dzēst</span></button>
                  </td>`
                : ""
            }
          </tr>`;
        })
        .join("");

      const galva = o.isa
        ? `<th scope="col">Ieeja</th><th scope="col">Instruments</th><th scope="col">Virziens</th><th scope="col">Stratēģija</th><th scope="col" class="sk">P&amp;L</th>`
        : `<th scope="col">Ieeja</th><th scope="col">Instruments</th><th scope="col">Virziens</th><th scope="col" class="sk">Apjoms</th>
           <th scope="col" class="sk">Ieejas cena</th><th scope="col" class="sk">Izejas cena</th><th scope="col">Stratēģija</th>
           <th scope="col" class="sk">RR</th><th scope="col" class="sk">P&amp;L</th>${o.darbibas ? '<th scope="col" class="darb"><span class="slepts">Darbības</span></th>' : ""}`;

      konteiners.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Darījumi, sakārtoti no jaunākā</caption>
            <thead><tr>${galva}</tr></thead>
            <tbody>${rindas}</tbody>
          </table>
        </div>
        ${
          !o.isa
            ? `<div class="tabulas-apaksa">
                <span>Rādīti ${redzami.length} no ${darijumi.length}</span>
                ${redzami.length < darijumi.length ? '<button type="button" class="poga" data-vel>Rādīt vēl</button>' : ""}
              </div>`
            : ""
        }`;

      const vel = konteiners.querySelector("[data-vel]");
      if (vel) {
        vel.addEventListener("click", () => {
          radit += LAPAS_IZMERS;
          zimet();
        });
      }
      konteiners.querySelectorAll("[data-dzest]").forEach((p) =>
        p.addEventListener("click", async () => {
          if (await TL.dzestDarijumu(Number(p.dataset.dzest))) {
            darijumi = darijumi.filter((d) => d.id !== Number(p.dataset.dzest));
            if (o.dzests) o.dzests(darijumi);
            else zimet();
          }
        })
      );
    }
    zimet();
  };

  /** Dzēš darījumu pēc apstiprinājuma (2.1.3.). */
  TL.dzestDarijumu = async function (id) {
    const ja = await TL.apstiprinat({
      virsraksts: "Vai tiešām dzēst šo darījumu?",
      teksts: "Kopā ar darījumu tiks dzēsts tā ekrānuzņēmums un komentāri. Šo darbību nevar atsaukt.",
      poga: "Dzēst darījumu",
      bistams: true,
    });
    if (!ja) return false;
    try {
      await TL.dati.darijumi.dzest(id);
      TL.pazinojums("Darījums dzēsts.");
      return true;
    } catch (k) {
      TL.paraditKludu(k);
      return false;
    }
  };

  /* ======================================================================
   * CSV eksports (semikols un komats, lai to pareizi atver Excel latviešu valodā)
   * ==================================================================== */

  TL.darijumuCsv = function (darijumi, v, faila_nosaukums) {
    const k = TL.kartes(v);
    const sk = (n) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
    const lauks = (x) => {
      const t = String(x === null || x === undefined ? "" : x);
      return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const dl = (iso) => (iso ? `${TL.laiks.datumsLaukam(iso)} ${TL.laiks.laiks(iso)}` : "");
    const galva = [
      "Instruments", "Virziens", "Ieejas laiks", "Ieejas cena", "Izejas laiks", "Izejas cena", "Apjoms",
      "Stop-loss", "Take-profit", "Komisija", "Stratēģija", "Emocionālais stāvoklis", "P&L", "RR", "Piezīmes",
    ];
    const rindas = darijumi.map((d) =>
      [
        (k.instr.get(d.instruments_id) || {}).nosaukums,
        d.virziens === "pardosana" ? "Pārdošana" : "Pirkšana",
        dl(d.ieejas_laiks),
        sk(d.ieejas_cena),
        dl(d.izejas_laiks),
        sk(d.izejas_cena),
        sk(d.apjoms),
        sk(d.stop_loss),
        sk(d.take_profit),
        sk(d.komisija),
        (k.strat.get(d.strategija_id) || {}).nosaukums,
        (k.emoc.get(d.emocionalais_stavoklis_id) || {}).nosaukums,
        d.pl === null ? "" : sk(Math.round(d.pl * 100) / 100),
        d.rr === null ? "" : sk(Math.round(d.rr * 100) / 100),
        d.piezimes,
      ]
        .map(lauks)
        .join(";")
    );
    TL.lejupieladet(faila_nosaukums, [galva.join(";"), ...rindas].join("\r\n"));
  };

  /* ======================================================================
   * Lapa: darījumu saraksts
   * ==================================================================== */

  TL.lapas.darijumi = async function () {
    const l = TL.lietotajs;
    const v = await TL.dati.vardnicas(l.id);
    const visi = await TL.dati.darijumi.saraksts(l.id);
    const izmantotie = new Set(visi.map((d) => d.instruments_id));
    const saraksts = document.getElementById("saraksts");
    const skaits = document.getElementById("skaits");
    let pasreizejie = [];

    async function ieladetSarakstu(filtri) {
      pasreizejie = await TL.dati.darijumi.saraksts(l.id, filtri);
      skaits.textContent = `${TL.periodaTeksts(filtri)}: ${pasreizejie.length} ${pasreizejie.length === 1 ? "darījums" : "darījumi"}`;
      if (!pasreizejie.length) {
        saraksts.innerHTML = visi.length
          ? `<div class="tukss"><h3>Izvēlētajā periodā nav darījumu</h3><p>Maini periodu vai notīri filtrus.</p></div>`
          : `<div class="tukss"><h3>Tev vēl nav neviena darījuma</h3><p>Ievadi pirmo darījumu vai importē tos no CSV faila.</p>
              <div class="formas-darbibas"><a class="poga poga-galvena" href="darijums-forma.html">${TL.ikonas.jauns}Ievadīt darījumu</a><a class="poga" href="imports.html">Importēt no CSV</a></div></div>`;
        return;
      }
      TL.darijumuTabula(saraksts, pasreizejie, v, {
        valuta: l.valuta,
        saite: (d) => `darijums.html?id=${d.id}`,
        darbibas: true,
        dzests: () => ieladetSarakstu(josla.sakotnejie()),
      });
    }

    const josla = TL.filtruJosla(
      document.getElementById("filtri"),
      {
        instrumenti: v.instrumenti.filter((i) => izmantotie.has(i.id)),
        strategijas: v.strategijas,
      },
      { meklet: true, mainits: ieladetSarakstu }
    );

    document.getElementById("eksportet").addEventListener("click", () => {
      if (!pasreizejie.length) {
        TL.pazinojums("Nav ko eksportēt - izvēlētajā periodā nav darījumu.", "bridinajums");
        return;
      }
      TL.darijumuCsv(pasreizejie, v, `tradelog_darijumi_${TL.laiks.datumsLaukam(new Date()).replace(/\./g, "-")}.csv`);
    });

    await ieladetSarakstu(josla.sakotnejie());
  };

  /* ======================================================================
   * Lapa: darījuma ievade un labošana
   * ==================================================================== */

  TL.lapas["darijums-forma"] = async function () {
    const l = TL.lietotajs;
    const id = TL.parametrs("id");
    const v = await TL.dati.vardnicas(l.id);
    const k = TL.kartes(v);
    const forma = document.getElementById("darijuma-forma");
    const f = forma.elements;
    let darijums = null;
    let ekranuznemums; // undefined = nemainīts, null = noņemts, string = jauns attēls

    if (id) {
      try {
        darijums = await TL.dati.darijumi.iegut(id);
      } catch (e) {
        location.replace(TL.saite("kluda.html?kods=403"));
        return;
      }
      if (darijums.lietotajs_id !== l.id) {
        location.replace(TL.saite("kluda.html?kods=403"));
        return;
      }
      document.title = "Labot darījumu - TradeLog";
      document.getElementById("formas-virsraksts").textContent = "Labot darījumu";
      document.getElementById("formas-apraksts").textContent = "Labojot tiek veiktas tās pašas pārbaudes kā ievadē, un rādītāji tiek aprēķināti no jauna.";
      document.getElementById("saglabat-poga").textContent = "Saglabāt izmaiņas";
      document.getElementById("atcelt").href = `darijums.html?id=${id}`;
      document.body.dataset.izvelne = "darijumi";
      document.querySelectorAll('.izvelne a[aria-current]').forEach((a) => a.removeAttribute("aria-current"));
      const dSaite = document.querySelector(`.izvelne a[href$="tirgotajs/darijumi.html"]`);
      if (dSaite) dSaite.setAttribute("aria-current", "page");
    }

    // Saraksti
    const aktivieInstr = v.instrumenti.filter((i) => i.aktivs);
    document.getElementById("instrumentu-saraksts").innerHTML = aktivieInstr
      .map((i) => `<option value="${TL.esc(i.nosaukums)}">${TL.esc(i.apraksts || "")}</option>`)
      .join("");
    const strat = v.strategijas.filter((s) => s.aktivs || (darijums && s.id === darijums.strategija_id));
    f.strategija_id.innerHTML =
      '<option value="">Izvēlies stratēģiju</option>' +
      strat.map((s) => `<option value="${s.id}">${TL.esc(s.nosaukums)}${s.aktivs ? "" : " (neaktīva)"}</option>`).join("");
    if (strat.length === 0) {
      TL.lauks.kluda(forma, "strategija_id", "Tev vēl nav nevienas aktīvas stratēģijas. Izveido to sadaļā „Stratēģijas“.");
    }
    const emoc = v.emocijas.filter((e) => e.aktivs || (darijums && e.id === darijums.emocionalais_stavoklis_id));
    f.emocionalais_stavoklis_id.innerHTML =
      '<option value="">Nav norādīts</option>' + emoc.map((e) => `<option value="${e.id}">${TL.esc(e.nosaukums)}</option>`).join("");

    // Aizpilda labojamo darījumu
    if (darijums) {
      const i = k.instr.get(darijums.instruments_id);
      f.instruments.value = i ? i.nosaukums : "";
      forma.querySelector(`input[name="virziens"][value="${darijums.virziens}"]`).checked = true;
      f.ieejas_datums.value = TL.laiks.datumsLaukam(darijums.ieejas_laiks);
      f.ieejas_laiks.value = TL.laiks.laiks(darijums.ieejas_laiks);
      f.ieejas_cena.value = TL.cena(darijums.ieejas_cena).replace(/\s/g, "");
      if (darijums.izejas_laiks) {
        f.izejas_datums.value = TL.laiks.datumsLaukam(darijums.izejas_laiks);
        f.izejas_laiks.value = TL.laiks.laiks(darijums.izejas_laiks);
      }
      if (darijums.izejas_cena !== null) f.izejas_cena.value = TL.cena(darijums.izejas_cena).replace(/\s/g, "");
      f.apjoms.value = TL.apjoms(darijums.apjoms).replace(/\s/g, "");
      if (darijums.stop_loss !== null) f.stop_loss.value = TL.cena(darijums.stop_loss).replace(/\s/g, "");
      if (darijums.take_profit !== null) f.take_profit.value = TL.cena(darijums.take_profit).replace(/\s/g, "");
      f.komisija.value = TL.skaitlis(darijums.komisija || 0).replace(/\s/g, "");
      f.strategija_id.value = darijums.strategija_id;
      f.emocionalais_stavoklis_id.value = darijums.emocionalais_stavoklis_id || "";
      f.piezimes.value = darijums.piezimes || "";
      if (darijums.ekranuznemums) paraditAttelu(attelaAdrese(darijums.ekranuznemums));
    }

    TL.skaititajs(f.piezimes, 2000);

    // "Tagad" pogas
    forma.querySelectorAll("[data-tagad]").forEach((p) =>
      p.addEventListener("click", () => {
        const n = new Date();
        f[p.dataset.tagad + "_datums"].value = TL.laiks.datumsLaukam(n);
        f[p.dataset.tagad + "_laiks"].value = TL.laiks.laiks(n);
        atjaunotAprekinu();
      })
    );

    // Datuma ievade: automātiski pievieno punktus (27102026 -> 27.10.2026)
    forma.querySelectorAll("[data-datums]").forEach((el) =>
      el.addEventListener("blur", () => {
        const t = el.value.trim();
        const m = t.match(/^(\d{2})(\d{2})(\d{4})$/);
        if (m) el.value = `${m[1]}.${m[2]}.${m[3]}`;
      })
    );
    forma.querySelectorAll("[data-laiks]").forEach((el) =>
      el.addEventListener("blur", () => {
        const m = el.value.trim().match(/^(\d{1,2})(\d{2})$/);
        if (m) el.value = `${m[1].padStart(2, "0")}:${m[2]}`;
      })
    );

    /* ----- Instruments: no saraksta vai jauns ----- */

    const instrInfo = document.getElementById("instrumenta-info");
    const jaunsBloks = document.getElementById("jauns-instruments");

    function atrastInstrumentu() {
      const n = f.instruments.value.trim().toLowerCase();
      if (!n) return null;
      return v.instrumenti.find((i) => i.nosaukums.toLowerCase() === n) || null;
    }

    function atjaunotInstrumentu() {
      const n = f.instruments.value.trim();
      const i = atrastInstrumentu();
      if (i) {
        jaunsBloks.hidden = true;
        instrInfo.textContent = `${i.apraksts ? i.apraksts + ", " : ""}punkta vērtība ${TL.apjoms(i.punkta_vertiba)} ${l.valuta}`;
        if (!i.aktivs) instrInfo.textContent += " (neaktīvs)";
      } else if (n) {
        jaunsBloks.hidden = false;
        instrInfo.textContent = `„${n.toUpperCase()}“ nav sarakstā - tas tiks pievienots kā jauns instruments.`;
      } else {
        jaunsBloks.hidden = true;
        instrInfo.textContent = "Sāc rakstīt, piemēram, ES, MNQ vai AAPL.";
      }
    }
    f.instruments.addEventListener("input", () => {
      atjaunotInstrumentu();
      atjaunotAprekinu();
    });
    atjaunotInstrumentu();

    /* ----- Dzīvais aprēķins ----- */

    function nolasitFormu() {
      const i = atrastInstrumentu();
      return {
        instruments: f.instruments.value.trim(),
        instruments_id: i ? i.id : null,
        punkta_vertiba: i ? i.punkta_vertiba : f.instruments.value.trim() ? TL.nolasitSkaitli(f.punkta_vertiba.value) : null,
        virziens: f.virziens.value || null,
        ieejas_laiks: TL.laiks.nolasit(f.ieejas_datums.value, f.ieejas_laiks.value),
        ieejas_cena: TL.nolasitSkaitli(f.ieejas_cena.value),
        izejas_laiks: TL.laiks.nolasit(f.izejas_datums.value, f.izejas_laiks.value),
        izejas_cena: TL.nolasitSkaitli(f.izejas_cena.value),
        apjoms: TL.nolasitSkaitli(f.apjoms.value),
        stop_loss: TL.nolasitSkaitli(f.stop_loss.value),
        take_profit: TL.nolasitSkaitli(f.take_profit.value),
        komisija: TL.nolasitSkaitli(f.komisija.value),
        strategija_id: f.strategija_id.value ? Number(f.strategija_id.value) : null,
        emocionalais_stavoklis_id: f.emocionalais_stavoklis_id.value ? Number(f.emocionalais_stavoklis_id.value) : null,
        piezimes: f.piezimes.value,
      };
    }

    const ap = {
      statuss: document.getElementById("ap-statuss"),
      summa: document.getElementById("ap-summa"),
      formula: document.getElementById("ap-formula"),
      rr: document.getElementById("ap-rr"),
      punkts: document.getElementById("ap-punkts"),
    };
    const derigs = (n) => typeof n === "number" && isFinite(n) && n > 0;

    function atjaunotAprekinu() {
      const d = nolasitFormu();
      const pv = derigs(d.punkta_vertiba) ? d.punkta_vertiba : null;
      ap.punkts.textContent = pv ? `${TL.apjoms(pv)} ${l.valuta}` : "-";

      const rr = derigs(d.ieejas_cena) && derigs(d.stop_loss) && derigs(d.take_profit) ? TL.aprekini.rr(d) : null;
      ap.rr.textContent = rr === null ? "Nav aprēķināms" : TL.skaitlis(rr);

      const komisija = d.komisija === null ? 0 : d.komisija;
      const slegts = d.izejas_cena !== null;
      ap.statuss.className = "zetons " + (slegts ? "" : "zetons-atverts");
      ap.statuss.textContent = slegts ? "Slēgts" : "Atvērts";

      if (slegts && d.virziens && pv && derigs(d.ieejas_cena) && derigs(d.izejas_cena) && derigs(d.apjoms) && komisija >= 0) {
        const x = { ...d, komisija };
        const pl = TL.aprekini.pl(x, pv);
        ap.summa.innerHTML = TL.plHtml(pl, l.valuta);
        ap.summa.classList.remove("neitrals");
        ap.formula.innerHTML = `P&amp;L = (${d.virziens === "pardosana" ? "P<sub>ieej</sub> - P<sub>izej</sub>" : "P<sub>izej</sub> - P<sub>ieej</sub>"}) × V<sub>punkts</sub> × Q - K<span class="izteiksme">${TL.esc(TL.aprekini.plFormula(x, pv))}</span>`;
      } else {
        ap.summa.textContent = slegts ? "Aizpildi laukus" : "Darījums atvērts";
        ap.summa.classList.add("neitrals");
        ap.formula.innerHTML = slegts
          ? "Aprēķinam vajag virzienu, ieejas un izejas cenu, apjomu un punkta vērtību."
          : "Atvērtiem darījumiem P&amp;L netiek aprēķināts un tie netiek iekļauti statistikā.";
      }
    }
    forma.addEventListener("input", atjaunotAprekinu);
    forma.addEventListener("change", atjaunotAprekinu);
    atjaunotAprekinu();

    /* ----- Ekrānuzņēmums (PNG/JPG līdz 5 MB, pārbaude pēc satura) ----- */

    const fails = f.ekranuznemums;
    const prieksskats = document.getElementById("attela-prieksskats");
    const maxMb = (v.iestatijumi && v.iestatijumi.ekranuznemuma_max_mb) || 5;
    document.getElementById("attela-limits").textContent = `PNG vai JPG, līdz ${maxMb} MB.`;

    function attelaAdrese(x) {
      return x.startsWith("data:") ? x : TL.saite(x);
    }

    function paraditAttelu(src) {
      prieksskats.hidden = false;
      prieksskats.innerHTML = `<img src="${TL.esc(src)}" alt="Pievienotais ekrānuzņēmums"><button type="button" class="poga poga-maza" data-nonemt>Noņemt attēlu</button>`;
      prieksskats.querySelector("[data-nonemt]").addEventListener("click", () => {
        ekranuznemums = null;
        fails.value = "";
        if (fails.atjaunotNosaukumu) fails.atjaunotNosaukumu();
        prieksskats.hidden = true;
        prieksskats.innerHTML = "";
      });
    }

    fails.addEventListener("change", async () => {
      TL.lauks.notiritVisas(fails.closest(".lauks"));
      const x = fails.files[0];
      if (!x) return;
      try {
        ekranuznemums = await sagatavotAttelu(x, maxMb);
        paraditAttelu(ekranuznemums);
      } catch (k2) {
        fails.value = "";
        if (fails.atjaunotNosaukumu) fails.atjaunotNosaukumu();
        TL.lauks.kluda(forma, "ekranuznemums", k2.message);
      }
    });

    /* ----- Saglabāšana ----- */

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const d = nolasitFormu();
      if (d.komisija === null) d.komisija = 0;
      const kludas = TL.validetDarijumu(d);
      const jauns = !d.instruments_id && d.instruments;
      if (jauns) {
        if (d.punkta_vertiba === null) kludas.punkta_vertiba = "Ievadi punkta vērtību (akcijām un kriptovalūtām 1)";
        else if (!derigs(d.punkta_vertiba)) kludas.punkta_vertiba = "Punkta vērtībai jābūt skaitlim, kas lielāks par 0";
      }
      if (TL.lauks.paraditVisas(forma, kludas)) return;

      const poga = document.getElementById("saglabat-poga");
      poga.disabled = true;
      try {
        if (jauns) {
          const i = await TL.dati.instrumenti.pievienotNoFormas({ nosaukums: d.instruments, punkta_vertiba: d.punkta_vertiba });
          d.instruments_id = i.id;
        }
        const saglabatais = await TL.dati.darijumi.saglabat({
          id: darijums ? darijums.id : null,
          instruments_id: d.instruments_id,
          virziens: d.virziens,
          ieejas_laiks: d.ieejas_laiks.toISOString(),
          ieejas_cena: d.ieejas_cena,
          izejas_laiks: d.izejas_laiks ? d.izejas_laiks.toISOString() : null,
          izejas_cena: d.izejas_cena,
          apjoms: d.apjoms,
          stop_loss: d.stop_loss,
          take_profit: d.take_profit,
          komisija: d.komisija,
          strategija_id: d.strategija_id,
          emocionalais_stavoklis_id: d.emocionalais_stavoklis_id,
          piezimes: d.piezimes.trim(),
          ekranuznemums,
        });
        if (darijums) {
          TL.pazinotPec("Izmaiņas saglabātas.");
          location.href = `darijums.html?id=${saglabatais.id}`;
        } else {
          TL.pazinotPec("Darījums saglabāts.");
          location.href = "darijumi.html";
        }
      } catch (k2) {
        TL.paraditKludu(k2, forma);
      } finally {
        poga.disabled = false;
      }
    });
  };

  /**
   * Pārbauda attēlu pēc satura (pirmie baiti), izmēra un samazina līdz 1920 px platumam.
   * PHP versijā to pašu dara serverī ar finfo un GD (DRS-09, KAP-04).
   * @returns {Promise<string>} data URL
   */
  async function sagatavotAttelu(fails, maxMb) {
    if (fails.size > maxMb * 1024 * 1024) {
      throw new Error(`Neatbilstošs faila formāts vai izmērs. Fails ir ${TL.skaitlis(fails.size / 1048576, 1)} MB, atļauts līdz ${maxMb} MB.`);
    }
    const baiti = new Uint8Array(await fails.slice(0, 8).arrayBuffer());
    const irPng = baiti[0] === 0x89 && baiti[1] === 0x50 && baiti[2] === 0x4e && baiti[3] === 0x47;
    const irJpg = baiti[0] === 0xff && baiti[1] === 0xd8 && baiti[2] === 0xff;
    if (!irPng && !irJpg) throw new Error("Neatbilstošs faila formāts vai izmērs. Izvēlies PNG vai JPG attēlu.");

    const url = URL.createObjectURL(fails);
    try {
      const img = await new Promise((ok, nav) => {
        const x = new Image();
        x.onload = () => ok(x);
        x.onerror = () => nav(new Error("Attēlu neizdevās nolasīt. Izvēlies citu failu."));
        x.src = url;
      });
      const merogs = Math.min(1, 1920 / img.naturalWidth);
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * merogs);
      c.height = Math.round(img.naturalHeight * merogs);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* ======================================================================
   * Lapa: darījuma skats (tirgotājam un mentoram)
   * ==================================================================== */

  TL.lapas.darijums = async function () {
    const l = TL.lietotajs;
    const irMentors = l.loma === "mentors";
    const id = TL.parametrs("id");
    let d;
    try {
      d = await TL.dati.darijumi.iegut(id);
    } catch (e) {
      location.replace(TL.saite("kluda.html?kods=" + (e.message === "Piekļuve liegta" ? "403" : "404")));
      return;
    }
    const [v, tirgotajs] = await Promise.all([TL.dati.vardnicas(d.lietotajs_id), TL.dati.mentori.tirgotajs(d.lietotajs_id)]);
    const k = TL.kartes(v);
    const i = k.instr.get(d.instruments_id);
    const s = k.strat.get(d.strategija_id);
    const em = k.emoc.get(d.emocionalais_stavoklis_id);
    const valuta = tirgotajs.valuta;

    document.title = `${i.nosaukums} ${TL.laiks.datums(d.ieejas_laiks)} - TradeLog`;

    if (irMentors) {
      document.getElementById("atpakal").href = `tirgotajs.html?id=${tirgotajs.id}`;
      document.getElementById("atpakal-teksts").textContent = `Atpakaļ: ${tirgotajs.vards}`;
      document.getElementById("skatisanas-tirgotajs").textContent = tirgotajs.vards;
    } else {
      document.getElementById("labot").href = `darijums-forma.html?id=${d.id}`;
      document.getElementById("dzest").addEventListener("click", async () => {
        if (await TL.dzestDarijumu(d.id)) {
          TL.pazinotPec("Darījums dzēsts.");
          location.href = "darijumi.html";
        }
      });
    }

    document.getElementById("d-virsraksts").innerHTML = `${TL.esc(i.nosaukums)} ${d.virziens === "pardosana" ? "pārdošana" : "pirkšana"}`;
    document.getElementById("d-laiks").textContent =
      TL.laiks.datumsLaiks(d.ieejas_laiks) + (d.izejas_laiks ? ` - ${TL.laiks.datumsLaiks(d.izejas_laiks)}` : "");
    document.getElementById("d-summa").innerHTML = d.pl === null ? '<span class="zetons zetons-atverts">Atvērts</span>' : TL.plHtml(d.pl, valuta);
    document.getElementById("d-formula").innerHTML =
      d.pl === null
        ? "Darījums vēl ir atvērts, tāpēc P&amp;L nav aprēķināts un tas netiek iekļauts statistikā."
        : `P&amp;L = (${d.virziens === "pardosana" ? "P<sub>ieej</sub> - P<sub>izej</sub>" : "P<sub>izej</sub> - P<sub>ieej</sub>"}) × V<sub>punkts</sub> × Q - K<span class="izteiksme">${TL.esc(TL.aprekini.plFormula(d, i.punkta_vertiba))} = ${TL.esc(TL.plTeksts(d.pl, valuta))}</span>`;

    const ilgums = d.izejas_laiks ? Math.round((new Date(d.izejas_laiks) - new Date(d.ieejas_laiks)) / 60000) : null;
    const ilgumaTeksts =
      ilgums === null ? "-" : ilgums < 60 ? `${ilgums} min` : ilgums < 1440 ? `${Math.floor(ilgums / 60)} h ${ilgums % 60} min` : `${Math.floor(ilgums / 1440)} d ${Math.floor((ilgums % 1440) / 60)} h`;
    const rinda = (n, vert) => `<div><dt>${n}</dt><dd>${vert}</dd></div>`;
    const tukss = '<span class="blavs">-</span>';
    document.getElementById("d-dati").innerHTML = [
      rinda("Instruments", `${TL.esc(i.nosaukums)}${i.apraksts ? ` <span class="blavs">${TL.esc(i.apraksts)}</span>` : ""}`),
      rinda("Virziens", TL.virzienaZetons(d.virziens)),
      rinda("Stratēģija", TL.esc(s ? s.nosaukums : "-")),
      rinda("Ieejas cena", `<span class="skaitlis">${TL.cena(d.ieejas_cena)}</span>`),
      rinda("Izejas cena", d.izejas_cena === null ? tukss : `<span class="skaitlis">${TL.cena(d.izejas_cena)}</span>`),
      rinda("Apjoms", `<span class="skaitlis">${TL.apjoms(d.apjoms)}</span>`),
      rinda("Punkta vērtība", `<span class="skaitlis">${TL.apjoms(i.punkta_vertiba)} ${TL.esc(valuta)}</span>`),
      rinda("Stop-loss", d.stop_loss === null ? tukss : `<span class="skaitlis">${TL.cena(d.stop_loss)}</span>`),
      rinda("Take-profit", d.take_profit === null ? tukss : `<span class="skaitlis">${TL.cena(d.take_profit)}</span>`),
      rinda("Risk/reward", d.rr === null ? tukss : `<span class="skaitlis">${TL.skaitlis(d.rr)}</span>`),
      rinda("Komisija", `<span class="skaitlis">${TL.skaitlis(d.komisija || 0)} ${TL.esc(valuta)}</span>`),
      rinda("Ilgums", ilgumaTeksts),
      rinda("Emocionālais stāvoklis", em ? TL.esc(em.nosaukums) : tukss),
    ].join("");

    const piez = document.getElementById("d-piezimes");
    piez.innerHTML = d.piezimes ? `<p class="piezimes-teksts">${TL.esc(d.piezimes)}</p>` : '<p class="blavs">Piezīmju nav.</p>';

    const att = document.getElementById("d-attels");
    if (d.ekranuznemums) {
      const src = d.ekranuznemums.startsWith("data:") ? d.ekranuznemums : TL.saite(d.ekranuznemums);
      att.innerHTML = `<a class="ekranuznemums" href="${TL.esc(src)}" target="_blank" rel="noopener"><img src="${TL.esc(src)}" alt="Darījuma ekrānuzņēmums: ${TL.esc(i.nosaukums)} ${TL.laiks.datumsLaiks(d.ieejas_laiks)}"></a>`;
    } else {
      att.innerHTML = '<p class="blavs">Ekrānuzņēmums nav pievienots.</p>';
    }

    await TL.komentaruSadala(document.getElementById("komentari"), d.id);
  };

  /* ======================================================================
   * Komentāri (2.1.7.)
   * ==================================================================== */

  TL.komentaruSadala = async function (konteiners, darijums_id) {
    const l = TL.lietotajs;
    const saraksts = konteiners.querySelector("[data-saraksts]");
    const forma = konteiners.querySelector("form");

    async function zimet() {
      const kom = await TL.dati.komentari.saraksts(darijums_id);
      konteiners.querySelector("[data-skaits]").textContent = kom.length ? `(${kom.length})` : "";
      saraksts.innerHTML = kom.length
        ? kom
            .map(
              (x) => `<article class="komentars${x.autora_loma === "mentors" ? " mentors" : ""}">
                <span class="avatars" aria-hidden="true">${TL.esc(TL.iniciali(x.autors))}</span>
                <div>
                  <div class="komentara-galva">
                    <span class="vards">${TL.esc(x.autors)}</span>
                    ${x.autora_loma ? `<span class="zetons">${TL.esc(TL.lomasNosaukums(x.autora_loma))}</span>` : ""}
                    <time datetime="${TL.esc(x.izveidots)}">${TL.laiks.datumsLaiks(x.izveidots)}</time>
                  </div>
                  <p class="komentara-teksts">${TL.esc(x.teksts)}</p>
                </div>
              </article>`
            )
            .join("")
        : `<p class="blavs">${l.loma === "mentors" ? "Komentāru vēl nav. Pirmais komentārs palīdzēs tirgotājam saprast, kas izdevās un ko mainīt." : "Komentāru vēl nav. Kad mentors komentēs šo darījumu, tas parādīsies šeit."}</p>`;
    }

    TL.skaititajs(forma.elements.teksts, 1000);
    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const t = forma.elements.teksts.value.trim();
      if (!t) return TL.lauks.paraditVisas(forma, { teksts: "Ieraksti komentāru" });
      if (t.length > 1000) return TL.lauks.paraditVisas(forma, { teksts: `Komentārs var būt līdz 1000 rakstzīmēm (tagad ${t.length})` });
      try {
        await TL.dati.komentari.pievienot(darijums_id, t);
        forma.reset();
        forma.elements.teksts.dispatchEvent(new Event("input"));
        await zimet();
        TL.pazinojums("Komentārs pievienots.");
      } catch (k) {
        TL.paraditKludu(k, forma);
      }
    });
    await zimet();
  };
})();
