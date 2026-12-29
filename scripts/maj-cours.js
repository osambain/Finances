// ===== Mise à jour automatique des cours (exécutée par GitHub Actions) =====
// Lit assets/data.js, interroge Yahoo Finance pour chaque titre coté
// (ETF, action, fonds, obligation — pas les fonds euros ni les SCPI,
// qui n'ont pas de cours de marché) et met à jour « cours » et « dateCours ».
// Aucune clé d'API nécessaire. Les titres non retrouvés restent inchangés.

const fs = require("fs");
const path = require("path");

const DATA_PATH = path.join(__dirname, "..", "assets", "data.js");
const UA = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36" };
const CATEGORIES_COTEES = ["etf", "action", "opcvm", "obligation", "crypto"];
const DELAI_MS = 2500; // pause entre requêtes (courtoisie)
const REESSAIS_429 = [10000, 20000, 40000, 60000]; // pauses de plus en plus longues quand Yahoo limite le débit
const sleep = ms => new Promise(r => setTimeout(r, ms));

function lireDonnees() {
  const src = fs.readFileSync(DATA_PATH, "utf8");
  const json = src.slice(src.indexOf("{"), src.lastIndexOf("}") + 1);
  return JSON.parse(json);
}

function ecrireDonnees(data) {
  const contenu = "// =====================================================================\n" +
    "// DONNÉES FINANCES — GÉNÉRÉ DEPUIS LE SITE (NE PAS MODIFIER À LA MAIN)\n" +
    "// =====================================================================\n\n" +
    "window.FINANCES = " + JSON.stringify(data, null, 2) + ";\n";
  fs.writeFileSync(DATA_PATH, contenu);
}

async function avecReessai(url) {
  let r = await fetch(url, { headers: UA });
  for (let i = 0; r.status === 429 && i < REESSAIS_429.length; i++) {
    const pause = REESSAIS_429[i];
    console.log("  HTTP 429 (limite de débit) — pause de " + Math.round(pause / 1000) + " s puis nouvel essai…");
    await sleep(pause);
    r = await fetch(url, { headers: UA });
  }
  return r;
}

// ----- Cryptos : CoinGecko (sans clé d'API, tolérant aux IP des robots) -----
const COINGECKO = {
  btc: "bitcoin", eth: "ethereum", xrp: "ripple", sol: "solana", ada: "cardano",
  doge: "dogecoin", ltc: "litecoin", bch: "bitcoin-cash", dot: "polkadot",
  link: "chainlink", avax: "avalanche-2", xlm: "stellar", trx: "tron",
  shib: "shiba-inu", usdt: "tether", usdc: "usd-coin", bnb: "binancecoin",
  atom: "cosmos", matic: "matic-network", xmr: "monero", fil: "filecoin",
  near: "near", algo: "algorand", vet: "vechain", icp: "internet-computer"
};

function identifiantCoinGecko(code) {
  return COINGECKO[String(code || "").trim().toLowerCase()] || null;
}

async function coursCoinGecko(id) {
  const url = "https://api.coingecko.com/api/v3/simple/price?ids=" + encodeURIComponent(id) + "&vs_currencies=eur";
  try {
    const r = await avecReessai(url);
    if (!r.ok) { console.log("  CoinGecko " + id + " : HTTP " + r.status); return null; }
    const j = await r.json();
    const prix = j && j[id] && j[id].eur;
    if (prix == null) return null;
    return { prix: Math.round(prix * 100) / 100, devise: "EUR", date: new Date().toISOString().slice(0, 10) };
  } catch (e) {
    console.log("  CoinGecko " + id + " : " + (e && e.message ? e.message : e));
    return null;
  }
}

async function chercherSymbole(isin) {
  const url = "https://query2.finance.yahoo.com/v1/finance/search?q=" + encodeURIComponent(isin) + "&lang=fr&quotesCount=6";
  const r = await avecReessai(url);
  if (!r.ok) { console.log("  recherche " + isin + " : HTTP " + r.status); return null; }
  const j = await r.json();
  const quotes = (j && j.quotes) || [];
  // privilégier les places européennes (EUR), sinon premier résultat exploitable
  const cotations = quotes.filter(q => q.symbol);
  const eur = cotations.find(q => /(\.PA|\.L|\.AS|\.BR|\.MI|\.MC|\.DE|\.F|\.VI|\.SW)$/.test(q.symbol));
  const choix = eur || cotations[0];
  return choix ? choix.symbol : null;
}

