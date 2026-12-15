import json, collections, itertools, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")

dump = json.load(open(os.path.join(DATA, "full_dump.json"), encoding="utf-8"))
rows = dump.get("sheets", {}).get("Jawaban_Siswa", [])
if not rows:
    raise SystemExit("no Jawaban_Siswa rows")

byq = collections.defaultdict(list)
for r in rows:
    byq[r["ID_Soal"]].append(r)

def norm_pgk(s):
    parts = [p.strip() for p in str(s).split(",") if p.strip()]
    return ",".join(sorted(parts))

def parse_bs(s):
    m = {}
    for part in str(s).split("|"):
        if ":" in part:
            k, v = part.split(":", 1)
            m[k.strip()] = v.strip()
    return m

keys = []
for qid, rs in sorted(byq.items()):
    tipe = rs[0]["Tipe"]
    entry = {"ID_Soal": qid, "Tipe": tipe, "Rows": len(rs)}
    full = [r for r in rs if float(r["Skor_Otomatis"] or 0) >= 19.99]
    if tipe == "PG":
        cnt = collections.Counter(str(r["Jawaban_Siswa"]).strip() for r in full)
        entry["Kunci"] = cnt.most_common(1)[0][0] if cnt else None
        entry["Full_Score_Rows"] = len(full)
        entry["Candidates"] = dict(cnt)
    elif tipe == "PG_KOMPLEKS":
        cnt = collections.Counter(norm_pgk(r["Jawaban_Siswa"]) for r in full)
        entry["Kunci"] = cnt.most_common(1)[0][0] if cnt else None
        entry["Full_Score_Rows"] = len(full)
        entry["Candidates"] = dict(cnt)
    else:
        parsed = [(parse_bs(r["Jawaban_Siswa"]), float(r["Skor_Otomatis"] or 0)) for r in rs]
        idx = sorted({k for m, _ in parsed for k in m})
        entry["Model_Fit_Rows"] = 0
        entry["Kunci"] = None
        if idx:
            best, best_hits = None, -1
            for combo in itertools.product(["BENAR", "SALAH"], repeat=len(idx)):
                key = dict(zip(idx, combo))
                hits = 0
                for m, sc in parsed:
                    correct = sum(1 for k in idx if m.get(k) == key[k])
                    pred = round(correct / len(idx) * 20, 2)
                    if abs(pred - sc) < 0.05:
                        hits += 1
                if hits > best_hits:
                    best, best_hits = key, hits
            if best:
                entry["Kunci"] = "|".join(f"{k}:{best[k]}" for k in idx)
                entry["Model_Fit_Rows"] = best_hits
    keys.append(entry)

json.dump(keys, open(os.path.join(DATA, "kunci_jawaban.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
with open(os.path.join(DATA, "kunci_jawaban.csv"), "w", newline="", encoding="utf-8-sig") as f:
    f.write("ID_Soal,Tipe,Kunci\n")
    for k in keys:
        f.write(f"{k['ID_Soal']},{k['Tipe']},\"{k.get('Kunci') or ''}\"\n")

missing = [k["ID_Soal"] for k in keys if not k.get("Kunci")]
print("keys:", len(keys) - len(missing), "/", len(keys), "| missing:", ", ".join(missing))
