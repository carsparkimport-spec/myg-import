#!/usr/bin/env python3
"""
Extraction Excel du stock Stockcoach, usage interne uniquement (rien n'est
publie sur le site). Donnees administratives incluses : pays d'origine, pays
ou la vente est interdite, localisation actuelle, documents fournis, accessoires.
Pas de photos.

Compare avec notre stock actuel (stockcoach-vehicles.json = catalogue connu,
stockcoach-prices.json = vehicules publies avec leur prix de vente).

Onglets :
  Stockcoach      une ligne par vehicule en stock chez Stockcoach, avec son
                  evolution (Nouveau / Deja connu / Prix modifie) ; la colonne
                  "Prix de vente (EUR)" est pre-remplie pour les vehicules publies
                  et se relit avec scripts/stockcoach-import-prices.py
  Options         une ligne par option et par vehicule (filtrable / tableau croise)
  Sortis du stock vehicules de notre catalogue absents du stock Stockcoach
  Resume          chiffres cles de l'evolution
  Statistiques    repartitions (origine, localisation, pays interdits, documents...)

Variables d'environnement : STOCKCOACH_EMAIL, STOCKCOACH_PASSWORD, STOCKCOACH_ENV

Usage :
  python3 scripts/stockcoach-export-excel.py [fichier.xlsx]
  (defaut : exports/stockcoach-stock-AAAA-MM-JJ.xlsx)
"""
import datetime
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

ENV = "prod" if os.environ.get("STOCKCOACH_ENV") == "prod" else "beta"
BASE_URL = f"https://{ENV}.stockcoach.app/api/public"

DOCUMENTS = {
    "RegistrationIncluded": "Carte grise",
    "ConformityIncluded": "COC",
    "MaintenanceBookletIncluded": "Carnet d'entretien",
}
ACCESSORIES = {
    "SecondKey": "Double de clé",
    "SinglePhaseChargingCable": "Câble de charge monophasé",
    "SinglePhaseChargingCableSocket": "Câble de charge monophasé (prise domestique)",
    "ThreePhaseChargingCable": "Câble de charge triphasé",
}
OPTION_TYPES = {"Comfort": "Confort", "Safety": "Sécurité", "Infotainment": "Multimédia", "Extras": "Extras"}
CELL_MAX = 32000  # limite Excel : 32 767 caracteres par cellule
CONDITIONS = {"New": "Neuf", "Pre-registered": "0 km / Immatriculé", "Used": "Occasion"}


def api(path, token=None, body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE_URL + path, data=data, headers=headers)
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read() or b"{}")


def fetch_stock():
    email, password = os.environ.get("STOCKCOACH_EMAIL"), os.environ.get("STOCKCOACH_PASSWORD")
    if not email or not password:
        sys.exit("STOCKCOACH_EMAIL et STOCKCOACH_PASSWORD doivent etre definis.")
    token = api("/v1/Auth", body={"email": email, "password": password})["accessToken"]["jwtToken"]
    vehicles, page, total_pages = [], 1, 1
    while page <= total_pages:
        params = urllib.parse.urlencode({"CurrentPage": page, "PageSize": 100})
        res = api(f"/v1/Vehicle?{params}", token)
        vehicles += res.get("items") or []
        total_pages = res.get("totalPages") or 1
        print(f"  page {page}/{total_pages}")
        page += 1
    stock = [v for v in vehicles if v.get("availability") == "STOCK"]
    print(f"  options de {len(stock)} vehicules...")
    with ThreadPoolExecutor(8) as pool:
        details = list(pool.map(lambda v: detail(v["id"], token), stock))
    # 404 : vehicule sorti du stock entre la lecture de la liste et celle de sa fiche
    stock = [v for v, d in zip(stock, details) if d is not None]
    for v, d in zip(stock, [d for d in details if d is not None]):
        for key in ("options", "equipments", "damages"):
            v[key] = d.get(key) or []
    return stock


def detail(vehicle_id, token):
    try:
        return api(f"/v1/Vehicle/{vehicle_id}", token)
    except urllib.error.HTTPError as err:
        if err.code == 404:
            return None
        raise


def date(value):
    return datetime.date.fromisoformat(value[:10]) if value else None


def names(items, labels):
    return ", ".join(labels.get(i["name"], i["name"]) for i in items or [])


def load_json(path, fallback):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return fallback


def evolution(v, known):
    k = known.get(str(v.get("id")))
    if not k:
        return "Nouveau", None
    price = (v.get("pricing") or {}).get("price", {}).get("price")
    if price is not None and k.get("price") is not None and round(price) != round(k["price"]):
        return "Prix modifié", k["price"]
    return "Déjà connu", k.get("price")


