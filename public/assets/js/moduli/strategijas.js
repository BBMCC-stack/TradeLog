/**
 * TradeLog - tirgotāja stratēģiju saraksts (daļa no darījumu pārvaldības moduļa).
 *
 * 1. tabula: "Veidot savu stratēģiju sarakstu". Stratēģiju, kas jau izmantota
 * darījumos, nevar dzēst - to var tikai padarīt neaktīvu (tāpat kā klasifikatorus 2.1.8.).
 */
(function () {
  "use strict";

  const TL = window.TL;

  TL.lapas.strategijas = async function () {
    const l = TL.lietotajs;
    const forma = document.getElementById("strategijas-forma");
    const vieta = document.getElementById("strategiju-saraksts");

    async function zimet() {
      const s = await TL.dati.strategijas.saraksts();
      if (!s.length) {
        vieta.innerHTML = `<div class="tukss"><h3>Tev vēl nav stratēģiju</h3><p>Pievieno vismaz vienu stratēģiju - bez tās nevar saglabāt darījumu.</p></div>`;
        return;
      }
      s.sort((a, b) => Number(b.aktivs) - Number(a.aktivs) || a.nosaukums.localeCompare(b.nosaukums, "lv"));
      vieta.innerHTML = `
        <div class="tabulas-ietvars kartites">
          <table class="tabula">
            <caption class="slepts">Manas stratēģijas</caption>
            <thead><tr><th scope="col">Nosaukums</th><th scope="col">Statuss</th><th scope="col" class="sk">Darījumi</th><th scope="col" class="sk">Kopējais P&amp;L</th><th scope="col" class="darb"><span class="slepts">Darbības</span></th></tr></thead>
            <tbody>
              ${s
                .map(
                  (x) => `<tr>
                    <td data-nosaukums="Nosaukums"><strong>${TL.esc(x.nosaukums)}</strong></td>
                    <td data-nosaukums="Statuss">${x.aktivs ? '<span class="zetons zetons-pirkums">Aktīva</span>' : '<span class="zetons zetons-neaktivs">Neaktīva</span>'}</td>
                    <td data-nosaukums="Darījumi" class="sk">${x.skaits}</td>
                    <td data-nosaukums="Kopējais P&amp;L" class="sk">${x.skaits ? TL.plHtml(x.pl, l.valuta) : '<span class="blavs">-</span>'}</td>
                    <td class="darb">
                      <button type="button" class="poga poga-klusa poga-maza" data-parsaukt="${x.id}" data-nos="${TL.esc(x.nosaukums)}">${TL.ikonas.labot}<span>Pārsaukt</span></button>
                      <button type="button" class="poga poga-klusa poga-maza" data-statuss="${x.id}" data-aktivs="${x.aktivs ? 0 : 1}">${x.aktivs ? "Padarīt neaktīvu" : "Aktivizēt"}</button>
                      ${x.skaits === 0 ? `<button type="button" class="poga poga-klusa poga-maza" data-dzest="${x.id}" data-nos="${TL.esc(x.nosaukums)}">${TL.ikonas.dzest}<span>Dzēst</span></button>` : ""}
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <p class="blavs mazs tabulas-piezime">Neaktīvas stratēģijas nav redzamas jauna darījuma formā, bet vecie darījumi tās saglabā. Stratēģiju, kas izmantota darījumos, nevar dzēst.</p>`;

      vieta.querySelectorAll("[data-parsaukt]").forEach((p) =>
        p.addEventListener("click", () =>
          TL.formasDialogs({
            virsraksts: "Pārsaukt stratēģiju",
            poga: "Saglabāt",
            saturs: `<div class="lauks"><label for="d-nos">Nosaukums<span class="obligats" aria-hidden="true">*</span></label>
              <input id="d-nos" name="nosaukums" type="text" maxlength="50" value="${TL.esc(p.dataset.nos)}" required></div>`,
            iesniegt: async (f) => {
              await TL.dati.strategijas.parsaukt(p.dataset.parsaukt, f.elements.nosaukums.value);
              TL.pazinojums("Stratēģija pārsaukta.");
              zimet();
              return true;
            },
          })
        )
      );
      vieta.querySelectorAll("[data-statuss]").forEach((p) =>
        p.addEventListener("click", async () => {
          await TL.dati.strategijas.mainitStatusu(p.dataset.statuss, p.dataset.aktivs === "1");
          TL.pazinojums(p.dataset.aktivs === "1" ? "Stratēģija aktivizēta." : "Stratēģija padarīta neaktīva.");
          zimet();
        })
      );
      vieta.querySelectorAll("[data-dzest]").forEach((p) =>
        p.addEventListener("click", async () => {
          const ja = await TL.apstiprinat({ virsraksts: `Dzēst stratēģiju „${p.dataset.nos}“?`, poga: "Dzēst", bistams: true });
          if (!ja) return;
          try {
            await TL.dati.strategijas.dzest(p.dataset.dzest);
            TL.pazinojums("Stratēģija dzēsta.");
            zimet();
          } catch (k) {
            TL.paraditKludu(k);
          }
        })
      );
    }

    forma.addEventListener("submit", async (e) => {
      e.preventDefault();
      TL.lauks.notiritVisas(forma);
      try {
        await TL.dati.strategijas.pievienot(forma.elements.nosaukums.value);
        forma.reset();
        TL.pazinojums("Stratēģija pievienota.");
        zimet();
      } catch (k) {
        TL.paraditKludu(k, forma);
      }
    });

    await zimet();
  };
})();
