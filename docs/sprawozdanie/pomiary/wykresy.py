import json, sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
out = sys.argv[1]
w61 = json.load(open(sys.argv[2] + "/wyniki-6-1.json", encoding="utf-8"))
wob = json.load(open(sys.argv[2] + "/wyniki-obciazenie.json", encoding="utf-8"))
TXT, TXT2, GRID = "#191919", "#666666", "#e6e6e6"
S = ["#257de0", "#f47230", "#00b894"]
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "axes.edgecolor": GRID, "axes.labelcolor": TXT2,
                     "xtick.color": TXT2, "ytick.color": TXT2, "axes.spines.top": False, "axes.spines.right": False})
pl = lambda v: f"{v:,.0f}".replace(",", "\u00a0")

def styl(ax, tytul, ylab):
    ax.set_title(tytul, loc="left", color=TXT, fontsize=12, fontweight="bold", pad=12)
    ax.set_ylabel(ylab)
    ax.yaxis.grid(True, color=GRID, linewidth=0.8); ax.set_axisbelow(True)
    ax.tick_params(length=0)

# 6.1: mediana czasu trzech operacji przy 100 / 1000 / 10000 transakcjach sklepu
fig, ax = plt.subplots(figsize=(8, 4.2), dpi=200)
poz = w61["poziomy"]
grupy = [pl(p["poziom"]) for p in poz]
seria = [("Autoryzacja płatności", "autoryzacja"), ("Raport obrotów sklepu (3 węzły)", "raportObrotow"), ("Lista transakcji sklepu", "listaTransakcji")]
b = 0.26
for i, (nazwa, k) in enumerate(seria):
    xs = [g + (i - 1) * (b + 0.02) for g in range(len(poz))]
    ys = [p[k]["p50"] for p in poz]
    bars = ax.bar(xs, ys, b, color=S[i], label=nazwa, edgecolor="white", linewidth=1.5)
    for x, y in zip(xs, ys):
        ax.text(x, y + 0.4, f"{y:.0f}", ha="center", va="bottom", fontsize=8.5, color=TXT)
ax.set_xticks(range(len(poz)), [f"{g} transakcji" for g in grupy])
styl(ax, "Czas odpowiedzi nie rośnie z liczbą transakcji sklepu", "mediana czasu [ms]")
ax.legend(frameon=False, loc="upper right", fontsize=9)
ax.set_ylim(0, max(max(p[k]["p50"] for p in poz) for _, k in seria) * 1.3)
fig.tight_layout(); fig.savefig(f"{out}/6-1-czas-odpowiedzi.png"); plt.close(fig)

# 6.5: przepustowość i p95 dla rosnącej liczby zapytań (równoległość min(N, 20))
ser = {}
for s in wob["serie"]:
    if s["n"] == 100 and s["rownoleglosc"] != 20: continue
    ser[s["n"]] = s
ns = sorted(ser)
lab = [pl(n) for n in ns]
for plik, tytul, ylab, klucz, fmt in [
    ("6-5-przepustowosc.png", "Przepustowość rośnie do ok. 800 autoryzacji/s i się stabilizuje", "autoryzacje na sekundę", "przepustowosc", lambda v: f"{v:.0f}"),
    ("6-5-czas-p95.png", "Czas p95 autoryzacji przy rosnącej liczbie zapytań", "p95 czasu odpowiedzi [ms]", "p95", lambda v: f"{v:.0f} ms"),
]:
    fig, ax = plt.subplots(figsize=(8, 4), dpi=200)
    ys = [ser[n][klucz] for n in ns]
    ax.bar(range(len(ns)), ys, 0.6, color=S[0], edgecolor="white", linewidth=1.5)
    for x, y in enumerate(ys):
        ax.text(x, y + max(ys) * 0.015, fmt(y), ha="center", va="bottom", fontsize=9, color=TXT)
    ax.set_xticks(range(len(ns)), lab); ax.set_xlabel("liczba zapytań w teście (równolegle: min(N, 20))")
    styl(ax, tytul, ylab); ax.set_ylim(0, max(ys) * 1.15)
    fig.tight_layout(); fig.savefig(f"{out}/{plik}"); plt.close(fig)
print("ok")
