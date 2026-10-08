#!/usr/bin/env node
// ============================================================
// AUTOSCOUT24 - Récupération des annonces du compte
// Usage: node RECUPERER_ANNONCES.js
// Exporte les annonces en ligne vers exports/autoscout24-annonces-AAAA-MM-JJ.json et .csv
// ============================================================

const https = require('https');
const fs = require('fs');
const path = require('path');

// ---- Configuration (Secrets Replit) ----
const AS24_USERNAME = process.env.AS24_USERNAME;
const AS24_PASSWORD = process.env.AS24_PASSWORD;
// Identifiant VENDEUR AutoScout24 (différent du numéro client).
const AS24_SELLER_ID = Number(process.env.AS24_SELLER_ID || 63333635);

if (!AS24_USERNAME || !AS24_PASSWORD) {
  console.error('❌ Secrets manquants : AS24_USERNAME et AS24_PASSWORD doivent être définis.');
  process.exit(1);
}

const ENDPOINT = 'https://listing-search.api.autoscout24.com/graphql';
const AUTH = 'Basic ' + Buffer.from(`${AS24_USERNAME}:${AS24_PASSWORD}`).toString('base64');

// ============================================================
// Requête GraphQL
// ============================================================
const QUERY = `
query($c: Customer_) {
  search {
    listings(customer: $c, locale: fr_FR) {
      metadata { totalItems totalPages }
      listings {
        id
        details {
          title
          webPage
          externalCustomerId
          publication { createdTimestampWithOffset changedTimestampWithOffset accurateState isNew }
          vehicle {
            classification {
              make { formatted }
              model { formatted }
              modelYear
            }
            condition {
              mileageInKm { formatted }
              firstRegistrationDate { formatted }
            }
            fuels { primary { type { formatted } } }
            engine { power { hp { formatted } kw { formatted } } }
          }
          prices { public { amountInEUR { formatted } } }
          location { city zip countryCode }
          statistics { leadsRange }
          media {
            images {
              ... on StandardImage { formats { jpg { size1280x960 } } }
            }
          }
        }
      }
    }
  }
}`;

function gqlRequest(query, variables) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query, variables });
    const url = new URL(ENDPOINT);
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname,
        method: 'POST',
        headers: {
          Authorization: AUTH,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Accept: 'application/json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            if (json.errors) return reject(new Error(json.errors.map((e) => e.message).join(' | ')));
            resolve(json.data);
          } catch (e) {
            reject(new Error(`HTTP ${res.statusCode}: ${data.slice(0, 300)}`));
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ---- Mise à plat d'une annonce ----
const g = (o) => (o && o.formatted != null ? o.formatted : null);

function flatten(listing) {
  const d = listing.details || {};
  const v = d.vehicle || {};
  const c = v.classification || {};
  const cond = v.condition || {};
  const pub = d.publication || {};
  const loc = d.location || {};
  const price = ((d.prices || {}).public || {}).amountInEUR;
  const hp = (((v.engine || {}).power || {}).hp) || null;
  const fuel = (((v.fuels || {}).primary) || {}).type;
  const photos = ((d.media || {}).images || [])
    .map((img) => ((((img.formats || {}).jpg) || {}).size1280x960))
    .filter(Boolean);

  return {
    guid: listing.id,
    marque: g(c.make),
    modele: g(c.model),
    titre: d.title,
    anneeModele: c.modelYear || null,
    prixEUR: g(price),
    kilometrage: g(cond.mileageInKm),
    carburant: g(fuel),
    puissanceCh: g(hp),
    premiereImmatriculation: g(cond.firstRegistrationDate),
    ville: loc.city,
    codePostal: loc.zip,
    pays: loc.countryCode,
    referenceInterne: d.externalCustomerId || null,
    leads: d.statistics ? d.statistics.leadsRange : null,
    etat: pub.accurateState,
    estNeuf: pub.isNew,
    creeLe: pub.createdTimestampWithOffset,
    modifieLe: pub.changedTimestampWithOffset,
    page: d.webPage,
    nbPhotos: photos.length,
    photos,
  };
}

// ---- Écriture CSV ----
function toCsv(rows) {
  const cols = [
    'guid', 'marque', 'modele', 'titre', 'anneeModele', 'prixEUR', 'kilometrage',
    'carburant', 'puissanceCh', 'premiereImmatriculation', 'ville', 'codePostal',
    'pays', 'referenceInterne', 'leads', 'etat', 'estNeuf', 'creeLe', 'modifieLe',
    'nbPhotos', 'page',
  ];
  const esc = (val) => {
    const s = val == null ? '' : String(val);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [cols.join(';')];
  for (const r of rows) lines.push(cols.map((k) => esc(r[k])).join(';'));
  return '﻿' + lines.join('\n'); // BOM pour Excel
}

// ============================================================
async function main() {
  console.log(`🔎 Récupération des annonces du vendeur ${AS24_SELLER_ID}...`);
  const data = await gqlRequest(QUERY, { c: { id: AS24_SELLER_ID } });
  const result = data.search.listings;
  const rows = (result.listings || []).map(flatten);

  console.log(`✅ ${result.metadata.totalItems} annonce(s) en ligne, ${rows.length} récupérée(s).\n`);
  rows.forEach((r, i) =>
    console.log(`${i + 1}. ${r.marque} ${r.modele} — ${r.prixEUR} (${r.kilometrage} km, ${r.carburant})`)
  );

  const dir = path.join(__dirname, 'exports');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const jsonPath = path.join(dir, `autoscout24-annonces-${stamp}.json`);
  const csvPath = path.join(dir, `autoscout24-annonces-${stamp}.csv`);

  fs.writeFileSync(jsonPath, JSON.stringify({ recupereLe: new Date().toISOString(), vendeur: AS24_SELLER_ID, total: result.metadata.totalItems, annonces: rows }, null, 2));
  fs.writeFileSync(csvPath, toCsv(rows));

  console.log(`\n💾 JSON : ${path.relative(process.cwd(), jsonPath)}`);
  console.log(`💾 CSV  : ${path.relative(process.cwd(), csvPath)}`);
}

main().catch((e) => {
  console.error('❌ Erreur :', e.message);
  process.exit(1);
});
