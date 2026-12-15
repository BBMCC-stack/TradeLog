/**
 * TradeLog - darījuma datu pārbaude (4. tabula).
 *
 * Izmanto gan darījuma formā (2.1.2., 2.1.3.), gan CSV importā (2.1.6.), lai
 * noteikumi būtu vienādi. PHP pusē tie paši noteikumi jāatkārto validacija.php,
 * jo klienta pārbaudi var apiet.
 *
 * Ieejā gaida jau nolasītas vērtības:
 *   skaitļi:  number, null (tukšs) vai NaN (nav skaitlis);
 *   laiki:    Date, null (tukšs) vai Invalid Date (nepareizs formāts);
 *   teksti:   string.
 */
(function () {
  "use strict";

  const TL = (window.TL = window.TL || {});

  const irNederigsLaiks = (x) => x instanceof Date && isNaN(x.getTime());

  /**
   * @param {object} d darījuma dati
   * @param {{bezStrategijas?:boolean}} [opcijas] importā stratēģiju izvēlas visam failam
   * @returns {Object<string,string>} kļūdas pēc lauka nosaukuma; tukšs objekts, ja viss pareizi
   */
  TL.validetDarijumu = function (d, opcijas = {}) {
    const k = {};

    if (!d.instruments) k.instruments = "Izvēlies instrumentu no saraksta vai ieraksti jaunu";
    if (d.virziens !== "pirkums" && d.virziens !== "pardosana") k.virziens = "Izvēlies virzienu: pirkšana vai pārdošana";

    // Ieejas laiks
    if (d.ieejas_laiks === null) k.ieeja = "Ievadi ieejas datumu un laiku";
    else if (irNederigsLaiks(d.ieejas_laiks)) k.ieeja = "Ievadi datumu formātā dd.mm.gggg un laiku formātā hh:mm";
    else if (d.ieejas_laiks.getTime() > Date.now()) k.ieeja = "Ieejas laiks nevar būt nākotnē";

    pozitivs(k, "ieejas_cena", d.ieejas_cena, "Ieejas cenai", true);

    // Izeja: abi lauki kopā vai neviens (tukšs = atvērts darījums)
    const irIzejasLaiks = d.izejas_laiks !== null;
    const irIzejasCena = d.izejas_cena !== null;
    if (irIzejasLaiks && irNederigsLaiks(d.izejas_laiks)) {
      k.izeja = "Ievadi datumu formātā dd.mm.gggg un laiku formātā hh:mm";
    } else if (irIzejasLaiks && !k.ieeja && d.izejas_laiks < d.ieejas_laiks) {
      k.izeja = "Izejas laiks nevar būt agrāks par ieejas laiku";
    } else if (irIzejasCena && !irIzejasLaiks) {
      k.izeja = "Ievadi izejas datumu un laiku vai notīri izejas cenu";
    }
    if (irIzejasLaiks && !irIzejasCena) k.izejas_cena = "Ievadi izejas cenu vai notīri izejas laiku";
    else pozitivs(k, "izejas_cena", d.izejas_cena, "Izejas cenai", false);

    pozitivs(k, "apjoms", d.apjoms, "Apjomam", true);
    pozitivs(k, "stop_loss", d.stop_loss, "Stop-loss cenai", false);
    pozitivs(k, "take_profit", d.take_profit, "Take-profit cenai", false);

    if (d.komisija !== null && d.komisija !== undefined) {
      if (Number.isNaN(d.komisija)) k.komisija = "Komisijai jābūt skaitlim, piemēram, 4,10";
      else if (d.komisija < 0) k.komisija = "Komisija nevar būt mazāka par 0";
    }

    if (!opcijas.bezStrategijas && !d.strategija_id) k.strategija_id = "Izvēlies stratēģiju";

    if ((d.piezimes || "").length > 2000) {
      k.piezimes = `Piezīmes var būt līdz 2000 rakstzīmēm (tagad ${d.piezimes.length})`;
    }
    return k;
  };

  /** Kļūdu teksti skaitļu laukiem (VAL-04: norāda, kā labot). */
  const SKAITLU_TEKSTI = {
    ieejas_cena: { tukss: "Ievadi ieejas cenu", nav: "Ieejas cenai jābūt skaitlim, piemēram, 6612,25", maz: "Ieejas cenai jābūt lielākai par 0" },
    izejas_cena: { nav: "Izejas cenai jābūt skaitlim, piemēram, 6618,50", maz: "Izejas cenai jābūt lielākai par 0" },
    apjoms: { tukss: "Ievadi apjomu (kontraktu vai vienību skaitu)", nav: "Apjomam jābūt skaitlim, piemēram, 2", maz: "Apjomam jābūt lielākam par 0" },
    stop_loss: { nav: "Stop-loss cenai jābūt skaitlim, piemēram, 6605,00", maz: "Stop-loss cenai jābūt lielākai par 0" },
    take_profit: { nav: "Take-profit cenai jābūt skaitlim, piemēram, 6630,00", maz: "Take-profit cenai jābūt lielākai par 0" },
  };

  function pozitivs(k, lauks, vertiba, _nosaukums, obligats) {
    const t = SKAITLU_TEKSTI[lauks];
    if (vertiba === null || vertiba === undefined) {
      if (obligats) k[lauks] = t.tukss;
      return;
    }
    if (Number.isNaN(vertiba)) k[lauks] = t.nav;
    else if (vertiba <= 0) k[lauks] = t.maz;
  }

  /** Paroles noteikumi (3. tabula). */
  TL.validetParoli = function (parole) {
    if (!parole) return "Ievadi paroli";
    if (parole.length < 8) return "Parolei jābūt vismaz 8 rakstzīmes garai";
    if (!/\p{L}/u.test(parole) || !/\d/.test(parole)) return "Parolē jābūt gan burtiem, gan cipariem";
    return null;
  };

  /** Vārda noteikumi (3. tabula). */
  TL.validetVardu = function (vards) {
    const v = (vards || "").trim();
    if (!v) return "Ievadi vārdu";
    if (v.length < 2 || v.length > 50) return "Vārdam jābūt 2-50 rakstzīmes garam";
    return null;
  };

  /** E-pasta formāta pārbaude. */
  TL.validetEpastu = function (epasts) {
    const e = (epasts || "").trim();
    if (!e) return "Ievadi e-pastu";
    if (!TL.EPASTA_FORMATS.test(e)) return "Ievadi derīgu e-pastu, piemēram, vards@epasts.lv";
    return null;
  };
})();
