import sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
out = sys.argv[1]
TXT, TXT2, LINE = "#191919", "#555555", "#8a8a8a"
plt.rcParams.update({"font.family": "DejaVu Sans"})

def box(ax, x, y, w, h, tytul, linie, fc="#ffffff", ec="#b9b9b9", tfs=11, lfs=8.5):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.12", fc=fc, ec=ec, lw=1.2))
    ax.text(x + w / 2, y + h - 0.32, tytul, ha="center", va="top", fontsize=tfs, fontweight="bold", color=TXT)
    for i, l in enumerate(linie):
        ax.text(x + w / 2, y + h - 0.78 - i * 0.36, l, ha="center", va="top", fontsize=lfs, color=TXT2)

def strzalka(ax, x1, y1, x2, y2, opis=None, dwa=False, dx=0.1):
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1), arrowprops=dict(arrowstyle="<|-|>" if dwa else "-|>", color=LINE, lw=1.3, shrinkA=0, shrinkB=0))
    if opis:
        ax.text((x1 + x2) / 2 + dx, (y1 + y2) / 2, opis, fontsize=8.5, color=TXT2, va="center", ha="left" if dx >= 0 else "right")

# --- Rysunek 1: architektura ---
fig, ax = plt.subplots(figsize=(10, 5.6), dpi=200)
ax.set_xlim(0, 15.6); ax.set_ylim(0, 8.4); ax.axis("off")
ax.text(0.2, 8.2, "Każda sieć autoryzuje płatności we własnym węźle", fontsize=13, fontweight="bold", color=TXT, va="top")
box(ax, 0.3, 5.75, 4.0, 1.2, "Sklep internetowy", ["REST + klucz API"], tfs=10.5)
box(ax, 0.3, 3.95, 4.0, 1.2, "Panel administracyjny", ["React (przeglądarka)"], tfs=10.5)
box(ax, 5.9, 4.6, 5.0, 2.0, "Bramka płatności", ["Spring Boot 4 – REST API", "routing do węzła po numerze BIN", "bez własnej bazy danych"], fc="#eef4fd", ec="#257de0")
strzalka(ax, 4.3, 6.35, 5.9, 5.95)
ax.text(5.1, 6.42, "płatność", fontsize=8.5, color=TXT2, ha="center", va="bottom")
strzalka(ax, 4.3, 4.55, 5.9, 5.15)
ax.text(5.1, 4.62, "REST / JSON", fontsize=8.5, color=TXT2, ha="center", va="top")
wezly = [("Węzeł 1 – Visa", ["Oracle w kontenerze Docker", "karty i transakcje Visa", "klienci i sklepy: kopia główna"]),
         ("Węzeł 2 – MasterCard", ["Oracle w kontenerze Docker", "karty i transakcje MasterCard", "klienci i sklepy: replika"]),
         ("Węzeł 3 – American Express", ["Oracle w kontenerze Docker", "karty i transakcje AmEx", "klienci i sklepy: replika"])]
xs = [0.3, 5.5, 10.7]
for x, (t, l) in zip(xs, wezly):
    box(ax, x, 1.0, 4.6, 1.85, t, l, tfs=9.8)
ax.plot([8.4, 8.4], [4.6, 3.55], color=LINE, lw=1.3)
ax.plot([2.6, 13.0], [3.55, 3.55], color=LINE, lw=1.3)
for x in xs:
    ax.annotate("", xy=(x + 2.3, 2.85), xytext=(x + 2.3, 3.55), arrowprops=dict(arrowstyle="-|>", color=LINE, lw=1.3))
ax.text(8.5, 3.75, "JDBC", fontsize=8.5, color=TXT2)
ax.plot([2.6, 2.6, 13.0, 13.0], [1.0, 0.55, 0.55, 1.0], color="#257de0", lw=1.3, ls=(0, (4, 3)))
ax.plot([7.8, 7.8], [1.0, 0.55], color="#257de0", lw=1.3, ls=(0, (4, 3)))
ax.text(7.8, 0.38, "DATABASE LINK między węzłami: replikacja klientów i sklepów co 30 s, zapis na kilku węzłach przez 2PC",
        fontsize=8.5, color=TXT2, ha="center", va="top")
