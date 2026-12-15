/**
 * TradeLog - mentora piekļuves un komentāru modulis (2.1.7.).
 *
 * Tirgotājam: piekļuves piešķiršana un atsaukšana.
 * Mentoram: tirgotāju saraksts un tirgotāja panelis skatīšanās režīmā.
 * Komentāru sadaļa atrodas darijumi.js (TL.komentaruSadala), jo tā ir darījuma skatā.
 */
(function () {
  "use strict";

  const TL = window.TL;

  /* ---------- Tirgotājs: mentora piekļuve ---------- */

  TL.lapas.mentori = async function () {
    const forma = document.getElementById("piekluves-forma");
    const saraksts = document.getElementById("mentoru-saraksts");

    async function zimet() {
      const mentori = await TL.dati.mentori.mani();
      if (!mentori.length) {
        saraksts.innerHTML = `<div class="tukss"><h3>Piekļuve nav piešķirta nevienam mentoram</h3>
          <p>Ievadi mentora e-pastu augstāk. Mentoram jau jābūt reģistrētam TradeLog ar mentora lomu.</p></div>`;
        return;
      }
      saraksts.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Mentori ar piekļuvi</caption>
            <thead><tr><th scope="col">Mentors</th><th scope="col">E-pasts</th><th scope="col">Piekļuve kopš</th><th scope="col" class="darb"><span class="slepts">Darbības</span></th></tr></thead>
            <tbody>
              ${mentori
                .map(
                  (m) => `<tr>
                    <td data-nosaukums="Mentors"><strong>${TL.esc(m.vards)}</strong></td>
                    <td data-nosaukums="E-pasts">${TL.esc(m.epasts)}</td>
                    <td data-nosaukums="Piekļuve kopš">${TL.laiks.datums(m.pieskirts)}</td>
                    <td class="darb"><button type="button" class="poga poga-bistama poga-maza" data-atsaukt="${m.mentors_id}" data-vards="${TL.esc(m.vards)}">Atsaukt piekļuvi</button></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`;
      saraksts.querySelectorAll("[data-atsaukt]").forEach((p) =>
        p.addEventListener("click", async () => {
          const ja = await TL.apstiprinat({
            virsraksts: `Atsaukt piekļuvi mentoram ${p.dataset.vards}?`,
            teksts: "Mentors vairs neredzēs tavus darījumus un pārskatus. Jau pievienotie komentāri saglabāsies.",
            poga: "Atsaukt piekļuvi",
            bistams: true,
          });
          if (!ja) return;
          await TL.dati.mentori.atsaukt(p.dataset.atsaukt);
          TL.pazinojums("Piekļuve atsaukta.");
          zimet();
        })
      );
    }

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      const ek = TL.validetEpastu(forma.elements.epasts.value);
      if (ek) return TL.lauks.paraditVisas(forma, { epasts: ek });
      try {
        const m = await TL.dati.mentori.pieskirt(forma.elements.epasts.value);
        forma.reset();
        TL.pazinojums(`Piekļuve piešķirta: ${m.vards}.`);
        zimet();
      } catch (k) {
        TL.paraditKludu(k, forma);
      }
    });

    await zimet();
  };

  /* ---------- Mentors: tirgotāju saraksts ---------- */

  TL.lapas.tirgotaji = async function () {
    const t = await TL.dati.mentori.manitirgotaji();
    const vieta = document.getElementById("tirgotaji");
    document.getElementById("mentora-epasts").textContent = TL.lietotajs.epasts;
    if (!t.length) {
      vieta.innerHTML = `<div class="tukss"><h3>Neviens tirgotājs vēl nav piešķīris tev piekļuvi</h3>
        <p>Pastāsti tirgotājam savu e-pastu (${TL.esc(TL.lietotajs.epasts)}). Viņš to ievadīs sadaļā „Mentora piekļuve“, un viņa darījumi parādīsies šeit.</p></div>`;
      return;
    }
    vieta.innerHTML = `<div class="tirgotaju-saraksts">${t
      .map(
        (x) => `<article class="tirgotaja-karte">
          <div class="augsa">
            <span class="avatars" aria-hidden="true">${TL.esc(TL.iniciali(x.vards))}</span>
            <div>
              <h2 class="kartes-virsraksts">${TL.esc(x.vards)}</h2>
              <span class="blavs mazs">Piekļuve kopš ${TL.laiks.datums(x.pieskirts)}</span>
            </div>
          </div>
          <dl>
            <div><dt>Šomēnes P&amp;L</dt><dd>${x.menesaSkaits ? TL.plHtml(x.menesaPl, x.valuta) : '<span class="blavs">Nav datu</span>'}</dd></div>
            <div><dt>Win rate</dt><dd>${x.menesaWinRate === null ? '<span class="blavs">-</span>' : TL.skaitlis(x.menesaWinRate, 1) + " %"}</dd></div>
            <div><dt>Darījumi</dt><dd>${x.menesaSkaits}</dd></div>
          </dl>
          <p class="blavs mazs">Pēdējais darījums: ${x.pedejais ? TL.laiks.datumsLaiks(x.pedejais) : "nav"}</p>
          <a class="poga poga-galvena" href="tirgotajs.html?id=${x.id}">Skatīt darījumus</a>
        </article>`
      )
      .join("")}</div>`;
  };

  /* ---------- Mentors: tirgotāja panelis skatīšanās režīmā ---------- */

  TL.lapas["mentors-tirgotajs"] = async function () {
    const id = Number(TL.parametrs("id"));
    let t;
    try {
      t = await TL.dati.mentori.tirgotajs(id);
    } catch (e) {
      location.replace(TL.saite("kluda.html?kods=403"));
      return;
    }
    document.title = `${t.vards} - TradeLog`;
    document.getElementById("tirgotaja-vards").textContent = t.vards;
    document.getElementById("skatisanas-tirgotajs").textContent = t.vards;
    await TL.zimetPaneli({
      tirgotajs_id: t.id,
      valuta: t.valuta,
      saite: (d) => `darijums.html?id=${d.id}`,
      pilnaTabula: true,
    });
  };
})();
