/**
 * TradeLog - autentifikācijas un lomu modulis (2.1.1.).
 * Lapas: pieslēgšanās, reģistrācija, "Mans konts", kļūdas lapa.
 */
(function () {
  "use strict";

  const TL = window.TL;

  /* ---------- Pieslēgšanās ---------- */

  TL.lapas.pieslegsanas = async function () {
    // Ja jau pieslēdzies, uzreiz uz savu sākumlapu
    const esosais = await TL.dati.sesija.pasreizejais();
    if (esosais) {
      location.replace(TL.sakumlapa(esosais.loma));
      return;
    }

    const forma = document.getElementById("pieslegsanas-forma");
    const epasts = forma.elements.epasts;
    const iepriekseis = TL.parametrs("epasts");
    if (iepriekseis) {
      epasts.value = iepriekseis;
      forma.elements.parole.focus();
    }

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const kludas = {};
      const ek = TL.validetEpastu(epasts.value);
      if (ek) kludas.epasts = ek;
      if (!forma.elements.parole.value) kludas.parole = "Ievadi paroli";
      if (Object.keys(kludas).length) {
        TL.lauks.paraditVisas(forma, kludas);
        return;
      }
      const poga = forma.querySelector('[type="submit"]');
      poga.disabled = true;
      try {
        const l = await TL.dati.sesija.pieslegties(epasts.value, forma.elements.parole.value);
        location.href = TL.sakumlapa(l.loma);
      } catch (k) {
        forma.elements.parole.value = "";
        TL.paraditKludu(k); // vispārīgs teksts, nenorāda, kurš lauks nepareizs
        forma.elements.parole.focus();
      } finally {
        poga.disabled = false;
      }
    });

    // Prototipa ātrā pieslēgšanās (PHP versijā šo bloku izdzēš)
    document.querySelectorAll("[data-demo]").forEach((p) =>
      p.addEventListener("click", async () => {
        const l = await TL.dati.sesija.demo(p.dataset.demo);
        location.href = TL.sakumlapa(l.loma);
      })
    );
    const parole = document.getElementById("demo-parole");
    if (parole) parole.textContent = TL.DEMO_PAROLE;
  };

  /* ---------- Reģistrācija (3. tabula) ---------- */

  TL.lapas.registracija = function () {
    const forma = document.getElementById("registracijas-forma");
    const f = forma.elements;

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const k = {};
      const vk = TL.validetVardu(f.vards.value);
      if (vk) k.vards = vk;
      const ek = TL.validetEpastu(f.epasts.value);
      if (ek) k.epasts = ek;
      const pk = TL.validetParoli(f.parole.value);
      if (pk) k.parole = pk;
      if (!f.paroles_apstiprinajums.value) k.paroles_apstiprinajums = "Ievadi paroli vēlreiz";
      else if (f.paroles_apstiprinajums.value !== f.parole.value) k.paroles_apstiprinajums = "Paroles nesakrīt. Ievadi to pašu paroli vēlreiz";
      if (!f.loma.value) k.loma = "Izvēlies, vai būsi tirgotājs vai mentors";
      if (!f.privatums.checked) k.privatums = "Lai reģistrētos, apstiprini, ka esi iepazinies ar privātuma politiku";

      if (TL.lauks.paraditVisas(forma, k)) return;

      try {
        await TL.dati.sesija.registret({
          vards: f.vards.value,
          epasts: f.epasts.value,
          parole: f.parole.value,
          loma: f.loma.value,
        });
        TL.pazinotPec("Konts izveidots. Pieslēdzies ar savu e-pastu un paroli.");
        location.href = TL.saite("index.html?epasts=" + encodeURIComponent(f.epasts.value.trim()));
      } catch (k2) {
        TL.paraditKludu(k2, forma);
      }
    });
  };

  /* ---------- Kļūdas lapa (UZT-06) ---------- */

  TL.lapas.kluda = async function () {
    const kods = TL.parametrs("kods");
    const l = await TL.dati.sesija.pasreizejais();
    const atpakal = document.getElementById("kludas-saite");
    atpakal.href = l ? TL.sakumlapa(l.loma) : TL.saite("index.html");
    atpakal.textContent = l ? "Atgriezties sākumlapā" : "Atvērt pieslēgšanās lapu";
    if (kods === "403") {
      document.getElementById("kludas-virsraksts").textContent = "Piekļuve liegta";
      document.getElementById("kludas-teksts").textContent =
        "Tev nav tiesību atvērt šo lapu. Ja domā, ka tā ir kļūda, sazinies ar administratoru.";
    } else if (kods === "404") {
      document.getElementById("kludas-virsraksts").textContent = "Lapa nav atrasta";
      document.getElementById("kludas-teksts").textContent = "Pārbaudi adresi vai atgriezies sākumlapā.";
    }
  };

  /* ---------- Mans konts ---------- */

  TL.lapas.konts = async function () {
    const l = TL.lietotajs;

    // Profils
    const profils = document.getElementById("profila-forma");
    profils.elements.vards.value = l.vards;
    profils.elements.epasts.value = l.epasts;
    document.getElementById("konta-loma").textContent = TL.lomasNosaukums(l.loma);
    document.getElementById("konta-registrets").textContent = TL.laiks.datums(l.registrets);

    profils.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(profils);
      const k = {};
      const vk = TL.validetVardu(profils.elements.vards.value);
      if (vk) k.vards = vk;
      const ek = TL.validetEpastu(profils.elements.epasts.value);
      if (ek) k.epasts = ek;
      if (TL.lauks.paraditVisas(profils, k)) return;
      try {
        const jauns = await TL.dati.konts.atjaunotProfilu({ vards: profils.elements.vards.value, epasts: profils.elements.epasts.value });
        document.querySelector(".lietotajs-info .vards").textContent = jauns.vards;
        TL.pazinojums("Profils saglabāts.");
      } catch (k2) {
        TL.paraditKludu(k2, profils);
      }
    });

    // Paroles maiņa
    const parole = document.getElementById("paroles-forma");
    parole.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(parole);
      const f = parole.elements;
      const k = {};
      if (!f.pasreizeja_parole.value) k.pasreizeja_parole = "Ievadi pašreizējo paroli";
      const pk = TL.validetParoli(f.jauna_parole.value);
      if (pk) k.jauna_parole = pk;
      if (f.jaunas_paroles_apstiprinajums.value !== f.jauna_parole.value) {
        k.jaunas_paroles_apstiprinajums = "Paroles nesakrīt. Ievadi jauno paroli vēlreiz";
      }
      if (TL.lauks.paraditVisas(parole, k)) return;
      try {
        await TL.dati.konts.mainitParoli(f.pasreizeja_parole.value, f.jauna_parole.value);
        parole.reset();
        TL.pazinojums("Parole nomainīta.");
      } catch (k2) {
        TL.paraditKludu(k2, parole);
      }
    });

    // Tirgotāja sadaļas
    const irTirgotajs = l.loma === "tirgotajs";
    document.querySelectorAll("[data-tikai-tirgotajam]").forEach((el) => (el.hidden = !irTirgotajs));
    if (irTirgotajs) {
      const valuta = document.getElementById("valutas-forma");
      valuta.elements.valuta.value = l.valuta;
      valuta.addEventListener("submit", async (e) => {
        e.preventDefault();
        await TL.dati.konts.iestatitValutu(valuta.elements.valuta.value);
        TL.pazinojums("Konta valūta saglabāta.");
      });

      document.getElementById("eksportet-visus").addEventListener("click", async () => {
        const [darijumi, v] = await Promise.all([TL.dati.darijumi.saraksts(l.id), TL.dati.vardnicas(l.id)]);
        TL.darijumuCsv(darijumi, v, "tradelog_visi_darijumi.csv");
      });
    }

    // Konta dzēšana (DAP-05)
    const dzest = document.getElementById("dzest-kontu");
    if (l.loma === "administrators") {
      dzest.disabled = true;
      document.getElementById("dzesanas-teksts").textContent =
        "Administrators nevar dzēst pats savu kontu. To var izdarīt cits administrators sadaļā „Lietotāji“.";
    }
    dzest.addEventListener("click", async () => {
      const ja = await TL.apstiprinat({
        virsraksts: "Dzēst kontu?",
        teksts: irTirgotajs
          ? "Tiks neatgriezeniski dzēsts tavs konts, visi darījumi, ekrānuzņēmumi un stratēģijas. Ja vajag, vispirms lejupielādē savus darījumus."
          : "Tiks neatgriezeniski dzēsts tavs konts. Tavi komentāri pie tirgotāju darījumiem paliks bez autora vārda.",
        poga: "Dzēst kontu",
        bistams: true,
      });
      if (!ja) return;
      try {
        await TL.dati.konts.dzestSavuKontu();
        TL.pazinotPec("Konts un visi tā dati dzēsti.");
        location.href = TL.saite("index.html");
      } catch (k) {
        TL.paraditKludu(k);
      }
    });
  };
})();