fig.savefig(f"{out}/rys1-architektura.png", bbox_inches="tight", facecolor="white"); plt.close(fig)

# --- Rysunek 3: ERD ---
T = {
 "siec_kartowa": ["PK id_sieci", "kod  (VISA / MC / AMEX)", "nazwa", "nr_wezla"],
 "zakres_bin": ["PK id_zakresu", "FK id_sieci", "bin_od", "bin_do", "dlugosc_pan"],
 "uzytkownik": ["PK id_uzytkownika", "FK id_sieci  (operator)", "login", "hash_hasla", "rola  (ADMIN / OPERATOR)", "status"],
 "zadanie_panelu": ["PK id_uzytkownika", "PK klucz", "odcisk", "status_http", "odpowiedz", "data_utworzenia"],
 "klient": ["PK id_klienta", "imie", "nazwisko", "email", "telefon", "kraj", "data_rejestracji", "status"],
 "karta": ["PK id_karty", "FK id_klienta", "FK id_sieci", "numer_maskowany", "token", "data_waznosci", "limit_kredytowy", "dostepne_srodki", "waluta", "status", "data_wydania"],
 "transakcja": ["PK id_transakcji", "FK id_transakcji_pierwotnej", "FK id_karty", "FK id_sklepu", "id_zadania", "rrn", "typ", "kwota", "waluta", "data_transakcji", "status", "kod_odpowiedzi"],
 "sklep": ["PK id_sklepu", "nazwa", "nip", "kategoria_mcc", "url", "email_kontaktowy", "status", "hash_klucza_api"],
}
GR = {"rep": ("#eef4fd", "#257de0", "replikowane (kopia główna: węzeł Visa)"),
      "frag": ("#fff1e8", "#f47230", "fragmentowane według sieci"),
      "lok": ("#f2f2f2", "#8a8a8a", "lokalne na każdym węźle, bez replikacji")}
grupa = {"siec_kartowa": "rep", "zakres_bin": "rep", "uzytkownik": "rep", "klient": "rep", "sklep": "rep", "karta": "frag", "transakcja": "frag", "zadanie_panelu": "lok"}
W, RH, HH = 3.4, 0.34, 0.55
poz = {"zakres_bin": (0.3, 14.2), "siec_kartowa": (5.0, 14.2), "uzytkownik": (9.7, 14.2), "zadanie_panelu": (14.4, 14.2),
       "klient": (0.3, 9.6), "karta": (5.0, 9.6), "transakcja": (9.7, 9.6), "sklep": (14.4, 9.6)}
fig, ax = plt.subplots(figsize=(12, 7.6), dpi=200)
ax.set_xlim(0, 18.1); ax.set_ylim(4.2, 15.0); ax.axis("off")
geo = {}
for n, kol in T.items():
    x, ytop = poz[n]; h = HH + RH * len(kol) + 0.12
    fc, ec, _ = GR[grupa[n]]
    ax.add_patch(FancyBboxPatch((x, ytop - h), W, h, boxstyle="round,pad=0,rounding_size=0.08", fc="white", ec=ec, lw=1.3))
    ax.add_patch(FancyBboxPatch((x, ytop - HH), W, HH, boxstyle="round,pad=0,rounding_size=0.08", fc=fc, ec=ec, lw=1.3))
    ax.text(x + 0.15, ytop - HH / 2, n, fontsize=10, fontweight="bold", color=TXT, va="center")
    for i, k in enumerate(kol):
        y = ytop - HH - 0.08 - RH * (i + 0.5)
        if k.startswith(("PK ", "FK ")):
            ax.text(x + 0.15, y, k[:2], fontsize=7, fontweight="bold", color=ec, va="center")
            ax.text(x + 0.62, y, k[3:], fontsize=8, color=TXT, va="center", fontweight="bold" if k.startswith("PK") else "normal")
        else:
            ax.text(x + 0.62, y, k, fontsize=8, color=TXT2, va="center")
    geo[n] = (x, ytop, h)