async function coursDuSymbole(symbole) {
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(symbole) + "?range=5d&interval=1d";
  const r = await avecReessai(url);
  if (!r.ok) { console.log("  cours " + symbole + " : HTTP " + r.status); return null; }
  const j = await r.json();
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.meta) return null;
  const meta = res.meta || {};
  let prix = meta.regularMarketPrice;
  const devise = meta.currency || "";
  if (prix == null) return null;
  if (devise === "GBp") prix = prix / 100; // pence → livre
  const date = meta.regularMarketTime
    ? new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  return { prix: Math.round(prix * 100) / 100, devise, date };
}

// Boursorama : source principale pour les OPCVM/ETF.
// Yahoo Finance bloque les IP des serveurs GitHub Actions (HTTP 429 systématique),
// Boursorama répond et couvre bien les fonds français/luxembourgeois par ISIN.
async function coursBoursorama(isin) {
  const url = "https://www.boursorama.com/recherche/?query=" + encodeURIComponent(isin);
  try {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) { console.log("  Boursorama " + isin + " : HTTP " + r.status); return null; }
    const html = await r.text();
    if (html.indexOf(isin) === -1) return null; // pas la bonne page (liste de résultats ?) — on ne prend aucun risque
    const mPrix = html.match(/c-instrument--last[^>]*>([0-9][0-9\s\u00a0.,]*)</);
    if (!mPrix) return null;
    const mDevise = html.match(/c-instrument--currency[^>]*>([A-Za-z]{3})</) || html.match(/c-faceplate__price-currency[^>]*>\s*([A-Za-z]{3})</);
    const mDate = html.match(/c-instrument--date[^>]*>([0-9]{2}\/[0-9]{2}\/[0-9]{4})</);
    let prix = Number(mPrix[1].replace(/[\s\u00a0]/g, "").replace(",", "."));
    const devise = mDevise ? mDevise[1] : "EUR";
    if (!isFinite(prix) || prix <= 0) return null;
    if (devise === "GBp") prix = prix / 100; // pence → livre
    const date = mDate
      ? mDate[1].split("/").reverse().join("-")
      : new Date().toISOString().slice(0, 10);
    return { prix: Math.round(prix * 100) / 100, devise, date };
  } catch (e) {
    console.log("  Boursorama " + isin + " : " + (e && e.message ? e.message : e));
    return null;
  }
}

