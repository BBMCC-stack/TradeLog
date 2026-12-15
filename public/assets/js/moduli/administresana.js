/**
 * TradeLog - administrēšanas modulis (2.1.8.).
 * Lapas: lietotāji, klasifikatori, iestatījumi, rezerves kopijas, darbību žurnāls.
 * Visas izmaiņas datu slānis ieraksta darbību žurnālā (DAP-07).
 */
(function () {
  "use strict";

  const TL = window.TL;

  /* ======================================================================
   * Lietotāji
   * ==================================================================== */

  TL.lapas.lietotaji = async function () {
    const es = TL.lietotajs;
    const vieta = document.getElementById("lietotaji");
    const meklet = document.getElementById("meklet-lietotaju");
    let visi = [];

    async function ieladet() {
      visi = await TL.dati.admin.lietotaji();
      zimet();
    }

    function zimet() {
      const q = meklet.value.trim().toLowerCase();
      const saraksts = visi
        .filter((u) => !q || u.vards.toLowerCase().includes(q) || u.epasts.toLowerCase().includes(q))
        .sort((a, b) => a.vards.localeCompare(b.vards, "lv"));
      document.getElementById("lietotaju-skaits").textContent = `${saraksts.length} no ${visi.length} lietotājiem`;
      if (!saraksts.length) {
        vieta.innerHTML = `<div class="tukss"><h3>Neviens lietotājs neatbilst meklēšanai</h3><p>Pārbaudi vārdu vai e-pastu.</p></div>`;
        return;
      }
      vieta.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Lietotāji</caption>
            <thead><tr>
              <th scope="col">Vārds</th><th scope="col">E-pasts</th><th scope="col">Loma</th><th scope="col">Statuss</th>
              <th scope="col" class="sk">Darījumi</th><th scope="col">Reģistrēts</th><th scope="col">Pēdējā pieslēgšanās</th>
              <th scope="col" class="darb"><span class="slepts">Darbības</span></th>
            </tr></thead>
            <tbody>
              ${saraksts
                .map((u) => {
                  const pats = u.id === es.id;
                  return `<tr>
                    <td data-nosaukums="Vārds"><strong>${TL.esc(u.vards)}</strong>${pats ? ' <span class="zetons">Tu</span>' : ""}</td>
                    <td data-nosaukums="E-pasts">${TL.esc(u.epasts)}</td>
                    <td data-nosaukums="Loma">${TL.esc(TL.lomasNosaukums(u.loma))}</td>
                    <td data-nosaukums="Statuss">${u.statuss === "aktivs" ? '<span class="zetons zetons-pirkums">Aktīvs</span>' : '<span class="zetons zetons-pardosana">Bloķēts</span>'}</td>
                    <td data-nosaukums="Darījumi" class="sk">${u.loma === "tirgotajs" ? u.darijumi : '<span class="blavs">-</span>'}</td>
                    <td data-nosaukums="Reģistrēts">${TL.laiks.datums(u.registrets)}</td>
                    <td data-nosaukums="Pēdējā pieslēgšanās">${u.pedeja_pieslegsanas ? TL.laiks.datumsLaiks(u.pedeja_pieslegsanas) : '<span class="blavs">Nav</span>'}</td>
                    <td class="darb">${
                      pats
                        ? '<span class="blavs mazs">Savu kontu nevar bloķēt vai dzēst</span>'
                        : `<button type="button" class="poga poga-klusa poga-maza" data-bloket="${u.id}" data-vertiba="${u.statuss === "aktivs" ? 1 : 0}">${u.statuss === "aktivs" ? "Bloķēt" : "Atbloķēt"}</button>
                           <button type="button" class="poga poga-klusa poga-maza" data-dzest="${u.id}">${TL.ikonas.dzest}<span>Dzēst</span></button>`
                    }</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>`;

      vieta.querySelectorAll("[data-bloket]").forEach((p) =>
        p.addEventListener("click", async () => {
          const u = visi.find((x) => x.id === Number(p.dataset.bloket));
          const bloket = p.dataset.vertiba === "1";
          if (bloket) {
            const ja = await TL.apstiprinat({
              virsraksts: `Bloķēt lietotāju ${u.vards}?`,
              teksts: "Lietotājs vairs nevarēs pieslēgties, bet viņa dati saglabāsies. Bloķēšanu var atcelt jebkurā brīdī.",
              poga: "Bloķēt",
              bistams: true,
            });
            if (!ja) return;
          }
          try {
            await TL.dati.admin.bloket(u.id, bloket);
            TL.pazinojums(bloket ? `Lietotājs ${u.vards} bloķēts.` : `Lietotājs ${u.vards} atbloķēts.`);
            ieladet();
          } catch (k) {
            TL.paraditKludu(k);
          }
        })
      );
      vieta.querySelectorAll("[data-dzest]").forEach((p) =>
        p.addEventListener("click", async () => {
          const u = visi.find((x) => x.id === Number(p.dataset.dzest));
          const ja = await TL.apstiprinat({
            virsraksts: `Dzēst lietotāju ${u.vards}?`,
            teksts:
              u.loma === "tirgotajs"
                ? `Tiks neatgriezeniski dzēsts konts un visi lietotāja dati: ${u.darijumi} darījumi, ekrānuzņēmumi, stratēģijas un mentoru piekļuves.`
                : "Tiks neatgriezeniski dzēsts konts. Lietotāja komentāri paliks bez autora vārda.",
            poga: "Dzēst lietotāju",
            bistams: true,
          });
          if (!ja) return;
          try {
            await TL.dati.admin.dzestLietotaju(u.id);
            TL.pazinojums(`Lietotājs ${u.vards} un viņa dati dzēsti.`);
            ieladet();
          } catch (k) {
            TL.paraditKludu(k);
          }
        })
      );
    }

    meklet.addEventListener("input", zimet);

    document.getElementById("izveidot-lietotaju").addEventListener("click", () =>
      TL.formasDialogs({
        virsraksts: "Izveidot lietotāju",
        poga: "Izveidot lietotāju",
        saturs: `
          <p>Administratora kontu var izveidot tikai šeit. Pagaidu paroli nodod lietotājam, un viņš to nomaina sadaļā „Mans konts“.</p>
          <div class="lauks"><label for="u-vards">Vārds<span class="obligats" aria-hidden="true">*</span></label><input id="u-vards" name="vards" type="text" maxlength="50" autocomplete="off"></div>
          <div class="lauks"><label for="u-epasts">E-pasts<span class="obligats" aria-hidden="true">*</span></label><input id="u-epasts" name="epasts" type="email" autocomplete="off"></div>
          <div class="lauks"><label for="u-loma">Loma<span class="obligats" aria-hidden="true">*</span></label>
            <select id="u-loma" name="loma"><option value="tirgotajs">Tirgotājs</option><option value="mentors">Mentors</option><option value="administrators">Administrators</option></select></div>
          <div class="lauks"><label for="u-parole">Pagaidu parole<span class="obligats" aria-hidden="true">*</span></label><input id="u-parole" name="parole" type="text" autocomplete="off">
            <span class="palidziba">Vismaz 8 rakstzīmes, jāsatur burti un cipari.</span></div>`,
        iesniegt: async (f) => {
          const k = {};
          const vk = TL.validetVardu(f.elements.vards.value);
          if (vk) k.vards = vk;
          const ek = TL.validetEpastu(f.elements.epasts.value);
          if (ek) k.epasts = ek;
          const pk = TL.validetParoli(f.elements.parole.value);
          if (pk) k.parole = pk;
          if (Object.keys(k).length) {
            Object.entries(k).forEach(([a, t]) => TL.lauks.kluda(f, a, t));
            return false;
          }
          await TL.dati.admin.izveidotLietotaju({
            vards: f.elements.vards.value,
            epasts: f.elements.epasts.value,
            loma: f.elements.loma.value,
            parole: f.elements.parole.value,
          });
          TL.pazinojums("Lietotājs izveidots.");
          ieladet();
          return true;
        },
      })
    );

    await ieladet();
  };

  /* ======================================================================
   * Klasifikatori
   * ==================================================================== */

  TL.lapas.klasifikatori = async function () {
    const cilnes = [...document.querySelectorAll('.cilnes [role="tab"]')];
    const paneli = cilnes.map((c) => document.getElementById(c.getAttribute("aria-controls")));
    let dati;

    function izveletiesCilni(c, fokuss) {
      cilnes.forEach((x, i) => {
        const izv = x === c;
        x.setAttribute("aria-selected", String(izv));
        x.tabIndex = izv ? 0 : -1;
        paneli[i].hidden = !izv;
      });
      if (fokuss) c.focus();
    }
    cilnes.forEach((c, i) => {
      c.addEventListener("click", () => izveletiesCilni(c));
      c.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") izveletiesCilni(cilnes[(i + 1) % cilnes.length], true);
        if (e.key === "ArrowLeft") izveletiesCilni(cilnes[(i - 1 + cilnes.length) % cilnes.length], true);
      });
    });

    async function ieladet() {
      dati = await TL.dati.admin.klasifikatori();
      zimetInstrumentus();
      zimetVienkarsu("instrumentuVeidi", document.getElementById("veidu-tabula"), "instrumentu veidiem", "Izmantots instrumentiem");
      zimetVienkarsu("emocijas", document.getElementById("emociju-tabula"), "emocionālajiem stāvokļiem", "Izmantots darījumos");
    }

    const statusaZetons = (aktivs) => (aktivs ? '<span class="zetons zetons-pirkums">Aktīvs</span>' : '<span class="zetons zetons-neaktivs">Neaktīvs</span>');

    function darbibas(tabula, x) {
      return `<button type="button" class="poga poga-klusa poga-maza" data-labot="${tabula}:${x.id}">${TL.ikonas.labot}<span>Labot</span></button>
        <button type="button" class="poga poga-klusa poga-maza" data-statuss="${tabula}:${x.id}:${x.aktivs ? 0 : 1}">${x.aktivs ? "Padarīt neaktīvu" : "Aktivizēt"}</button>
        ${x.izmantots === 0 ? `<button type="button" class="poga poga-klusa poga-maza" data-dzest="${tabula}:${x.id}">${TL.ikonas.dzest}<span>Dzēst</span></button>` : ""}`;
    }

    function zimetInstrumentus() {
      const veidi = new Map(dati.instrumentuVeidi.map((v) => [v.id, v.nosaukums]));
      const saraksts = [...dati.instrumenti].sort((a, b) => Number(b.aktivs) - Number(a.aktivs) || a.nosaukums.localeCompare(b.nosaukums));
      document.getElementById("instrumentu-tabula").innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Instrumenti</caption>
            <thead><tr>
              <th scope="col">Nosaukums</th><th scope="col">Apraksts</th><th scope="col">Veids</th><th scope="col" class="sk">Punkta vērtība</th>
              <th scope="col" class="sk">Darījumi</th><th scope="col">Statuss</th><th scope="col">Pievienoja</th><th scope="col" class="darb"><span class="slepts">Darbības</span></th>
            </tr></thead>
            <tbody>${saraksts
              .map(
                (i) => `<tr>
                  <td data-nosaukums="Nosaukums"><strong>${TL.esc(i.nosaukums)}</strong></td>
                  <td data-nosaukums="Apraksts">${i.apraksts ? TL.esc(i.apraksts) : '<span class="blavs">-</span>'}</td>
                  <td data-nosaukums="Veids">${i.veids_id ? TL.esc(veidi.get(i.veids_id) || "-") : '<span class="zetons zetons-bridinajums">Nav norādīts</span>'}</td>
                  <td data-nosaukums="Punkta vērtība" class="sk">${TL.apjoms(i.punkta_vertiba)}</td>
                  <td data-nosaukums="Darījumi" class="sk">${i.izmantots}</td>
                  <td data-nosaukums="Statuss">${statusaZetons(i.aktivs)}</td>
                  <td data-nosaukums="Pievienoja">${i.autors ? `${TL.esc(i.autors)} <span class="blavs">(tirgotājs)</span>` : "Administrators"}</td>
                  <td class="darb">${darbibas("instrumenti", i)}</td>
                </tr>`
              )
              .join("")}</tbody>
          </table>
        </div>`;
    }

    function zimetVienkarsu(tabula, vieta, nosaukumam, kolonna) {
      vieta.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Saraksts ${nosaukumam}</caption>
            <thead><tr><th scope="col">Nosaukums</th><th scope="col" class="sk">${kolonna}</th><th scope="col">Statuss</th><th scope="col" class="darb"><span class="slepts">Darbības</span></th></tr></thead>
            <tbody>${dati[tabula]
              .map(
                (x) => `<tr>
                  <td data-nosaukums="Nosaukums"><strong>${TL.esc(x.nosaukums)}</strong></td>
                  <td data-nosaukums="${kolonna}" class="sk">${x.izmantots}</td>
                  <td data-nosaukums="Statuss">${statusaZetons(x.aktivs)}</td>
                  <td class="darb">${darbibas(tabula, x)}</td>
                </tr>`
              )
              .join("")}</tbody>
          </table>
        </div>`;
    }

    function instrumentaDialogs(i) {
      const veidi = dati.instrumentuVeidi.filter((v) => v.aktivs || (i && v.id === i.veids_id));
      TL.formasDialogs({
        virsraksts: i ? `Labot instrumentu ${i.nosaukums}` : "Pievienot instrumentu",
        poga: i ? "Saglabāt izmaiņas" : "Pievienot instrumentu",
        saturs: `
          <div class="lauku-rinda">
            <div class="lauks"><label for="i-nos">Nosaukums<span class="obligats" aria-hidden="true">*</span></label>
              <input id="i-nos" name="nosaukums" type="text" maxlength="20" value="${i ? TL.esc(i.nosaukums) : ""}" placeholder="Piemēram, ES"></div>
            <div class="lauks"><label for="i-veids">Veids<span class="obligats" aria-hidden="true">*</span></label>
              <select id="i-veids" name="veids_id"><option value="">Izvēlies veidu</option>
              ${veidi.map((v) => `<option value="${v.id}"${i && i.veids_id === v.id ? " selected" : ""}>${TL.esc(v.nosaukums)}</option>`).join("")}</select></div>
          </div>
          <div class="lauks"><label for="i-apr">Apraksts</label>
            <input id="i-apr" name="apraksts" type="text" maxlength="100" value="${i ? TL.esc(i.apraksts) : ""}" placeholder="Piemēram, E-mini S&amp;P 500"></div>
          <div class="lauks"><label for="i-pv">Punkta vērtība<span class="obligats" aria-hidden="true">*</span></label>
            <input id="i-pv" name="punkta_vertiba" type="text" inputmode="decimal" value="${i ? TL.esc(TL.apjoms(i.punkta_vertiba)) : "1"}">
            <span class="palidziba">Cik konta valūtas vienību ir viena cenas punkta kustība vienam kontraktam. ES = 50, MES = 5, NQ = 20. Akcijām, valūtām un kriptovalūtām 1.</span>
            ${i && i.izmantots ? `<span class="palidziba">Mainot punkta vērtību, P&amp;L tiks pārrēķināts ${i.izmantots} darījumiem.</span>` : ""}
          </div>`,
        iesniegt: async (f) => {
          const pv = TL.nolasitSkaitli(f.elements.punkta_vertiba.value);
          const k = {};
          if (!f.elements.nosaukums.value.trim()) k.nosaukums = "Ievadi instrumenta nosaukumu";
          if (!f.elements.veids_id.value) k.veids_id = "Izvēlies instrumenta veidu";
          if (pv === null) k.punkta_vertiba = "Ievadi punkta vērtību";
          else if (!(pv > 0)) k.punkta_vertiba = "Punkta vērtībai jābūt skaitlim, kas lielāks par 0";
          if (Object.keys(k).length) {
            Object.entries(k).forEach(([a, t]) => TL.lauks.kluda(f, a, t));
            return false;
          }
          await TL.dati.admin.saglabatInstrumentu({
            id: i ? i.id : null,
            nosaukums: f.elements.nosaukums.value,
            apraksts: f.elements.apraksts.value,
            veids_id: Number(f.elements.veids_id.value),
            punkta_vertiba: pv,
          });
          TL.pazinojums(i ? "Instruments saglabāts." : "Instruments pievienots.");
          ieladet();
          return true;
        },
      });
    }

    function vienkarsaDialogs(tabula, x) {
      const nos = tabula === "emocijas" ? "emocionālo stāvokli" : "instrumenta veidu";
      TL.formasDialogs({
        virsraksts: x ? `Labot ${nos}` : `Pievienot ${nos}`,
        poga: x ? "Saglabāt izmaiņas" : "Pievienot",
        saturs: `<div class="lauks"><label for="k-nos">Nosaukums<span class="obligats" aria-hidden="true">*</span></label>
          <input id="k-nos" name="nosaukums" type="text" maxlength="50" value="${x ? TL.esc(x.nosaukums) : ""}"></div>`,
        iesniegt: async (f) => {
          await TL.dati.admin.saglabatVienkarsu(tabula, { id: x ? x.id : null, nosaukums: f.elements.nosaukums.value });
          TL.pazinojums("Saglabāts.");
          ieladet();
          return true;
        },
      });
    }

    document.querySelector(".saturs").addEventListener("click", async (e) => {
      const p = e.target.closest("button");
      if (!p) return;
      if (p.dataset.labot) {
        const [tabula, id] = p.dataset.labot.split(":");
        const x = dati[tabula].find((y) => y.id === Number(id));
        if (tabula === "instrumenti") instrumentaDialogs(x);
        else vienkarsaDialogs(tabula, x);
      } else if (p.dataset.statuss) {
        const [tabula, id, aktivs] = p.dataset.statuss.split(":");
        await TL.dati.admin.mainitKlasifikatoraStatusu(tabula, Number(id), aktivs === "1");
        TL.pazinojums(aktivs === "1" ? "Vērtība aktivizēta." : "Vērtība padarīta neaktīva. Tā vairs netiek piedāvāta jaunos ierakstos.");
        ieladet();
      } else if (p.dataset.dzest) {
        const [tabula, id] = p.dataset.dzest.split(":");
        const x = dati[tabula].find((y) => y.id === Number(id));
        const ja = await TL.apstiprinat({ virsraksts: `Dzēst „${x.nosaukums}“?`, teksts: "Šī vērtība vēl nav izmantota, tāpēc to var dzēst.", poga: "Dzēst", bistams: true });
        if (!ja) return;
        try {
          await TL.dati.admin.dzestKlasifikatoru(tabula, x.id);
          TL.pazinojums("Vērtība dzēsta.");
          ieladet();
        } catch (k) {
          TL.paraditKludu(k);
        }
      } else if (p.dataset.pievienot) {
        if (p.dataset.pievienot === "instrumenti") instrumentaDialogs(null);
        else vienkarsaDialogs(p.dataset.pievienot, null);
      }
    });

    await ieladet();
  };

  /* ======================================================================
   * Iestatījumi
   * ==================================================================== */

  TL.lapas.iestatijumi = async function () {
    const forma = document.getElementById("iestatijumu-forma");
    const i = await TL.dati.admin.iestatijumi();
    const ROBEZAS = {
      ekranuznemuma_max_mb: [1, 20, "Ekrānuzņēmuma izmēram jābūt no 1 līdz 20 MB"],
      csv_max_mb: [1, 10, "CSV faila izmēram jābūt no 1 līdz 10 MB"],
      sesijas_ilgums_min: [5, 240, "Sesijas ilgumam jābūt no 5 līdz 240 minūtēm"],
      kludainie_meginajumi: [3, 20, "Mēģinājumu skaitam jābūt no 3 līdz 20"],
      blokesanas_ilgums_min: [1, 1440, "Bloķēšanas ilgumam jābūt no 1 līdz 1440 minūtēm"],
    };
    Object.keys(ROBEZAS).forEach((k) => (forma.elements[k].value = i[k]));

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const jauni = {};
      const kludas = {};
      for (const [k, [min, max, teksts]] of Object.entries(ROBEZAS)) {
        const n = TL.nolasitSkaitli(forma.elements[k].value);
        if (n === null || Number.isNaN(n) || !Number.isInteger(n) || n < min || n > max) kludas[k] = teksts;
        else jauni[k] = n;
      }
      if (TL.lauks.paraditVisas(forma, kludas)) return;
      await TL.dati.admin.saglabatIestatijumus(jauni);
      TL.pazinojums("Iestatījumi saglabāti.");
    });
  };

  /* ======================================================================
   * Rezerves kopijas (UZT-01, UZT-04)
   * ==================================================================== */

  TL.lapas["rezerves-kopijas"] = async function () {
    const vieta = document.getElementById("rezerves");

    async function zimet() {
      const r = await TL.dati.admin.rezerves();
      vieta.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Rezerves kopijas</caption>
            <thead><tr><th scope="col">Izveidota</th><th scope="col">Veids</th><th scope="col" class="sk">Izmērs</th><th scope="col" class="darb"><span class="slepts">Darbības</span></th></tr></thead>
            <tbody>${r
              .map(
                (x) => `<tr>
                  <td data-nosaukums="Izveidota"><strong>${TL.laiks.datumsLaiks(x.izveidots)}</strong></td>
                  <td data-nosaukums="Veids">${x.veids === "automatiska" ? "Automātiska" : "Manuāla"}</td>
                  <td data-nosaukums="Izmērs" class="sk">${TL.skaitlis(x.izmers_kb / 1024, 1)} MB</td>
                  <td class="darb"><button type="button" class="poga poga-maza" data-atjaunot="${x.id}" data-laiks="${TL.esc(TL.laiks.datumsLaiks(x.izveidots))}">Atjaunot datus</button></td>
                </tr>`
              )
              .join("")}</tbody>
          </table>
        </div>`;
      vieta.querySelectorAll("[data-atjaunot]").forEach((p) =>
        p.addEventListener("click", async () => {
          const ja = await TL.apstiprinat({
            virsraksts: `Atjaunot datus no kopijas ${p.dataset.laiks}?`,
            teksts: "Visi dati, kas ievadīti pēc šīs kopijas izveides, tiks zaudēti. Pirms atjaunošanas ieteicams izveidot jaunu kopiju.",
            poga: "Atjaunot datus",
            bistams: true,
          });
          if (!ja) return;
          await TL.dati.admin.atjaunotNoRezerves(p.dataset.atjaunot);
          TL.pazinojums("Prototipā dati netiek mainīti. Īstajā lietotnē šeit tiktu izpildīta datu atjaunošana.", "bridinajums");
        })
      );
    }

    document.getElementById("izveidot-kopiju").addEventListener("click", async () => {
      await TL.dati.admin.izveidotRezervi();
      TL.pazinojums("Rezerves kopija izveidota.");
      zimet();
    });
    await zimet();
  };

  /* ======================================================================
   * Darbību žurnāls (DAP-07)
   * ==================================================================== */

  TL.lapas.zurnals = async function () {
    const visi = await TL.dati.admin.zurnals();
    const forma = document.getElementById("zurnala-filtri");
    const vieta = document.getElementById("zurnals");
    const veidi = [...new Set(visi.map((z) => z.darbiba))].sort();
    forma.elements.darbiba.innerHTML = '<option value="">Visas darbības</option>' + veidi.map((v) => `<option>${TL.esc(v)}</option>`).join("");

    function zimet() {
      TL.lauks.notiritVisas(forma);
      const no = forma.elements.no.value.trim() ? TL.laiks.nolasit(forma.elements.no.value, "00:00") : null;
      const lidz = forma.elements.lidz.value.trim() ? TL.laiks.nolasit(forma.elements.lidz.value, "23:59:59") : null;
      if (no && isNaN(no)) return TL.lauks.kluda(forma, "no", "Ievadi datumu formātā dd.mm.gggg");
      if (lidz && isNaN(lidz)) return TL.lauks.kluda(forma, "lidz", "Ievadi datumu formātā dd.mm.gggg");
      if (no && lidz && lidz < no) return TL.lauks.kluda(forma, "lidz", "Beigu datums nevar būt agrāks par sākuma datumu");
      const d = forma.elements.darbiba.value;
      const saraksts = visi.filter((z) => {
        const t = new Date(z.laiks);
        return (!no || t >= no) && (!lidz || t <= lidz) && (!d || z.darbiba === d);
      });
      if (!saraksts.length) {
        vieta.innerHTML = `<div class="tukss"><h3>Šajā periodā nav ierakstu</h3><p>Maini datumus vai darbības veidu.</p></div>`;
        return;
      }
      vieta.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Administratoru darbības</caption>
            <thead><tr><th scope="col">Laiks</th><th scope="col">Administrators</th><th scope="col">Darbība</th><th scope="col">Apraksts</th></tr></thead>
            <tbody>${saraksts
              .map(
                (z) => `<tr>
                  <td data-nosaukums="Laiks" class="skaitlis">${TL.laiks.datumsLaiks(z.laiks)}</td>
                  <td data-nosaukums="Administrators">${TL.esc(z.administrators)}</td>
                  <td data-nosaukums="Darbība"><span class="zetons">${TL.esc(z.darbiba)}</span></td>
                  <td data-nosaukums="Apraksts">${TL.esc(z.apraksts)}</td>
                </tr>`
              )
              .join("")}</tbody>
          </table>
        </div>`;
    }
    forma.addEventListener("change", zimet);
    forma.addEventListener("submit", (e) => {
      e.preventDefault();
      zimet();
    });
    zimet();
  };
})();