def joined(values):
    text = ", ".join(values)
    return text if len(text) <= CELL_MAX else text[:CELL_MAX] + "..."


def options_by_type(v):
    groups = {label: [] for label in OPTION_TYPES.values()}
    for o in v.get("options") or []:
        groups.setdefault(OPTION_TYPES.get(o.get("optionTypeName"), o.get("optionTypeName") or "Autre"), []).append(o.get("name"))
    return groups


def row(v, known, prices):
    g, e, gb = v.get("generalInfo") or {}, v.get("engine") or {}, v.get("gearbox") or {}
    w, a = v.get("warranty") or {}, v.get("administration") or {}
    loc = a.get("currentLocation") or {}
    forbidden = a.get("forbiddenCountryCodes") or []
    status, old_price = evolution(v, known)
    sid = str(v.get("id"))
    catalogue = (v.get("pricing") or {}).get("price", {}).get("cataloguePriceDto") or {}
    color = (v.get("body") or {}).get("color") or {}
    options = options_by_type(v)
    return {
        "ID source": v.get("id"),
        "Évolution": status,
        "Publié sur le site": "Oui" if sid in prices else "Non",
        "Prix de vente (EUR)": prices.get(sid),
        "VIN": v.get("vin"),
        "Réf. externe": v.get("externalReference"),
        "Marque": g.get("make"),
        "Modèle": g.get("model"),
        "Finition": g.get("finish"),
        "État": CONDITIONS.get(g.get("vehicleCondition"), g.get("vehicleCondition")),
        "Kilométrage": g.get("mileage"),
        "Carburant": e.get("fuelType"),
        "Puissance (ch)": e.get("powerHp"),
        "Boîte": gb.get("gearbox"),
        "1re immatriculation": date(w.get("firstRegistrationDate")),
        "Pays d'immatriculation": w.get("registrationCountry"),
        "Prix Stockcoach (EUR)": (v.get("pricing") or {}).get("price", {}).get("price"),
        "Ancien prix Stockcoach (EUR)": old_price if status == "Prix modifié" else None,
        "Prix catalogue finition (EUR)": catalogue.get("catalogueTrimPrice"),
        "Prix catalogue options (EUR)": catalogue.get("catalogueOptionsPrice"),
        "Coût réparation dégâts (EUR)": g.get("damageRepairCost"),
        "Dégâts": len(v.get("damages") or []),
        "Couleur": color.get("name"),
        "Couleur constructeur": color.get("factoryCode"),
        "Peinture métallisée": "Oui" if color.get("metallicColor") else "Non",
        "Sellerie": (v.get("interior") or {}).get("upholstery"),
        "Nb options": len(v.get("options") or []),
        **{f"Options {label}": joined(names) for label, names in options.items()},
        "Équipements constructeur": joined(e.get("name") or e.get("originalName") or "" for e in v.get("equipments") or []),
        "Pays d'origine": a.get("originCountry"),
        "Code pays d'origine": a.get("originCountryCode"),
        "Vente interdite en France": "Oui" if "FR" in forbidden else "Non",
        "Pays où la vente est interdite": ", ".join(forbidden),
        "Localisation - pays": loc.get("country"),
        "Localisation - ville": loc.get("city"),
        "Localisation - code postal": loc.get("zipCode"),
        "Disponibilité estimée": date(a.get("estimatedDate")),
        "Documents fournis": names(a.get("documents"), DOCUMENTS),
        "Accessoires": names(a.get("accessories"), ACCESSORIES),
        "Dernière mise à jour": date(v.get("lastUpdatedDate")),
    }


