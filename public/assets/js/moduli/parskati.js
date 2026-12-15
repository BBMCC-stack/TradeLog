/**
 * TradeLog - pārskatu un vizualizācijas modulis (2.1.5.).
 *
 * Informācijas panelis: rādītāju josla, konta vērtības izmaiņu grafiks,
 * P&L pa stratēģijām un instrumentiem, pēdējie darījumi.
 * To pašu paneli skatīšanās režīmā izmanto mentors.
 * Grafiki: Chart.js 4 (lokāla kopija assets/js/vendor, bez CDN).
 */
(function () {
  "use strict";

  const TL = window.TL;
  const KRASAS = {
    teksts: "#e6ebf2",
    teksts2: "#a9b4c3",
    linija: "#2c3848",
    akcents: "#8fa8ff",
    pelna: "#4fd18b",
    zaudejumi: "#ff7b72",
    virsma: "#161e28",
  };

  function chartNoklusejumi() {
    if (!window.Chart) return false;
    const C = window.Chart;
    C.defaults.font.family = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
    C.defaults.font.size = 13;
    C.defaults.color = KRASAS.teksts2;
    C.defaults.borderColor = KRASAS.linija;
    C.defaults.animation = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 350 };
    C.defaults.plugins.tooltip.backgroundColor = "#0f151d";
    C.defaults.plugins.tooltip.borderColor = "#405066";
    C.defaults.plugins.tooltip.borderWidth = 1;
    C.defaults.plugins.tooltip.titleColor = KRASAS.teksts;
    C.defaults.plugins.tooltip.bodyColor = KRASAS.teksts;
    C.defaults.plugins.tooltip.padding = 10;
    C.defaults.plugins.tooltip.displayColors = false;
    C.defaults.plugins.legend.display = false;
    C.defaults.maintainAspectRatio = false;
    C.defaults.responsive = true; // RES-05
    return true;
  }

  /**
   * Zīmē paneli norādītajā lapā. Elementu id: filtri, perioda-teksts, panela-saturs.
   * @param {{tirgotajs_id:number, valuta:string, saite:(d)=>string, pilnaTabula?:boolean, tirgotajsJauns?:boolean}} o
   */
  TL.zimetPaneli = async function (o) {
    const irChart = chartNoklusejumi();
    const v = await TL.dati.vardnicas(o.tirgotajs_id);
    const k = TL.kartes(v);
    const visi = await TL.dati.darijumi.saraksts(o.tirgotajs_id);
    const izmantotie = new Set(visi.map((d) => d.instruments_id));
    const saturs = document.getElementById("panela-saturs");
    const periodaTeksts = document.getElementById("perioda-teksts");
    const grafiki = [];

    async function zimet(filtri) {
      grafiki.splice(0).forEach((g) => g.destroy());
      const darijumi = await TL.dati.darijumi.saraksts(o.tirgotajs_id, filtri);
      periodaTeksts.textContent = TL.periodaTeksts(filtri);

      if (!darijumi.length) {
        saturs.innerHTML = visi.length
          ? `<div class="tukss"><h3>Izvēlētajā periodā nav darījumu</h3><p>Maini periodu vai notīri filtrus.</p></div>`
          : o.pilnaTabula
          ? `<div class="tukss"><h3>Tirgotājam vēl nav darījumu</h3><p>Kad tirgotājs ievadīs darījumus, tie parādīsies šeit.</p></div>`
          : `<div class="tukss"><h3>Sāc ar pirmo darījumu</h3><p>Ievadi darījumu, un šeit parādīsies tavi rādītāji un grafiki.</p>
              <div class="formas-darbibas"><a class="poga poga-galvena" href="${TL.saite("tirgotajs/darijums-forma.html")}">${TL.ikonas.jauns}Ievadīt darījumu</a><a class="poga" href="${TL.saite("tirgotajs/imports.html")}">Importēt no CSV</a></div></div>`;
        return;
      }

      const r = TL.aprekini.kopsavilkums(darijumi);
      const navDatu = '<span class="blavs">Nav datu</span>';
      saturs.innerHTML = `
        <h2 class="slepts">Rādītāji</h2>
        <dl class="raditaji">
          <div class="raditajs galvenais">
            <dt>Kopējais P&amp;L</dt>
            <dd>${r.navDatu ? navDatu : TL.plHtml(r.kopa, o.valuta)}</dd>
          </div>
          <div class="raditajs">
            <dt>Win rate</dt>
            <dd>${r.navDatu ? navDatu : `${TL.skaitlis(r.winRate, 1)} %<span class="apaksteksts">${r.uzvaras} no ${r.slegti} slēgtajiem</span>`}</dd>
          </div>
          <div class="raditajs">
            <dt>Vidējais risk/reward</dt>
            <dd>${r.navDatu || r.vidRR === null ? navDatu : `${TL.skaitlis(r.vidRR)}<span class="apaksteksts">${r.rrSkaits} darījumi ar SL un TP</span>`}</dd>
          </div>
          <div class="raditajs">
            <dt>Darījumu skaits</dt>
            <dd>${r.slegti}<span class="apaksteksts">slēgti${r.atverti ? `, vēl ${r.atverti} atvērti` : ""}</span></dd>
          </div>
        </dl>
        ${
          r.navDatu
            ? ""
            : `<p class="papildraditaji">
                <span>Vidējā peļņa veiksmīgajos: <strong>${TL.plHtml(r.vidPelna, o.valuta)}</strong></span>
                <span>Vidējie zaudējumi neveiksmīgajos: <strong>${TL.plHtml(r.vidZaudejumi, o.valuta)}</strong></span>
              </p>`
        }

        <section class="panelis sadala" aria-labelledby="g-konts-v">
          <div class="panela-galva">
            <h2 id="g-konts-v">Konta vērtības izmaiņas</h2>
            <p>Uzkrātā peļņa vai zaudējumi pēc darījuma slēgšanas dienas</p>
          </div>
          <div class="grafiks"><canvas id="g-konts" role="img" aria-label="Uzkrātā P&amp;L līkne"></canvas></div>
        </section>

        <div class="rezgis-2 sadala">
          <section class="panelis" aria-labelledby="g-strat-v">
            <div class="panela-galva"><h2 id="g-strat-v">P&amp;L pa stratēģijām</h2></div>
            <div class="grafiks zems" id="g-strat-ietvars"><canvas id="g-strat" role="img" aria-label="P&amp;L pa stratēģijām"></canvas></div>
          </section>
          <section class="panelis" aria-labelledby="g-instr-v">
            <div class="panela-galva"><h2 id="g-instr-v">P&amp;L pa instrumentiem</h2></div>
            <div class="grafiks zems" id="g-instr-ietvars"><canvas id="g-instr" role="img" aria-label="P&amp;L pa instrumentiem"></canvas></div>
          </section>
        </div>

        <section class="sadala" aria-labelledby="t-virsraksts">
          <div class="panela-galva">
            <h2 id="t-virsraksts">${o.pilnaTabula ? "Darījumi" : "Pēdējie darījumi"}</h2>
            ${o.pilnaTabula ? "" : `<a href="${TL.saite("tirgotajs/darijumi.html")}">Visi darījumi (${darijumi.length})</a>`}
          </div>
          <div id="panela-tabula"></div>
        </section>`;

      // Teksta alternatīvas grafikiem (ekrāna lasītājiem)
      const uzkr = TL.aprekini.uzkratais(darijumi);
      const pecStrat = TL.aprekini.pecGrupam(darijumi, (d) => (k.strat.get(d.strategija_id) || {}).nosaukums || "-");
      const pecInstr = TL.aprekini.pecGrupam(darijumi, (d) => (k.instr.get(d.instruments_id) || {}).nosaukums || "?");

      if (irChart && uzkr.length) {
        grafiki.push(kontaGrafiks(document.getElementById("g-konts"), uzkr, o.valuta));
        grafiki.push(stabinuGrafiks(document.getElementById("g-strat"), document.getElementById("g-strat-ietvars"), pecStrat, o.valuta));
        grafiki.push(stabinuGrafiks(document.getElementById("g-instr"), document.getElementById("g-instr-ietvars"), pecInstr, o.valuta));
      } else {
        saturs.querySelectorAll(".grafiks").forEach((g) => {
          g.innerHTML = `<div class="tukss centra"><p>${uzkr.length ? "Grafiku bibliotēka nav ielādēta." : "Nav slēgtu darījumu, ko attēlot."}</p></div>`;
        });
      }

      TL.darijumuTabula(document.getElementById("panela-tabula"), o.pilnaTabula ? darijumi : darijumi.slice(0, 8), v, {
        valuta: o.valuta,
        saite: o.saite,
        isa: !o.pilnaTabula,
      });
    }

    const josla = TL.filtruJosla(
      document.getElementById("filtri"),
      { instrumenti: v.instrumenti.filter((i) => izmantotie.has(i.id)), strategijas: v.strategijas },
      { mainits: zimet }
    );
    await zimet(josla.sakotnejie());
  };

  /** Uzkrātā P&L līnija. */
  function kontaGrafiks(canvas, punkti, valuta) {
    const ctx = canvas.getContext("2d");
    const beigas = punkti[punkti.length - 1].uzkrats;
    const krasa = beigas >= 0 ? KRASAS.pelna : KRASAS.zaudejumi;
    const gradients = ctx.createLinearGradient(0, 0, 0, canvas.parentElement.clientHeight || 300);
    gradients.addColorStop(0, beigas >= 0 ? "rgba(79,209,139,0.22)" : "rgba(255,123,114,0.22)");
    gradients.addColorStop(1, "rgba(22,30,40,0)");

    return new window.Chart(canvas, {
      type: "line",
      data: {
        labels: punkti.map((p) => TL.laiks.datums(p.laiks).slice(0, 6)),
        datasets: [
          {
            data: punkti.map((p) => p.uzkrats),
            borderColor: krasa,
            backgroundColor: gradients,
            fill: "origin",
            borderWidth: 2,
            tension: 0.25,
            pointRadius: punkti.length > 40 ? 0 : 3,
            pointHoverRadius: 5,
            pointBackgroundColor: krasa,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0, autoSkipPadding: 16 } },
          y: {
            grid: { color: (c) => (c.tick && c.tick.value === 0 ? "#52637a" : KRASAS.linija) },
            ticks: { callback: (x) => TL.skaitlis(x, 0) },
          },
        },
        plugins: {
          tooltip: {
            callbacks: {
              title: (i) => TL.laiks.datums(punkti[i[0].dataIndex].laiks),
              label: (i) => [
                `Uzkrātais: ${TL.plTeksts(punkti[i.dataIndex].uzkrats, valuta)}`,
                `Dienas P&L: ${TL.plTeksts(punkti[i.dataIndex].pl, valuta)}`,
              ],
            },
          },
        },
      },
    });
  }

  /** Horizontāli stabiņi P&L salīdzinājumam. */
  function stabinuGrafiks(canvas, ietvars, grupas, valuta) {
    ietvars.style.height = Math.max(180, grupas.length * 44 + 40) + "px";
    return new window.Chart(canvas, {
      type: "bar",
      data: {
        labels: grupas.map((g) => g.nosaukums),
        datasets: [
          {
            data: grupas.map((g) => g.pl),
            backgroundColor: grupas.map((g) => (g.pl >= 0 ? "rgba(79,209,139,0.75)" : "rgba(255,123,114,0.75)")),
            hoverBackgroundColor: grupas.map((g) => (g.pl >= 0 ? KRASAS.pelna : KRASAS.zaudejumi)),
            borderRadius: 4,
            maxBarThickness: 26,
          },
        ],
      },
      options: {
        indexAxis: "y",
        scales: {
          x: {
            grid: { color: (c) => (c.tick && c.tick.value === 0 ? "#52637a" : KRASAS.linija) },
            ticks: { callback: (x) => TL.skaitlis(x, 0), maxTicksLimit: 6 },
          },
          y: {
            grid: { display: false },
            ticks: {
              color: KRASAS.teksts,
              autoSkip: false,
              // Šaurā ekrānā garus nosaukumus saīsina; pilns nosaukums redzams rīkjoslā
              callback(vertiba) {
                const t = this.getLabelForValue(vertiba);
                return this.chart.width < 520 && t.length > 18 ? t.slice(0, 17) + "…" : t;
              },
            },
          },
        },
        plugins: {
          tooltip: {
            callbacks: {
              label: (i) => {
                const g = grupas[i.dataIndex];
                return [`P&L: ${TL.plTeksts(g.pl, valuta)}`, `Darījumi: ${g.skaits}`, `Win rate: ${TL.skaitlis(g.winRate, 1)} %`];
              },
            },
          },
        },
      },
    });
  }

  /* ---------- Lapa: tirgotāja panelis ---------- */

  TL.lapas.panelis = async function () {
    const l = TL.lietotajs;
    await TL.zimetPaneli({
      tirgotajs_id: l.id,
      valuta: l.valuta,
      saite: (d) => `darijums.html?id=${d.id}`,
    });
  };
})();