def wiersz(n, kol):
    x, ytop, h = geo[n]; i = [k.split()[1] if k[:3] in ("PK ", "FK ") else k for k in T[n]].index(kol)
    return ytop - HH - 0.08 - RH * (i + 0.5)
def rel(a, ka, b, kb, opis="N : 1"):
    xa, _, _ = geo[a]; xb, _, _ = geo[b]; ya, yb = wiersz(a, ka), wiersz(b, kb)
    if xa < xb: x1, x2 = xa + W, xb
    elif xa > xb: x1, x2 = xa, xb + W
    else: x1, x2 = xa + W, xb + W
    xm = (x1 + x2) / 2 if xa != xb else x1 + 0.4
    ax.plot([x1, xm, xm, x2], [ya, ya, yb, yb], color=LINE, lw=1.1)
    ax.plot([x2], [yb], marker="o", ms=3.5, color=LINE)
    ax.text(x1 + (0.08 if x1 < x2 else -0.08), ya + 0.1, "N", fontsize=7, color=TXT2, ha="left" if x1 < x2 else "right")
    ax.text(x2 + (-0.08 if x1 < x2 else 0.08), yb + 0.1, "1", fontsize=7, color=TXT2, ha="right" if x1 < x2 else "left")
rel("zakres_bin", "id_sieci", "siec_kartowa", "id_sieci")
rel("uzytkownik", "id_sieci", "siec_kartowa", "id_sieci")
rel("zadanie_panelu", "id_uzytkownika", "uzytkownik", "id_uzytkownika")
rel("karta", "id_klienta", "klient", "id_klienta")
rel("transakcja", "id_karty", "karta", "id_karty")
rel("transakcja", "id_sklepu", "sklep", "id_sklepu")
# karta.id_sieci -> siec_kartowa (pionowo)
xk, ytk, hk = geo["karta"]; xs_, yts, hs = geo["siec_kartowa"]; xv = xk + W / 2
ax.plot([xv, xv], [ytk, yts - hs], color=LINE, lw=1.1)
ax.plot([xv], [yts - hs], marker="o", ms=3.5, color=LINE)
ax.text(xv + 0.1, ytk + 0.12, "N  (karta.id_sieci)", fontsize=7, color=TXT2); ax.text(xv + 0.1, yts - hs - 0.25, "1", fontsize=7, color=TXT2)
# transakcja -> transakcja (zwrot)
xt, ytt, ht = geo["transakcja"]; y1, y2 = wiersz("transakcja", "id_transakcji_pierwotnej"), wiersz("transakcja", "id_transakcji")
ax.plot([xt, xt - 0.3, xt - 0.3, xt], [y1, y1, y2, y2], color=LINE, lw=1.1); ax.plot([xt], [y2], marker="o", ms=3.5, color=LINE)
ax.text(xt - 0.35, (y1 + y2) / 2, "zwrot", fontsize=7, color=TXT2, ha="right", va="center", rotation=90)
for i, k in enumerate(["rep", "frag", "lok"]):
    fc, ec, opis = GR[k]
    ax.add_patch(FancyBboxPatch((0.3 + i * 5.8, 4.35), 0.45, 0.32, boxstyle="round,pad=0,rounding_size=0.05", fc=fc, ec=ec, lw=1.2))
    ax.text(0.9 + i * 5.8, 4.51, opis, fontsize=8.5, color=TXT, va="center")
fig.savefig(f"{out}/rys3-erd.png", bbox_inches="tight", facecolor="white"); plt.close(fig)
print("ok")