def write_sheet(ws, header, rows):
    ws.append(header)
    for r in rows:
        ws.append(r)
    for cell in ws[1]:
        cell.font = Font(bold=True)
    ws.freeze_panes = "A2"
    for i, col in enumerate(ws.iter_cols(max_row=min(ws.max_row, 300)), 1):
        width = max(len(str(c.value or "")) for c in col)
        ws.column_dimensions[get_column_letter(i)].width = min(max(width + 2, 10), 45)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else f"exports/stockcoach-stock-{datetime.date.today()}.xlsx"
    print(f"Extraction Stockcoach ({ENV})...")
    vehicles = fetch_stock()
    known = {str(v["_sourceId"]): v for v in load_json("stockcoach-vehicles.json", []) if v.get("status") != "Retire"}
    prices = load_json("stockcoach-prices.json", {})
    rows = [row(v, known, prices) for v in vehicles]
    rows.sort(key=lambda r: (["Nouveau", "Prix modifié", "Déjà connu"].index(r["Évolution"]), r["Marque"] or "", r["Modèle"] or ""))

    wb = Workbook()
    ws = wb.active
    ws.title = "Stockcoach"
    header = list(rows[0]) if rows else []
    write_sheet(ws, header, [list(r.values()) for r in rows])
    ws.auto_filter.ref = ws.dimensions
    for r in ws.iter_rows(min_row=2):
        for c in r:
            if isinstance(c.value, datetime.date):
                c.number_format = "DD/MM/YYYY"

    option_rows = [[v.get("id"), v.get("vin"), (v.get("generalInfo") or {}).get("make"), (v.get("generalInfo") or {}).get("model"),
                    (v.get("generalInfo") or {}).get("finish"), (v.get("pricing") or {}).get("price", {}).get("price"),
                    OPTION_TYPES.get(o.get("optionTypeName"), o.get("optionTypeName")), o.get("name")]
                   for v in vehicles for o in v.get("options") or []]
    ws = wb.create_sheet("Options")
    write_sheet(ws, ["ID source", "VIN", "Marque", "Modèle", "Finition", "Prix Stockcoach (EUR)", "Catégorie", "Option"], option_rows)
    ws.auto_filter.ref = ws.dimensions

    current_ids = {str(v.get("id")) for v in vehicles}
    gone = [k for sid, k in known.items() if sid not in current_ids]
    gone_rows = [[k["_sourceId"], k.get("_vin"), k.get("make"), k.get("model"), k.get("year"), k.get("mileage"),
                  k.get("price"), "Oui" if str(k["_sourceId"]) in prices else "Non", prices.get(str(k["_sourceId"]))]
                 for k in sorted(gone, key=lambda k: (str(k["_sourceId"]) not in prices, k.get("make") or "", k.get("model") or ""))]
    write_sheet(wb.create_sheet("Sortis du stock"),
                ["ID source", "VIN", "Marque", "Modèle", "Année", "Kilométrage", "Dernier prix Stockcoach (EUR)",
                 "Publié sur le site", "Prix de vente (EUR)"], gone_rows)

    evo = Counter(r["Évolution"] for r in rows)
    summary = [
        ["Véhicules en stock chez Stockcoach aujourd'hui", len(rows)],
        ["Véhicules dans notre stock actuel (catalogue)", len(known)],
        ["Nouveaux véhicules", evo["Nouveau"]],
        ["Déjà connus, prix Stockcoach modifié", evo["Prix modifié"]],
        ["Déjà connus, sans changement de prix", evo["Déjà connu"]],
        ["Sortis du stock Stockcoach (vendus / retirés)", len(gone)],
        ["Véhicules publiés sur le site", len(prices)],
        ["  dont toujours en stock chez Stockcoach", sum(1 for sid in prices if sid in current_ids)],
        ["  dont sortis du stock Stockcoach", sum(1 for sid in prices if sid not in current_ids)],
    ]
    write_sheet(wb.create_sheet("Résumé"), ["Indicateur", "Nombre"], summary)

    admins = [v.get("administration") or {} for v in vehicles]
    counters = [
        ("Pays d'origine", Counter(a.get("originCountry") for a in admins)),
        ("Localisation - pays", Counter((a.get("currentLocation") or {}).get("country") for a in admins)),
        ("Localisation - ville", Counter((a.get("currentLocation") or {}).get("city") for a in admins)),
        ("Vente interdite dans le pays", Counter(c for a in admins for c in a.get("forbiddenCountryCodes") or [])),
        ("Documents fournis", Counter(DOCUMENTS.get(d["name"], d["name"]) for a in admins for d in a.get("documents") or [])),
        ("Accessoires", Counter(ACCESSORIES.get(d["name"], d["name"]) for a in admins for d in a.get("accessories") or [])),
        ("Évolution", evo),
        ("État", Counter(r["État"] for r in rows)),
        ("Option", Counter(o.get("name") for v in vehicles for o in v.get("options") or [])),
        ("Marque", Counter(r["Marque"] for r in rows)),
    ]
    stats = []
    for title, counter in counters:
        for value, n in counter.most_common():
            stats.append([title, value or "(non renseigné)", n, round(100 * n / len(rows), 1)])
    write_sheet(wb.create_sheet("Statistiques"), ["Catégorie", "Valeur", "Véhicules", "% du stock"], stats)

    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    wb.save(out)
    print(f"{len(rows)} vehicules exportes dans {out}")
    for label, n in summary:
        print(f"  {label} : {n}")


if __name__ == "__main__":
    main()