(async () => {
  const data = lireDonnees();
  const titres = data.titres || [];
  const cibles = titres.filter(t => t && t.isin && CATEGORIES_COTEES.indexOf(t.categorie) !== -1);
  console.log("Titres cotés à actualiser : " + cibles.length + " / " + titres.length);

  let maj = 0, tauxChange = 0, echecs = 0;
  for (const t of cibles) {
    try {
      let symbole = t.symboleYahoo;
      // Cryptos : essayer d'abord CoinGecko (pas de clé, fonctionne depuis GitHub Actions)
      if (t.categorie === "crypto" && !(symbole && String(symbole).slice(0, 3) === "cg:")) {
        const cgId = identifiantCoinGecko(t.isin);
        if (cgId) {
          const c = await coursCoinGecko(cgId);
          await sleep(DELAI_MS);
          if (c) {
            t.symboleYahoo = "cg:" + cgId; // mémorisé : les prochains passages passeront direct par CoinGecko
            if (c.prix === Number(t.cours) && c.date === t.dateCours) {
              console.log("  = " + t.nom + " : déjà à jour (" + c.prix + " €)");
            } else {
              console.log("  ✓ " + t.nom + " (CoinGecko : " + cgId + ") : " + t.cours + " → " + c.prix + " € (" + c.date + ")");
              t.cours = c.prix;
              t.dateCours = c.date;
              maj++;
            }
            continue;
          }
          console.log("  CoinGecko indisponible pour " + t.isin + " — tentative Yahoo…");
        }
        // pas d'ISIN pour les cryptos : le code saisi (ex. BTC) donne BTC-EUR sur Yahoo
        symbole = symbole || t.isin + "-EUR";
      }
      // Cryptos déjà résolues via CoinGecko lors d'un passage précédent
      if (symbole && String(symbole).slice(0, 3) === "cg:") {
        const c = await coursCoinGecko(String(symbole).slice(3));
        await sleep(DELAI_MS);
        if (c && (c.prix !== Number(t.cours) || c.date !== t.dateCours)) {
          console.log("  ✓ " + t.nom + " (CoinGecko) : " + t.cours + " → " + c.prix + " € (" + c.date + ")");
          t.cours = c.prix;
          t.dateCours = c.date;
          maj++;
        } else if (!c) {
          echecs++;
        }
        continue;
      }
      // 1) Boursorama d'abord (fonctionne depuis GitHub Actions, contrairement à Yahoo)
      const cb = await coursBoursorama(t.isin);
      await sleep(DELAI_MS);
      if (cb) {
        if (cb.devise !== "EUR" && cb.devise !== "GBp") {
          console.log("  ~ " + t.nom + " : coté en " + cb.devise + " sur Boursorama (pas en €) — valeur manuelle conservée");
          tauxChange++; continue;
        }
        if (cb.prix === Number(t.cours) && cb.date === t.dateCours) {
          console.log("  = " + t.nom + " : déjà à jour (" + cb.prix + " €, Boursorama)");
        } else {
          console.log("  ✓ " + t.nom + " (Boursorama) : " + t.cours + " → " + cb.prix + " € (" + cb.date + ")");
          t.cours = cb.prix;
          t.dateCours = cb.date;
          maj++;
        }
        continue;
      }
      // 2) Sinon, source Yahoo (souvent bloquée depuis GitHub Actions — secours)
      if (!symbole) {
        symbole = await chercherSymbole(t.isin);
        await sleep(DELAI_MS);
        if (symbole) { t.symboleYahoo = symbole; console.log("  " + t.isin + " → symbole Yahoo : " + symbole); }
      }
      if (!symbole) { console.log("  ✗ " + t.nom + " (" + t.isin + ") : symbole introuvable — valeur manuelle conservée"); echecs++; continue; }
      const c = await coursDuSymbole(symbole);
      await sleep(DELAI_MS);
      if (!c) { console.log("  ✗ " + t.nom + " : cours indisponible — valeur manuelle conservée"); echecs++; continue; }
      if (c.devise !== "EUR" && c.devise !== "GBp") {
        console.log("  ~ " + t.nom + " : coté en " + c.devise + " (pas en €) — valeur manuelle conservée pour éviter une erreur de conversion");
        tauxChange++; continue;
      }
      if (c.prix === Number(t.cours) && c.date === t.dateCours) {
        console.log("  = " + t.nom + " : déjà à jour (" + c.prix + " €)");
        continue;
      }
      console.log("  ✓ " + t.nom + " (" + symbole + ") : " + t.cours + " → " + c.prix + " € (" + c.date + ")");
      t.cours = c.prix;
      t.dateCours = c.date;
      maj++;
    } catch (e) {
      console.log("  ✗ " + t.nom + " : " + (e && e.message ? e.message : e));
      echecs++;
    }
  }

  if (maj > 0 || cibles.some(t => t.symboleYahoo)) {
    data.dateMaj = new Date().toISOString(); // horodatage affiché sur le site
    // Relevé quotidien de la valeur totale du portefeuille (graphique d'évolution),
    // avec répartition par famille (PER / PEA / Assurance vie / BTC / Autres)
    // pour le graphique en aires empilées de la page État.
    const aujISO = new Date().toISOString().slice(0, 10);
    let total = 0;
    const nomsComptes = {};
    (data.comptes || []).forEach(c => { nomsComptes[c.id] = c.nom || ""; });
    const familleDe = t => {
      const n = String(nomsComptes[t.compte] || "").toLowerCase();
      const cat = String(t.categorie || "").toLowerCase();
      if (cat === "crypto" || n.includes("bitcoin") || n.includes("crypto")) return "BTC";
      if (/(^|\W)per(\W|$)/.test(n) || n.includes("retraite")) return "PER";
      if (n.includes("pea")) return "PEA";
      if (n.includes("assurance") || n.includes(" vie") || n.includes("vie ")) return "Assurance vie";
      return "Autres";
    };
    const repartition = {};
    (data.titres || []).forEach(t => {
      total += Number(t.quantite || 0) * Number(t.cours || 0);
      const f = familleDe(t);
      repartition[f] = Math.round(((repartition[f] || 0) + Number(t.quantite || 0) * Number(t.cours || 0)) * 100) / 100;
    });
    let hist = (data.historique || []).filter(h => h && h.date && h.date !== aujISO);
    const existant = (data.historique || []).find(h => h && h.date === aujISO);
    if (!(existant && existant.source === "manuel")) {
      hist.push({ date: aujISO, valeur: Math.round(total * 100) / 100, repartition: repartition, source: "robot" });
    }
    hist.sort((a, b) => (String(a.date) < String(b.date) ? -1 : 1));
    data.historique = hist;
    ecrireDonnees(data);
    console.log("data.js mis à jour (" + maj + " cours, " + tauxChange + " hors € ignorés, " + echecs + " échecs)");
  } else {
    console.log("Aucun changement — data.js inchangé");
  }
  // toujours code de sortie 0 : un échec ponctuel de cotation ne doit pas marquer le workflow en erreur
  process.exit(0);
})();
