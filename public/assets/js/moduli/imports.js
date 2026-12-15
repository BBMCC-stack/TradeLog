/**
 * TradeLog - datu importa modulis (2.1.6.).
 *
 * 1. solis: faila izvēle un pārbaude (CSV, līdz 2 MB, nav tukšs).
 * 2. solis: kolonnu atbilstība sistēmas laukiem un stratēģijas izvēle.
 * 3. solis: katras rindas pārbaude (tie paši noteikumi kā formā), dublikāti,
 *           priekšskatījums un apstiprinājums.
 *
 * Prototipā fails tiek apstrādāts pārlūkā. PHP versijā to pašu dara serveris
 * (fgetcsv), un pārlūks tikai parāda rezultātu.
 */
(function () {
  "use strict";

  const TL = window.TL;

  /** Sistēmas lauki, kuriem lietotājs norāda kolonnu. */
  const LAUKI = [
    { id: "instruments", nosaukums: "Instruments", obligats: true, minejumi: ["instruments", "instrument", "symbol", "simbols", "contract", "ticker"] },
    { id: "virziens", nosaukums: "Virziens", obligats: true, minejumi: ["virziens", "direction", "side", "buy/sell", "b/s", "long/short"] },
    { id: "ieejas_laiks", nosaukums: "Ieejas datums un laiks", obligats: true, minejumi: ["ieejas laiks", "ieejas datums", "entry time", "entry date", "open time", "opened", "buy time"] },
    { id: "ieejas_cena", nosaukums: "Ieejas cena", obligats: true, minejumi: ["ieejas cena", "entry price", "open price", "entry", "avg entry"] },
    { id: "izejas_laiks", nosaukums: "Izejas datums un laiks", obligats: false, minejumi: ["izejas laiks", "izejas datums", "exit time", "exit date", "close time", "closed"] },
    { id: "izejas_cena", nosaukums: "Izejas cena", obligats: false, minejumi: ["izejas cena", "exit price", "close price", "exit", "avg exit"] },
    { id: "apjoms", nosaukums: "Apjoms", obligats: true, minejumi: ["apjoms", "qty", "quantity", "size", "contracts", "volume", "daudzums"] },
    { id: "komisija", nosaukums: "Komisija", obligats: false, minejumi: ["komisija", "commission", "commissions", "fees", "fee"] },
  ];

  const bezDiakritikas = (t) =>
    String(t || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .trim();

  /* ---------- CSV nolasīšana ---------- */

  /** Nosaka atdalītāju pēc pirmās rindas (semikols, komats vai tabulācija). */
  function noteiktAtdalitaju(teksts) {
    const pirma = teksts.split(/\r?\n/)[0] || "";
    const skaits = (z) => {
      let n = 0, pedinas = false;
      for (const c of pirma) {
        if (c === '"') pedinas = !pedinas;
        else if (c === z && !pedinas) n++;
      }
      return n;
    };
    return [";", ",", "\t"].map((z) => [z, skaits(z)]).sort((a, b) => b[1] - a[1])[0][0];
  }

  /** Vienkāršs CSV parsētājs ar pēdiņu atbalstu. */
  function parsetCsv(teksts, atd) {
    const rindas = [];
    let rinda = [], lauks = "", pedinas = false;
    for (let i = 0; i < teksts.length; i++) {
      const c = teksts[i];
      if (pedinas) {
        if (c === '"' && teksts[i + 1] === '"') { lauks += '"'; i++; }
        else if (c === '"') pedinas = false;
        else lauks += c;
      } else if (c === '"') pedinas = true;
      else if (c === atd) { rinda.push(lauks); lauks = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && teksts[i + 1] === "\n") i++;
        rinda.push(lauks);
        rindas.push(rinda);
        rinda = [];
        lauks = "";
      } else lauks += c;
    }
    if (lauks !== "" || rinda.length) {
      rinda.push(lauks);
      rindas.push(rinda);
    }
    return rindas.filter((r) => r.some((x) => x.trim() !== ""));
  }

  /** Nolasa failu kā UTF-8; ja neizdodas, kā Windows-1257 (Baltijas Excel). */
  async function nolasitTekstu(fails) {
    const buf = await fails.arrayBuffer();
    let t = new TextDecoder("utf-8").decode(buf);
    if (t.includes("�")) {
      try {
        t = new TextDecoder("windows-1257").decode(buf);
      } catch (e) {
        /* paliek UTF-8 */
      }
    }
    return t.replace(/^﻿/, "");
  }

  /** Datums un laiks vienā šūnā: "27.10.2026 16:42", "2026-10-27T16:42:00" u.c. (SPE-05) */
  function nolasitDatumuLaiku(teksts) {
    const t = String(teksts || "").trim();
    if (!t) return null;
    const m = t.match(/^(\S+?)[\sT]+(\d{1,2}:\d{2}(?::\d{2})?)(?:\.\d+)?Z?$/);
    if (!m) return new Date(NaN);
    return TL.laiks.nolasit(m[1], m[2]);
  }

  function nolasitVirzienu(teksts) {
    const t = bezDiakritikas(teksts);
    if (["buy", "b", "long", "pirkums", "pirksana", "gara", "bot"].includes(t)) return "pirkums";
    if (["sell", "s", "short", "pardosana", "isa", "sld"].includes(t)) return "pardosana";
    return t ? "nezinams" : null;
  }

  /* ---------- Lapa ---------- */

  TL.lapas.imports = async function () {
    const l = TL.lietotajs;
    const v = await TL.dati.vardnicas(l.id);
    const maxMb = (v.iestatijumi && v.iestatijumi.csv_max_mb) || 2;
    const soli = [...document.querySelectorAll(".soli li")];
    const sadalas = [1, 2, 3, 4].map((n) => document.getElementById("solis-" + n));
    let galva = [], dati = [], parbauditas = [], failaNosaukums = "";

    document.getElementById("csv-limits").textContent = `CSV fails līdz ${maxMb} MB.`;

    function radit(n, fokuss = true) {
      sadalas.forEach((s, i) => (s.hidden = i !== n - 1));
      soli.forEach((li, i) => {
        li.classList.toggle("pabeigts", i < n - 1);
        if (i === Math.min(n, 3) - 1 && n < 4) li.setAttribute("aria-current", "step");
        else li.removeAttribute("aria-current");
        if (n === 4) li.classList.add("pabeigts");
      });
      const virsraksts = sadalas[n - 1].querySelector("h2");
      if (virsraksts && fokuss) {
        virsraksts.tabIndex = -1;
        virsraksts.focus();
      }
    }

    /* 1. solis: fails */
    const failaForma = document.getElementById("faila-forma");
    failaForma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(failaForma);
      const fails = failaForma.elements.fails.files[0];
      const kluda = (t) => TL.lauks.paraditVisas(failaForma, { fails: t });
      if (!fails) return kluda("Izvēlies CSV failu");
      if (!/\.(csv|txt)$/i.test(fails.name)) return kluda("Fails nav CSV formātā. Izvēlies failu ar paplašinājumu .csv");
      if (fails.size === 0) return kluda("Fails ir tukšs. Izvēlies failu ar darījumiem");
      if (fails.size > maxMb * 1024 * 1024) return kluda(`Fails ir lielāks par ${maxMb} MB. Sadali to vairākos failos`);

      const teksts = await nolasitTekstu(fails);
      const rindas = parsetCsv(teksts, noteiktAtdalitaju(teksts));
      if (rindas.length < 2) return kluda("Failā nav datu rindu. Pirmajā rindā jābūt kolonnu nosaukumiem, zem tās - darījumiem");
      if (rindas[0].length < 2) return kluda("Neizdevās atpazīt kolonnas. Pārbaudi, vai fails ir CSV formātā");

      failaNosaukums = fails.name;
      galva = rindas[0].map((x) => x.trim());
      dati = rindas.slice(1);
      sagatavotAtbilstibu();
      radit(2);
    });

    /* 2. solis: kolonnu atbilstība */
    const atbForma = document.getElementById("atbilstibas-forma");

    function sagatavotAtbilstibu() {
      document.getElementById("faila-info").textContent = `${failaNosaukums}: ${galva.length} kolonnas, ${dati.length} rindas`;
      const normGalva = galva.map(bezDiakritikas);
      const aiznemtas = new Set();
      document.getElementById("atbilstibas-rindas").innerHTML = LAUKI.map((lauks) => {
        let minets = normGalva.findIndex((g, i) => !aiznemtas.has(i) && lauks.minejumi.includes(g));
        if (minets < 0) minets = normGalva.findIndex((g, i) => !aiznemtas.has(i) && lauks.minejumi.some((m) => m.length > 3 && g.includes(m)));
        if (minets >= 0) aiznemtas.add(minets);
        const id = "kol-" + lauks.id;
        return `<tr>
          <td data-nosaukums="Lauks"><label for="${id}">${lauks.nosaukums}${lauks.obligats ? '<span class="obligats" aria-hidden="true">*</span>' : ""}</label></td>
          <td data-nosaukums="Kolonna faila">
            <div class="lauks" data-lauks="${lauks.id}">
              <select id="${id}" name="${lauks.id}"${lauks.obligats ? " required" : ""}>
                <option value="">${lauks.obligats ? "Izvēlies kolonnu" : "Nav failā"}</option>
                ${galva.map((g, i) => `<option value="${i}"${i === minets ? " selected" : ""}>${TL.esc(g || `Kolonna ${i + 1}`)}</option>`).join("")}
              </select>
            </div>
          </td>
          <td data-nosaukums="Piemērs" class="blavs" data-piemers="${lauks.id}"></td>
        </tr>`;
      }).join("");

      const strat = v.strategijas.filter((s) => s.aktivs);
      atbForma.elements.strategija_id.innerHTML =
        '<option value="">Izvēlies stratēģiju</option>' + strat.map((s) => `<option value="${s.id}">${TL.esc(s.nosaukums)}</option>`).join("");
      atjaunotPiemerus();
    }

    function atjaunotPiemerus() {
      const pirma = dati[0] || [];
      LAUKI.forEach((lauks) => {
        const sel = atbForma.elements[lauks.id];
        const sunas = atbForma.querySelector(`[data-piemers="${lauks.id}"]`);
        sunas.textContent = sel.value === "" ? "-" : pirma[Number(sel.value)] || "(tukšs)";
      });
    }
    atbForma.addEventListener("change", atjaunotPiemerus);
    document.getElementById("atpakal-1").addEventListener("click", () => radit(1));

    atbForma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(atbForma);
      const k = {};
      LAUKI.filter((x) => x.obligats && atbForma.elements[x.id].value === "").forEach((x) => (k[x.id] = `Norādi kolonnu laukam „${x.nosaukums}“`));
      if (!atbForma.elements.strategija_id.value) k.strategija_id = "Izvēlies stratēģiju, ko piešķirt importētajiem darījumiem";
      if (TL.lauks.paraditVisas(atbForma, k)) return;
      await parbauditRindas();
      radit(3);
    });

    /* 3. solis: rindu pārbaude un priekšskatījums */
    async function parbauditRindas() {
      const kol = {};
      LAUKI.forEach((x) => (kol[x.id] = atbForma.elements[x.id].value === "" ? null : Number(atbForma.elements[x.id].value)));
      const strategija_id = Number(atbForma.elements.strategija_id.value);
      const esosie = new Set(await TL.dati.darijumi.esosieAtslegas());
      const failaAtslegas = new Set();
      const instrPecNos = new Map(v.instrumenti.filter((i) => i.aktivs).map((i) => [i.nosaukums.toLowerCase(), i]));
      const sunas = (rinda, lauks) => (kol[lauks] === null ? "" : (rinda[kol[lauks]] || "").trim());

      parbauditas = dati.map((rinda, idx) => {
        const nr = idx + 2; // 1. rinda ir galvene
        const instrTeksts = sunas(rinda, "instruments");
        let inst = instrPecNos.get(instrTeksts.toLowerCase());
        if (!inst) {
          // Futures līguma mēnesis, piem., ESZ6 -> ES
          const m = instrTeksts.toUpperCase().match(/^([A-Z0-9]+?)[FGHJKMNQUVXZ]\d{1,2}$/);
          if (m) inst = instrPecNos.get(m[1].toLowerCase());
        }
        const virzTeksts = sunas(rinda, "virziens");
        const virziens = nolasitVirzienu(virzTeksts);
        const d = {
          instruments: instrTeksts,
          virziens: virziens === "nezinams" ? null : virziens,
          ieejas_laiks: nolasitDatumuLaiku(sunas(rinda, "ieejas_laiks")),
          ieejas_cena: TL.nolasitSkaitli(sunas(rinda, "ieejas_cena")),
          izejas_laiks: nolasitDatumuLaiku(sunas(rinda, "izejas_laiks")),
          izejas_cena: TL.nolasitSkaitli(sunas(rinda, "izejas_cena")),
          apjoms: TL.nolasitSkaitli(sunas(rinda, "apjoms")),
          komisija: TL.nolasitSkaitli(sunas(rinda, "komisija")),
          stop_loss: null,
          take_profit: null,
          strategija_id,
          piezimes: "",
        };
        if (d.apjoms !== null && d.apjoms < 0) d.apjoms = Math.abs(d.apjoms); // daži brokeri pārdošanu raksta ar mīnusu
        if (d.komisija !== null && d.komisija < 0) d.komisija = Math.abs(d.komisija);

        const kludas = TL.validetDarijumu(d, { bezStrategijas: true });
        if (virziens === "nezinams") kludas.virziens = `Nezināms virziens „${virzTeksts}“ (gaidīts: Buy/Sell, Long/Short, Pirkšana/Pārdošana)`;
        if (instrTeksts && !inst) kludas.instruments = `Instruments „${instrTeksts}“ nav sarakstā. Pievieno to darījuma formā vai lūdz administratoram`;

        let dublikats = false;
        if (!Object.keys(kludas).length) {
          const atsl = `${inst.id}|${d.ieejas_laiks.getTime()}|${d.ieejas_cena}`;
          if (esosie.has(atsl)) dublikats = "Dublikāts: šis darījums jau ir ievadīts";
          else if (failaAtslegas.has(atsl)) dublikats = "Dublikāts: tāda pati rinda jau ir failā";
          failaAtslegas.add(atsl);
        }
        const iemesli = Object.values(kludas);
        if (dublikats) iemesli.push(dublikats);
        const derigs = iemesli.length === 0;
        return {
          nr,
          derigs,
          iemesli,
          inst,
          d,
          pl: derigs ? TL.aprekini.pl({ ...d, komisija: d.komisija || 0 }, inst.punkta_vertiba) : null,
        };
      });

      const derigas = parbauditas.filter((r) => r.derigs);
      const izlaistas = parbauditas.length - derigas.length;
      document.getElementById("parbaudes-kopsavilkums").innerHTML = `
        <span class="zetons zetons-pirkums">${derigas.length} derīgas</span>
        <span class="zetons ${izlaistas ? "zetons-pardosana" : ""}">${izlaistas} tiks izlaistas</span>`;
      const apst = document.getElementById("apstiprinat-importu");
      apst.disabled = derigas.length === 0;
      apst.textContent = derigas.length === 1 ? "Importēt 1 darījumu" : `Importēt ${derigas.length} darījumus`;

      document.getElementById("prieksskats").innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Importa priekšskatījums</caption>
            <thead><tr>
              <th scope="col">Rinda</th><th scope="col">Instruments</th><th scope="col">Virziens</th>
              <th scope="col">Ieeja</th><th scope="col">Izeja</th>
              <th scope="col" class="sk">Apjoms</th><th scope="col" class="sk">P&amp;L</th><th scope="col">Iemesls</th>
            </tr></thead>
            <tbody>
              ${parbauditas
                .map((r) => {
                  const d = r.d;
                  const laiks = (x) => (x instanceof Date && !isNaN(x) ? TL.laiks.datumsLaiks(x) : '<span class="blavs">-</span>');
                  const sk = (x, fn) => (typeof x === "number" && isFinite(x) ? fn(x) : '<span class="blavs">-</span>');
                  return `<tr data-rezultats="${r.derigs ? (r.pl === null ? "atverts" : r.pl > 0 ? "pelna" : "zaudejumi") : "zaudejumi"}">
                    <td data-nosaukums="Rinda">${r.nr} ${r.derigs ? '<span class="zetons zetons-pirkums">Derīga</span>' : '<span class="zetons zetons-pardosana">Izlaista</span>'}</td>
                    <td data-nosaukums="Instruments">${TL.esc(r.inst ? r.inst.nosaukums : d.instruments || "-")}</td>
                    <td data-nosaukums="Virziens">${d.virziens ? TL.virzienaZetons(d.virziens) : '<span class="blavs">-</span>'}</td>
                    <td data-nosaukums="Ieeja" class="laika-kol">${laiks(d.ieejas_laiks)}<span class="apaksrinda">${sk(d.ieejas_cena, TL.cena)}</span></td>
                    <td data-nosaukums="Izeja" class="laika-kol">${laiks(d.izejas_laiks)}<span class="apaksrinda">${sk(d.izejas_cena, TL.cena)}</span></td>
                    <td data-nosaukums="Apjoms" class="sk">${sk(d.apjoms, TL.apjoms)}</td>
                    <td data-nosaukums="P&amp;L" class="sk">${r.derigs ? (r.pl === null ? '<span class="zetons zetons-atverts">Atvērts</span>' : TL.plHtml(r.pl, l.valuta)) : '<span class="blavs">-</span>'}</td>
                    <td data-nosaukums="Iemesls" class="iemesla-kol">${r.iemesli.length ? TL.esc(r.iemesli.join("; ")) : '<span class="blavs">-</span>'}</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>`;
    }

    document.getElementById("atpakal-2").addEventListener("click", () => radit(2));
    document.getElementById("atcelt-importu").addEventListener("click", () => {
      // Ja imports netiek apstiprināts, nekas netiek saglabāts
      failaForma.reset();
      TL.pazinojums("Imports atcelts. Nekas netika saglabāts.", "bridinajums");
      radit(1);
    });

    document.getElementById("apstiprinat-importu").addEventListener("click", async () => {
      const derigas = parbauditas.filter((r) => r.derigs);
      try {
        const n = await TL.dati.darijumi.importet(
          derigas.map((r) => ({
            instruments_id: r.inst.id,
            virziens: r.d.virziens,
            ieejas_laiks: r.d.ieejas_laiks.toISOString(),
            ieejas_cena: r.d.ieejas_cena,
            izejas_laiks: r.d.izejas_laiks ? r.d.izejas_laiks.toISOString() : null,
            izejas_cena: r.d.izejas_cena,
            apjoms: r.d.apjoms,
            stop_loss: null,
            take_profit: null,
            komisija: r.d.komisija || 0,
            strategija_id: r.d.strategija_id,
            emocionalais_stavoklis_id: null,
          }))
        );
        const izlaistas = parbauditas.filter((r) => !r.derigs);
        document.getElementById("rezultats-virsraksts").textContent = `Importēti ${n} ${n === 1 ? "darījums" : "darījumi"}, izlaistas ${izlaistas.length} ${izlaistas.length === 1 ? "rinda" : "rindas"}`;
        document.getElementById("izlaistas").innerHTML = izlaistas.length
          ? `<h3>Izlaistās rindas</h3><ul>${izlaistas.map((r) => `<li><strong>${r.nr}. rinda:</strong> ${TL.esc(r.iemesli.join("; "))}</li>`).join("")}</ul>`
          : "";
        radit(4);
      } catch (k) {
        TL.paraditKludu(k);
      }
    });

    document.getElementById("importet-vel").addEventListener("click", () => {
      failaForma.reset();
      radit(1);
    });

    radit(1, false);
  };
})();
