// ===== Module commun : session, publication, fusion, helpers =====
// S'inspire du fonctionnement de l'agenda (codes hachés SHA-256, publication
// GitHub, garde anti-écrasement, pierres tombales) mais est TOTALEMENT
// indépendant : clés localStorage préfixées « finances- », dépôt et data.js
// séparés.
(function () {
  "use strict";

  var REPO = "osambain/Finances"; // dépôt GitHub dédié (aucun lien avec l'agenda)
  var CLE_TOKEN = "finances-token";
  var CLE_ACCES = "finances-acces";     // code saisi (repli de session)
  var CLE_ADMIN = "finances-admin";     // empreinte du code responsable
  var CLE_NOM = "finances-nom";         // nom du visiteur connecté
  var CLE_COMPTES = "finances-comptes";
  var CLE_MOUVEMENTS = "finances-mouvements";
  var CLE_VALEURS = "finances-valeurs";
  var CLE_TITRES = "finances-titres";      // portefeuille (codes ISIN)
  var CLE_ECHEANCES = "finances-echeances"; // opérations récurrentes
  var CLE_HISTORIQUE = "finances-historique"; // relevés de valeur du portefeuille
  var CLE_VISITEURS = "finances-visiteurs";
  var CLE_SUPPR = "finances-suppr";
  var CLE_SUPPR_QUAND = "finances-suppr-quand";
  var CLE_SUPPR_RETRAITS = "finances-suppr-retraits";
  var CLE_DATEMAJ = "finances-datemaj";
  var CLE_ECRIT = "finances-ecrit-le";

  // ----- Stockage local -----
  function lire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }
  function ecrire(cle, val) { try { localStorage.setItem(cle, val); } catch (e) { /* ignore */ } }
  function effacer(cle) { try { localStorage.removeItem(cle); } catch (e) { /* ignore */ } }
  function lireJson(cle, defaut) {
    try { var v = localStorage.getItem(cle); return v === null ? defaut : JSON.parse(v); }
    catch (e) { return defaut; }
  }
  function ecrireJson(cle, val) { ecrire(cle, JSON.stringify(val)); }

  // ----- Données publiées -----
  function donnees() { return window.FINANCES || {}; }
  function codeAdminValeur() { return donnees().codeAdminHash || ""; }

  // ----- Helpers -----
  function slugVisiteur(nom) {
    return String(nom || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function formaterEuro(n) {
    return Number(n || 0).toFixed(2).replace(".", ",") + " \u20ac";
  }
  function formaterMontant(n) { // avec signe, pour les mouvements
    var v = Number(n || 0);
    return (v > 0 ? "+" : "") + v.toFixed(2).replace(".", ",") + " \u20ac";
  }
  function formaterDate(d) {
    var p = String(d || "").split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : (d || "");
  }
  function parserMontant(v) {
    if (v == null) return null;
    var s = String(v).replace(/[\s\u20ac]/g, "").replace(",", ".");
    if (!s) return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  function escapeHtml(t) {
    return String(t == null ? "" : t)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function nouvelId() {
    return "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function aujourdhui() {
    var d = new Date();
    function n(x) { return (x < 10 ? "0" : "") + x; }
    return d.getFullYear() + "-" + n(d.getMonth() + 1) + "-" + n(d.getDate());
  }

  // ----- Collections (local d'abord, repli sur les données publiées) -----
  function comptesBruts() {
    var loc = lireJson(CLE_COMPTES, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().comptes || []);
  }
  function mouvementsBruts() {
    var loc = lireJson(CLE_MOUVEMENTS, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().mouvements || []);
  }
  function valeursBruts() {
    var loc = lireJson(CLE_VALEURS, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().valeurs || []);
  }
  function titresBruts() {
    var loc = lireJson(CLE_TITRES, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().titres || []);
  }
  function echeancesBruts() {
    var loc = lireJson(CLE_ECHEANCES, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().echeances || []);
  }
  function historiqueBruts() {
    var loc = lireJson(CLE_HISTORIQUE, null);
    return (loc && loc.length !== undefined) ? loc : (donnees().historique || []);
  }
  function visiteursBruts() {
    var loc = lireJson(CLE_VISITEURS, null);
    var pub = donnees().visiteurs || [];
    if (!(loc && loc.length !== undefined)) return pub;
    // fusion : la copie locale gagne en cas de doublon de nom
    var res = loc.slice(), vus = {};
    loc.forEach(function (v) { if (v && v.nom) vus[slugVisiteur(v.nom)] = true; });
    pub.forEach(function (v) {
      if (v && v.nom && !vus[slugVisiteur(v.nom)]) res.push(v);
    });
    return res;
  }

  // ----- Pierres tombales (suppressions qui restent acquises) -----
  function tombeSuppr() {
    var pub = {};
    (donnees().suppr || []).forEach(function (k) { pub[k] = true; });
    (lireJson(CLE_SUPPR, []) || []).forEach(function (k) { pub[k] = true; });
    (lireJson(CLE_SUPPR_RETRAITS, []) || []).forEach(function (k) { delete pub[k]; });
    return pub;
  }
  function marquerSupprime(cle) {
    var liste = lireJson(CLE_SUPPR, []) || [];
    if (liste.indexOf(cle) === -1) liste.push(cle);
    ecrireJson(CLE_SUPPR, liste);
    var quand = lireJson(CLE_SUPPR_QUAND, {}) || {};
    quand[cle] = aujourdhui();
    ecrireJson(CLE_SUPPR_QUAND, quand);
    var retraits = lireJson(CLE_SUPPR_RETRAITS, []) || [];
    var i = retraits.indexOf(cle);
    if (i >= 0) { retraits.splice(i, 1); ecrireJson(CLE_SUPPR_RETRAITS, retraits); }
    ecrire(CLE_ECRIT, new Date().toISOString());
    if (window.autoPublieNotifier) window.autoPublieNotifier();
  }
  function retirerSupprime(cle) {
    var retraits = lireJson(CLE_SUPPR_RETRAITS, []) || [];
    if (retraits.indexOf(cle) === -1) { retraits.push(cle); ecrireJson(CLE_SUPPR_RETRAITS, retraits); }
  }
  window.cleTombee = function (cle) { return !!tombeSuppr()[cle]; };
  window.marquerSupprime = marquerSupprime;
  window.retirerSupprime = retirerSupprime;

  // Liste filtrée des tombstones
  function sansTombes(liste) {
    var tombes = tombeSuppr();
    return (liste || []).filter(function (x) { return x && x.id && !tombes[x.id]; });
  }
  function comptesListe() { return sansTombes(comptesBruts()); }

  // Comptes triés : par type (courants, épargne, investissements) puis par ordre
  // alphabétique de nom (accentué, insensible à la casse).
  var ORDRE_TYPES_COMPTE = { courant: 0, epargne: 1, investissement: 2 };
  var LIBELLES_TYPES_COMPTE = { courant: "Comptes courants", epargne: "Livrets d'épargne", investissement: "Investissements" };
  function nomCompte(c) { return String(c.nom || "").toLowerCase(); }
  function comptesTriees() {
    return comptesListe().slice().sort(function (a, b) {
      var ta = ORDRE_TYPES_COMPTE[a.type || "courant"], tb = ORDRE_TYPES_COMPTE[b.type || "courant"];
      if (ta !== tb) return ta - tb;
      var na = nomCompte(a), nb = nomCompte(b);
      return na.localeCompare ? na.localeCompare(nb, "fr") : (na < nb ? -1 : 1);
    });
  }
  // Options de liste déroulante groupées par type de compte (optgroup).
  function optionsComptes(vide, avecBanque) {
    var res = '<option value="">' + escapeHtml(vide || "") + '</option>';
    ["courant", "epargne", "investissement"].forEach(function (t) {
      var groupe = comptesTriees().filter(function (c) { return (c.type || "courant") === t; });
      if (!groupe.length) return;
      res += '<optgroup label="' + escapeHtml(LIBELLES_TYPES_COMPTE[t]) + '">';
      groupe.forEach(function (c) {
        res += '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.nom) + (avecBanque && c.banque ? " (" + escapeHtml(c.banque) + ")" : "") + '</option>';
      });
      res += '</optgroup>';
    });
    return res;
  }
  function mouvementsListe() { return sansTombes(mouvementsBruts()); }
  function valeursListe() { return sansTombes(valeursBruts()); }
  function titresListe() { return sansTombes(titresBruts()); }
  function echeancesListe() { return sansTombes(echeancesBruts()); }
  function historiqueListe() { return historiqueBruts(); }
  function visiteursListe() {
    var tombes = tombeSuppr();
    return visiteursBruts().filter(function (v) { return v && v.nom && !tombes["v:" + v.nom]; });
  }

  function enregistrerCollection(cle, liste) {
    horodaterListe(cle, liste);
    ecrireJson(cle, liste);
    ecrire(CLE_ECRIT, new Date().toISOString());
    if (window.autoPublieNotifier) window.autoPublieNotifier();
  }
  window.financesEnregistrer = enregistrerCollection;

  // Investit le montant d'un virement sur les titres du portefeuille rattachés
  // au compte de destination : répartition au prorata des versements mensuels
  // déclarés, sinon à parts égales (ex. virement hebdo vers le compte Bitcoin :
  // 100 % sur le titre Bitcoin). Achat au cours du jour, PRU recalculé.
  // Anti-doublon : un seul achat par titre et par jour.
  // Retourne le nombre de supports sur lesquels un achat a été enregistré.
  window.financesInvestirVirement = function (compteCibleId, montant, dateISO) {
    if (!compteCibleId || !(montant > 0) || !dateISO) return 0;
    var cibles = [];
    var totalRep = 0;
    titresBruts().forEach(function (t) {
      var v = Number(t.versement || 0);
      if (t.compte === compteCibleId && v > 0) { cibles.push({ t: t, v: v }); totalRep += v; }
    });
    if (!cibles.length) {
      titresBruts().forEach(function (t) {
        if (t.compte === compteCibleId) { cibles.push({ t: t, v: 1 }); totalRep += 1; }
      });
    }
    if (!cibles.length) return 0;
    var titres = titresBruts().slice();
    var nb = 0;
    cibles.forEach(function (c) {
      var part = totalRep > 0 ? Math.round(montant * (c.v / totalRep) * 100) / 100 : 0;
      if (part <= 0) return;
      titres.forEach(function (t) {
        if (t.id !== c.t.id) return;
        if ((t.achats || []).some(function (a) { return a.date === dateISO; })) return; // déjà investi ce jour
        var q = Number(t.quantite || 0), pru = Number(t.pru || 0), cours = Number(t.cours || 0);
        if (!t.achats) t.achats = [];
        var fonds = t.categorie === "fonds-euros";
        var prixAchat = cours > 0 ? cours : pru;
        if (fonds || prixAchat <= 0) {
          t.pru = Math.round((pru + part) * 100) / 100;
          t.cours = Math.round((cours + part) * 100) / 100;
          if (fonds) t.quantite = 1;
          t.achats.push({ date: dateISO, quantite: 1, prix: part });
        } else {
          var qNew = Math.round((q + part / prixAchat) * 10000) / 10000;
          t.quantite = qNew;
          t.pru = qNew > 0 ? Math.round(((q * pru + part) / qNew) * 100) / 100 : pru;
          t.achats.push({ date: dateISO, quantite: Math.round((part / prixAchat) * 10000) / 10000, prix: prixAchat });
        }
        t.dateCours = dateISO;
        nb++;
      });
    });
    if (nb) enregistrerCollection(CLE_TITRES, titres);
    return nb;
  };

  // ----- Rôles -----
  function adminOk() {
    var h = codeAdminValeur();
    var flag = lire(CLE_ADMIN) || "";
    if (h) return flag === h;
    return !!flag; // repli : session déjà validée sur cet appareil
  }
  function nomConnecte() { return lire(CLE_NOM) || ""; }

  // ----- Verrou / connexion -----
  var verrouEl = null;
  function montrerVerrou() {
    verrouEl = document.getElementById("verrou");
    if (!verrouEl) return;
    document.body.classList.add("verrouille");
    verrouEl.hidden = false;
  }
  function cacherVerrou() {
    if (verrouEl) verrouEl.hidden = true;
    document.body.classList.remove("verrouille");
    majClasseAdmin();
  }
  function majClasseAdmin() {
    if (adminOk()) document.body.classList.add("admin-mode");
    else document.body.classList.remove("admin-mode");
  }

  function visiteurParNom(nom) {
    var s = slugVisiteur(nom);
    var res = null;
    visiteursListe().forEach(function (v) {
      if (slugVisiteur(v.nom) === s) res = v;
    });
    return res;
  }
  function visiteurDeCode(code) {
    var h = window.hacherCode ? window.hacherCode(code) : "";
    var res = null;
    visiteursListe().forEach(function (v) {
      if (h && v.codeHash === h) res = v;
    });
    return res;
  }
  function aUneLettrePres(a, b) {
    if (!a || !b || a === b || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, diff = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    }
    return true;
  }
  function suggereNom(nomSaisi) {
    var s = slugVisiteur(nomSaisi), res = null;
    visiteursListe().some(function (v) {
      if (aUneLettrePres(s, slugVisiteur(v.nom))) { res = v.nom; return true; }
      return false;
    });
    return res;
  }

  // Après connexion : on atterrit sur la page Opérations (mouvements).
  // Exception : index.html?direct=1 = navigation volontaire vers État.
  function redirigerApresConnexion() {
    var p = "";
    try { p = String(location.pathname.split("/").pop() || ""); } catch (e) { }
    var direct = false;
    try { direct = String(location.search || "").indexOf("direct=1") !== -1; } catch (e3) { }
    if ((p === "" || p === "index.html") && !direct) {
      try { location.replace("comptes.html"); } catch (e2) { location.href = "comptes.html"; }
      return true;
    }
    return false;
  }

  function traiterConnexion(nomSaisi, codeSaisi) {
    var hashSaisi = window.hacherCode ? window.hacherCode(codeSaisi) : "";
    var premier = !codeAdminValeur(); // première utilisation : création du compte responsable
    var v = nomSaisi ? visiteurParNom(nomSaisi) : null;
    if (!v && nomSaisi) {
      var parCode = visiteurDeCode(codeSaisi);
      if (parCode && aUneLettrePres(slugVisiteur(nomSaisi), slugVisiteur(parCode.nom))) v = parCode;
    }
    if (v && v.codeHash && v.codeHash === hashSaisi) {
      ecrire(CLE_ACCES, codeSaisi);
      ecrire(CLE_NOM, v.nom || "");
      cacherVerrou();
      if (redirigerApresConnexion()) return true;
      demarrerApresConnexion();
      return true;
    }
    var adminValide = (codeAdminValeur() && hashSaisi === codeAdminValeur()) ||
      (lire(CLE_ADMIN) && hashSaisi && hashSaisi === lire(CLE_ADMIN));
    if (adminValide) {
      // Le code responsable suffit (le nom saisi n'est pas vérifié).
      ecrire(CLE_ACCES, codeSaisi);
      ecrire(CLE_ADMIN, hashSaisi || codeSaisi);
      // On garde le prénom saisi (ex. « Marie » avec le code responsable)
      // pour identifier qui est connecté ; s'il correspond à un visiteur
      // connu, on retient sa forme exacte.
      var nomGarde = "";
      if (nomSaisi) {
        var vConnu = visiteurParNom(nomSaisi);
        nomGarde = (vConnu && vConnu.nom) || nomSaisi;
      }
      if (nomGarde) ecrire(CLE_NOM, nomGarde);
      else effacer(CLE_NOM);
      cacherVerrou();
      if (redirigerApresConnexion()) return true;
      demarrerApresConnexion();
      return true;
    }
    return false;
  }

  function erreurConnexion(nomSaisi) {
    var el = document.getElementById("verrou-erreur");
    if (!el) return;
    if (nomSaisi && visiteurParNom(nomSaisi)) el.textContent = "Code incorrect pour ce nom.";
    else if (nomSaisi) {
      var s = suggereNom(nomSaisi);
      el.textContent = s ? "Nom inconnu. Voulez-vous dire « " + s + " » ?" : "Nom inconnu ou code incorrect.";
    } else el.textContent = "Code incorrect.";
  }

  function deconnecter() {
    effacer(CLE_ACCES); effacer(CLE_NOM); effacer(CLE_ADMIN);
    location.reload();
  }
  window.financesMarquerAdmin = majClasseAdmin;

  // Repli de session : reconnexion silencieuse au rechargement de la page
  function restaurerSession() {
    var code = lire(CLE_ACCES) || "";
    if (!code) return false;
    var hash = window.hacherCode ? window.hacherCode(code) : "";
    if (codeAdminValeur() && hash === codeAdminValeur()) return true;
    if (lire(CLE_ADMIN) && hash === lire(CLE_ADMIN)) return true;
    var v = visiteurDeCode(code);
    if (v) return true;
    return false; // session périmée : écran de connexion
  }

  // ----- Déconnexion après inactivité (15 min, préavis 2 min) -----
  var TEMPO_INACTIVITE_MS = 15 * 60 * 1000;
  var PREVIENT_AVANT_MS = 2 * 60 * 1000;
  var derniereActivite = Date.now();
  function activite() { derniereActivite = Date.now(); }
  function installerInactivite() {
    ["click", "keydown", "touchstart", "scroll"].forEach(function (ev) {
      document.addEventListener(ev, activite, { passive: true });
    });
    setInterval(function () {
      if (document.getElementById("verrou") && !document.getElementById("verrou").hidden) return;
      var inactif = Date.now() - derniereActivite;
      var bandeau = document.getElementById("avertissement-inactivite");
      if (inactif >= TEMPO_INACTIVITE_MS) {
        if (bandeau) bandeau.remove();
        deconnecter();
        return;
      }
      if (inactif >= TEMPO_INACTIVITE_MS - PREVIENT_AVANT_MS) {
        var s = Math.ceil((TEMPO_INACTIVITE_MS - inactif) / 1000);
        if (!bandeau) {
          bandeau = document.createElement("div");
          bandeau.id = "avertissement-inactivite";
          bandeau.style.cssText = "position:fixed;bottom:12px;left:50%;transform:translateX(-50%);background:#7c2d12;color:#fff;padding:10px 16px;border-radius:10px;font-size:.85rem;z-index:999;box-shadow:0 4px 14px rgba(0,0,0,.25);";
          document.body.appendChild(bandeau);
        }
        bandeau.textContent = "\u23f8 Session inactive : déconnexion dans " + s + " s — touchez l'écran pour rester.";
      } else if (bandeau) bandeau.remove();
    }, 15000);
  }

  // ----- Construction du data.js -----
  function construireContenuData() {
    var exportData = {
      version: 1,
      dateMaj: new Date().toISOString(),
      codeAdminHash: codeAdminValeur() || (lire(CLE_ADMIN) || ""),
      visiteurs: visiteursListe().map(function (v) { return { nom: v.nom, codeHash: v.codeHash }; }),
      comptes: comptesListe(),
      mouvements: mouvementsListe(),
      valeurs: valeursListe(),
      titres: titresListe(),
      echeances: echeancesListe(),
      historique: historiqueListe(),
      suppr: (function () {
        var union = {};
        (donnees().suppr || []).forEach(function (k) { union[k] = true; });
        (lireJson(CLE_SUPPR, []) || []).forEach(function (k) { union[k] = true; });
        (lireJson(CLE_SUPPR_RETRAITS, []) || []).forEach(function (k) { delete union[k]; });
        return Object.keys(union);
      })()
    };
    return "// =====================================================================\n" +
      "// DONNÉES FINANCES — GÉNÉRÉ DEPUIS LE SITE (NE PAS MODIFIER À LA MAIN)\n" +
      "// =====================================================================\n\n" +
      "window.FINANCES = " + JSON.stringify(exportData, null, 2) + ";\n";
  }

  // Cours du portefeuille : la version en ligne (robot des cours) prime si sa date de cours
  // est plus récente. Ne touche qu'à cours/dateCours — jamais aux quantités ni versements.
  // Renvoie true si au moins un titre local a été rafraîchi.
  function coursPlusRecent(titresLocaux, titresLive) {
    var parId = {};
    (titresLive || []).forEach(function (x) { if (x && x.id) parId[x.id] = x; });
    var maj = false;
    (titresLocaux || []).forEach(function (t) {
      if (!t || !t.id) return;
      var lv = parId[t.id];
      if (lv && String(lv.dateCours || "") > String(t.dateCours || "")) {
        t.cours = lv.cours;
        t.dateCours = lv.dateCours;
        maj = true;
      }
    });
    return maj;
  }

  // Historique de la valeur du portefeuille : union par date ; un relevé saisi
  // à la main (source "manuel") reste prioritaire sur le relevé automatique du robot.
  function fusionnerHistorique(local, live) {
    var res = (local && local.length !== undefined) ? local.slice() : [];
    var parDate = {};
    res.forEach(function (h) { if (h && h.date) parDate[h.date] = h; });
    (live || []).forEach(function (h) {
      if (!h || !h.date) return;
      var loc = parDate[h.date];
      if (!loc) { res.push(h); parDate[h.date] = h; }
      else if (loc.source !== "manuel" && h.source === "manuel") {
        loc.valeur = h.valeur;
        loc.source = "manuel";
      }
    });
    res.sort(function (a, b) { return String(a.date) < String(b.date) ? -1 : (String(a.date) > String(b.date) ? 1 : 0); });
    return res;
  }

  // ----- Fusion depuis GitHub (au démarrage et avant publication) -----
  // Absorbe une liste publiee dans la copie locale : seuls les elements
  // manquants sont ajoutes ; les suppressions locales (pierres tombales)
  // restent acquises. Renvoie true si au moins un element a ete ajoute.
  // ----- Horodatage par element + fusion des modifications -----
  // Chaque element cree ou modifie recoit un champ "maj" (date ISO) afin que
  // la fusion entre appareils puisse retenir la version la plus recente,
  // au lieu de seulement ajouter les elements encore inconnus.
  var CLES_PARTAGEES = [CLE_COMPTES, CLE_MOUVEMENTS, CLE_VALEURS, CLE_TITRES, CLE_ECHEANCES];
  function estPartagee(cle) { return CLES_PARTAGEES.indexOf(cle) !== -1; }
  function signatureSansMaj(x) {
    var c = {};
    Object.keys(x).sort().forEach(function (k) { if (k !== "maj") c[k] = x[k]; });
    return JSON.stringify(c);
  }
  function horodaterListe(cle, liste) {
    if (!estPartagee(cle) || !liste || liste.length === undefined) return liste;
    var avant = {};
    (lireJson(cle, []) || []).forEach(function (y) { if (y && y.id) avant[y.id] = signatureSansMaj(y); });
    var iso = new Date().toISOString();
    liste.forEach(function (x) {
      if (!x || !x.id) return;
      if (avant[x.id] !== signatureSansMaj(x)) x.maj = iso;
    });
    return liste;
  }
  function absorberListe(cleLocale, listeLive) {
    var tombes = tombeSuppr();
    var ajoute = false;
    (listeLive || []).forEach(function (x) {
      if (!x || !x.id || tombes[x.id]) return;
      var loc = lireJson(cleLocale, null);
      if (!(loc && loc.length !== undefined)) loc = (donnees()[cleLocale.slice("finances-".length)] || []);
      var idx = -1, i;
      for (i = 0; i < loc.length; i++) { if (loc[i] && loc[i].id === x.id) { idx = i; break; } }
      if (idx === -1) { loc.push(x); ecrireJson(cleLocale, loc); ajoute = true; return; }
      var y = loc[idx];
      if (signatureSansMaj(x) === signatureSansMaj(y)) return;
      // contenu different : la version la plus recente gagne (champ "maj")
      var xm = x.maj || "", ym = y.maj || "";
      var xGagne;
      if (xm && ym) xGagne = xm > ym;
      else xGagne = !!xm || (!xm && !ym); // ni l'un ni l'autre horodate (anciennes donnees) : la copie publiee fait foi
      if (xGagne) { loc[idx] = x; ecrireJson(cleLocale, loc); ajoute = true; }
    });
    return ajoute;
  }
  // Toutes les listes partagees (comptes, mouvements, valeurs, titres, echeances)
  function absorberTout(source) {
    var ajoute = false;
    [CLE_COMPTES, CLE_MOUVEMENTS, CLE_VALEURS, CLE_TITRES, CLE_ECHEANCES].forEach(function (cle) {
      ajoute = absorberListe(cle, source ? source[cle.slice("finances-".length)] : null) || ajoute;
    });
    return ajoute;
  }

  // Absorption immédiate à l’exécution du script (avant toute l’initialisation) :
  // même si une erreur survient plus loin au démarrage, les opérations publiées
  // depuis un autre appareil sont déjà absorbées.
  try { absorberTout(donnees()); } catch (eAbs0) { /* ignore */ }

  function fusionnerDepuisGitHub() {
    // 1) absorber d'abord la copie publiee deja chargee par la page (data.js) :
    // meme si l'appel API qui suit echoue (hors ligne, limite de debit GitHub),
    // les operations publiees depuis un autre appareil apparaissent ainsi.
    var aRafraichi = absorberTout(donnees());
    return fetch("https://api.github.com/repos/" + REPO + "/contents/assets/data.js", { headers: { "Accept": "application/vnd.github+json" } })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, json: j }; }); })
      .then(function (rep) {
        if (!rep.ok || !rep.json || !rep.json.content) return; // première publication
        var texte;
        try { texte = decodeURIComponent(escape(atob(String(rep.json.content).replace(/\s/g, "")))); }
        catch (e) { return; }
        var live = null;
        try { live = JSON.parse(texte.slice(texte.indexOf("{"), texte.lastIndexOf("}") + 1)); } catch (e2) { return; }
        if (!live) return;
        ecrire(CLE_DATEMAJ, live.dateMaj || "");
        // éléments présents en ligne mais absents localement (autre appareil)
        var tombes = tombeSuppr();
        aRafraichi = absorberTout(live) || aRafraichi;
        // cours actualisés par le robot : la version en ligne prime si sa date de cours est plus récente
        var locTitres = lireJson(CLE_TITRES, null);
        if (!(locTitres && locTitres.length !== undefined)) locTitres = (donnees().titres || []);
        if (coursPlusRecent(locTitres, live.titres)) { ecrireJson(CLE_TITRES, locTitres); aRafraichi = true; }
        // relevés de valeur du portefeuille (graphique)
        var histLoc = lireJson(CLE_HISTORIQUE, null);
        if (!(histLoc && histLoc.length !== undefined)) histLoc = (donnees().historique || []);
        var histFusion = fusionnerHistorique(histLoc, live.historique);
        if (histFusion.length && JSON.stringify(histFusion) !== JSON.stringify(histLoc)) {
          ecrireJson(CLE_HISTORIQUE, histFusion);
        }
        // visiteurs : noms présents en ligne mais pas localement
        (live.visiteurs || []).forEach(function (v) {
          if (!v || !v.nom || tombes["v:" + v.nom]) return;
          var loc = lireJson(CLE_VISITEURS, null);
          if (!(loc && loc.length !== undefined)) loc = (donnees().visiteurs || []);
          var present = loc.some(function (y) { return y && slugVisiteur(y.nom) === slugVisiteur(v.nom); });
          if (!present) { loc.push(v); ecrireJson(CLE_VISITEURS, loc); }
        });
        // mouvements locaux qui n'existaient qu'ici : rien à faire (déjà en local)
      })
      .then(function () { return aRafraichi; })
      .catch(function () { return aRafraichi; /* hors ligne : la copie publiee chargee par la page a deja ete absorbee */ });
  }

  // ----- Garde anti-écrasement -----
  window.gardeAntiEcrasement = function (contenuLocal, repLive) {
    return new Promise(function (resoudre) {
      try {
        if (!repLive || !repLive.ok || !repLive.json || !repLive.json.content) { resoudre(contenuLocal); return; }
        var texteLive = decodeURIComponent(escape(atob(String(repLive.json.content).replace(/\s/g, ""))));
        function parser(t) {
          try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (e) { return null; }
        }
        var live = parser(texteLive), local = parser(contenuLocal);
        if (!live || !local) { resoudre(contenuLocal); return; }
        // 1. l'empreinte du code responsable ne doit jamais disparaître
        if (live.codeAdminHash && !local.codeAdminHash) {
          local.codeAdminHash = live.codeAdminHash;
        }
        // 2. rien ne doit être perdu par rapport à la version en ligne
        ["comptes", "mouvements", "valeurs", "titres", "echeances"].forEach(function (cle) {
          var idsLocal = {};
          (local[cle] || []).forEach(function (x) { if (x && x.id) idsLocal[x.id] = true; });
          (live[cle] || []).forEach(function (x) {
            if (x && x.id && !idsLocal[x.id]) { (local[cle] = local[cle] || []).push(x); idsLocal[x.id] = true; }
          });
          // publication après un passage du robot : on ne régresse pas les cours du portefeuille
          if (cle === "titres") coursPlusRecent(local.titres, live.titres);
        });
        // relevés de valeur du portefeuille : union + priorité au relevé manuel
        local.historique = fusionnerHistorique(local.historique, live.historique);
        var nomsLocal = {};
        (local.visiteurs || []).forEach(function (v) { if (v && v.nom) nomsLocal[slugVisiteur(v.nom)] = true; });
        (live.visiteurs || []).forEach(function (v) {
          if (v && v.nom && !nomsLocal[slugVisiteur(v.nom)]) { (local.visiteurs = local.visiteurs || []).push(v); nomsLocal[slugVisiteur(v.nom)] = true; }
        });
        // 3. pierres tombales : union (une suppression reste acquise)
        var tombes = {};
        (live.suppr || []).forEach(function (k) { tombes[k] = true; });
        (local.suppr || []).forEach(function (k) { tombes[k] = true; });
        local.suppr = Object.keys(tombes);
        // on retire du contenu tout élément tombé
        ["comptes", "mouvements", "valeurs", "titres", "echeances"].forEach(function (cle) {
          local[cle] = (local[cle] || []).filter(function (x) { return x && x.id && !tombes[x.id]; });
        });
        local.visiteurs = (local.visiteurs || []).filter(function (v) { return v && v.nom && !tombes["v:" + v.nom]; });
        resoudre("// =====================================================================\n" +
          "// DONNÉES FINANCES — GÉNÉRÉ DEPUIS LE SITE (NE PAS MODIFIER À LA MAIN)\n" +
          "// =====================================================================\n\n" +
          "window.FINANCES = " + JSON.stringify(local, null, 2) + ";\n");
      } catch (e) { resoudre(contenuLocal); }
    });
  };

  // ----- Publication -----
  function obtenirToken(silencieux) {
    var token = lire(CLE_TOKEN) || "";
    if (token) return token;
    if (silencieux) return null;
    var saisie = prompt("Publication directe sur GitHub\n\n" +
      "Collez votre jeton d'accès personnel (il commence par github_pat_...).\n" +
      "Il sera stocké uniquement sur cet appareil.\n\n" +
      "Création du jeton (une seule fois) :\n" +
      "1. github.com/settings/personal-access-tokens/new\n" +
      "2. Repository access : Only select repositories \u2192 " + REPO + "\n" +
      "3. Permissions : Contents et Actions \u2192 Read and write\n" +
      "4. Generate \u2192 copier le jeton");
    if (saisie == null) return null;
    token = saisie.trim();
    if (!token) return null;
    ecrire(CLE_TOKEN, token);
    return token;
  }

  // Traduit les erreurs GitHub en messages compréhensibles.
  function expliquerErreur(err) {
    var m = String((err && err.message) || err || "");
    if (m.indexOf("Bad credentials") !== -1) return "Jeton invalide ou expiré — cliquez à nouveau sur Publier : un nouveau jeton vous sera demandé.";
    if (m.indexOf("Not Found") !== -1) return "Le jeton n'a pas accès au dépôt " + REPO + ". Recréez-le sur github.com/settings/personal-access-tokens/new avec « Only select repositories → " + REPO + " » et « Contents → Read and write », puis republiez.";
    if (m.indexOf("Forbidden") !== -1 || m.indexOf("rate limit") !== -1) return "GitHub a refusé la publication (limite d'usage ou permission manquante). Réessayez dans une minute.";
    return m || "Échec de la publication.";
  }

  function publierSurGitHub(silencieux) {
    if (!adminOk()) {
      if (silencieux) { if (window.autoPublieTermine) window.autoPublieTermine("ignore"); }
      else alert("Publication réservée au responsable : connectez-vous avec le code responsable.");
      return;
    }
    var token = obtenirToken(!!silencieux);
    if (!token) {
      if (silencieux) { if (window.autoPublieTermine) window.autoPublieTermine("jeton"); }
      return;
    }
    var contenu = construireContenuData();
    var bouton = document.getElementById("btn-export");
    if (bouton) { bouton.disabled = true; bouton.textContent = "Publication\u2026"; }
    var entetes = {
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    };
    var url = "https://api.github.com/repos/" + REPO + "/contents/assets/data.js";
    fetch(url, { headers: entetes })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, json: j }; }); })
      .then(function (rep) {
        if (!rep.ok && rep.json.message !== "Not Found") throw new Error(rep.json.message || "Accès refusé (jeton ?)");
        var passe = window.gardeAntiEcrasement ? window.gardeAntiEcrasement(contenu, rep) : Promise.resolve(contenu);
        return passe.then(function (contenuFinal) {
          var corps = {
            message: "Mise à jour des finances depuis la page web",
            content: btoa(unescape(encodeURIComponent(contenuFinal)))
          };
          if (rep.ok && rep.json.sha) corps.sha = rep.json.sha;
          return fetch(url, { method: "PUT", headers: entetes, body: JSON.stringify(corps) })
            .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, json: j }; }); });
        });
      })
      .then(function (rep) {
        if (!rep.ok) throw new Error(rep.json.message || "Échec de la publication");
        if (silencieux) { if (window.autoPublieTermine) window.autoPublieTermine("ok"); }
        else alert("\u2705 Publi\u00e9 sur GitHub !\n\nLes autres appareils verront la mise \u00e0 jour dans environ 1 minute.");
      })
      .catch(function (err) {
        var msg = expliquerErreur(err);
        if (silencieux) { if (window.autoPublieTermine) window.autoPublieTermine("erreur", msg); }
        else alert("\u26a0\ufe0f Publication impossible\n\n" + msg);
        // On n'efface le jeton que si c'est lui le problème (pas sur un
        // simple échec réseau ou un conflit d'empreinte).
        var brut = String((err && err.message) || "");
        if (brut.indexOf("Bad credentials") !== -1 || brut.indexOf("Not Found") !== -1 || brut.indexOf("Forbidden") !== -1) effacer(CLE_TOKEN);
      })
      .then(function () {
        if (bouton) { bouton.disabled = false; bouton.textContent = "\u2b06 Publier sur GitHub"; }
      });
  }
  window.publierPageSilencieux = function () { publierSurGitHub(true); };
  window.publierFinances = function () { publierSurGitHub(false); };

  // ----- Dernière mise à jour connue -----
  function afficherDateMaj() {
    var el = document.getElementById("derniere-maj");
    if (!el) return;
    var d = lire(CLE_DATEMAJ) || (donnees().dateMaj || "");
    if (!d) { el.hidden = true; return; }
    var p = new Date(d);
    function n(x) { return (x < 10 ? "0" : "") + x; }
    el.textContent = "MAJ " + n(p.getDate()) + "/" + n(p.getMonth() + 1) + "/" + p.getFullYear() + " " + n(p.getHours()) + ":" + n(p.getMinutes()) + " \u00b7 ";
    el.hidden = false;
  }

  // ----- Démarrage -----
  function installerVerrou() {
    var form = document.getElementById("form-verrou");
    if (!form) return;
    var premier = !codeAdminValeur();
    var titre = form.querySelector("h2");
    var texte = form.querySelector("p");
    if (premier && titre && texte) {
      titre.textContent = "Première utilisation";
      texte.innerHTML = "Choisissez votre nom puis votre <strong>code secret</strong> :<br>ce code deviendra le code responsable du site (il n'est jamais publié en clair).";
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nom = document.getElementById("nom-acces").value.trim();
      var code = document.getElementById("code-acces").value;
      if (traiterConnexion(nom, code)) return;
      if (!codeAdminValeur() && !lire(CLE_ADMIN)) {
        // première utilisation acceptée : on crée le compte responsable
        var hash = window.hacherCode ? window.hacherCode(code) : "";
        ecrire(CLE_ADMIN, hash || code);
        ecrire(CLE_ACCES, code);
        effacer(CLE_NOM);
        cacherVerrou();
        demarrerApresConnexion();
        if (window.publierFinances) window.publierFinances(); // publie l'empreinte
        redirigerApresConnexion();
        return;
      }
      erreurConnexion(nom);
    });
  }

  window.financesAdminOk = adminOk;
  window.financesNomConnecte = nomConnecte;
  window.financesDeconnecter = deconnecter;
  window.financesComptes = comptesListe;
  window.financesComptesTriees = comptesTriees;
  window.financesOptionsComptes = optionsComptes;
  window.financesMouvements = mouvementsListe;
  window.financesValeurs = valeursListe;
  window.financesTitres = titresListe;
  window.financesEcheances = echeancesListe;
  window.financesHistorique = historiqueListe;
  window.financesVisiteurs = visiteursListe;
  window.financesFormaterEuro = formaterEuro;
  window.financesFormaterMontant = formaterMontant;
  window.financesFormaterDate = formaterDate;
  window.financesParserMontant = parserMontant;
  window.financesEscapeHtml = escapeHtml;
  window.financesNouvelId = nouvelId;
  window.financesAujourdhui = aujourdhui;
  window.financesSlug = slugVisiteur;
  window.financesConstruireContenuData = construireContenuData;
  window.financesFusionnerDepuisGitHub = fusionnerDepuisGitHub;
  window.financesAfficherDateMaj = afficherDateMaj;
  window.financesEcrireDateMajLocale = function (d) { ecrire(CLE_DATEMAJ, d); };

  window.demarrerApresConnexion = window.demarrerApresConnexion || function () {};

  function auDemarrage() {
    var connecte = restaurerSession();
    sessionActive = connecte;
    if (connecte && redirigerApresConnexion()) return;
    if (!connecte) montrerVerrou();
    else cacherVerrou();
    majClasseAdmin();
    installerVerrou();
    installerInactivite();
    afficherDateMaj();
    // Absorption silencieuse de la copie publiée chargée par la page (data.js),
    // pour tous (même non connectés) : garantit que les opérations publiées
    // depuis un autre appareil apparaissent dès le chargement, même si l'API
    // GitHub est indisponible (hors ligne, limite de débit).
    try { absorberTout(donnees()); } catch (eAbs) { /* ignore */ }
    // bouton déconnexion
    var lien = document.getElementById("lien-deconnexion");
    if (lien) lien.addEventListener("click", function (e) { e.preventDefault(); deconnecter(); });
    if (connecte && window.demarrerApresConnexion) window.demarrerApresConnexion();
    // Valeurs du portefeuille : récupération des cours actualisés par le robot, puis ré-affichage
    if (connecte && window.financesFusionnerDepuisGitHub) {
      window.financesFusionnerDepuisGitHub().then(function (rafraichi) {
        if (rafraichi && window.demarrerApresConnexion) window.demarrerApresConnexion();
      }).catch(function () {});
    }
  }
  var sessionActive = false; // mis à jour dans auDemarrage (restaurerSession)

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auDemarrage);
  else auDemarrage();

  // Retour sur l’app quand la page était suspendue en arrière-plan (typique sur
  // iPhone : Safari ne recharge pas la page) : on ré-absorbe la copie publiée
  // chargée avec la page ET une version fraîche de data.js, puis on rafraînchit
  // l’écran si du nouveau est arrivé.
  function reabsorberEtRafraichir() {
    var nouveau = false;
    try { nouveau = absorberTout(donnees()); } catch (eRe) { /* ignore */ }
    if (nouveau && sessionActive && window.demarrerApresConnexion) {
      try { window.demarrerApresConnexion(); } catch (eRf) { /* ignore */ }
    }
    try {
      fetch("assets/data.js", { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
        if (!t) return;
        var frais = null;
        try { frais = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (eP) { return; }
        if (frais && absorberTout(frais) && sessionActive && window.demarrerApresConnexion) {
          try { window.demarrerApresConnexion(); } catch (eRf2) { /* ignore */ }
        }
      }).catch(function () { /* hors ligne : ignorer */ });
    } catch (eF) { /* ignore */ }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") return;
    reabsorberEtRafraichir();
  });
  window.addEventListener("pageshow", reabsorberEtRafraichir);
})();

/* ===== Toast de confirmation : retour visuel immédiat après une action ===== */
(function () {
  "use strict";
  var minuteur = null;
  window.financesToast = function (message) {
    if (!document.createElement || !document.body) return; // harnais de test : ignorer
    var t = document.getElementById("finances-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "finances-toast";
      t.setAttribute("aria-live", "polite");
      t.setAttribute("role", "status");
      t.style.cssText = "position:fixed;left:50%;bottom:1.3rem;transform:translateX(-50%);background:#161e27;color:#e8eef4;border:1px solid #223041;padding:0.6rem 1.15rem;border-radius:999px;font-size:0.92rem;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.45);opacity:0;transition:opacity .25s ease;z-index:9999;pointer-events:none;max-width:88vw;text-align:center;";
      document.body.appendChild(t);
    }
    t.textContent = message;
    t.style.opacity = "1";
    if (minuteur) clearTimeout(minuteur);
    minuteur = setTimeout(function () { t.style.opacity = "0"; }, 2600);
  };
})();
