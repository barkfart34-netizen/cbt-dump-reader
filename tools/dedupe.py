import json, collections, csv, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")

dump = json.load(open(os.path.join(DATA, "full_dump.json"), encoding="utf-8"))
rows = dump.get("sheets", {}).get("Jawaban_Siswa", [])
if not rows:
    raise SystemExit("no Jawaban_Siswa rows")

latest = {}
for r in rows:
    k = (str(r["NISN"]), r["ID_Soal"])
    if k not in latest or r["_rowIndex"] > latest[k]["_rowIndex"]:
        latest[k] = r

students = collections.defaultdict(lambda: {"n": 0, "skor": 0.0, "final": 0})
for (nisn, qid), r in latest.items():
    s = students[nisn]
    s["n"] += 1
    try:
        s["skor"] += float(r["Skor_Otomatis"] or 0)
    except ValueError:
        pass
    if r["Status_Koreksi"] == "FINAL":
        s["final"] += 1

meta = {str(r["NISN"]): (r["Nama_Peserta"], r["Nama_Sekolah"], r["Kode_Mapel"]) for r in rows}
out = []
for nisn, s in students.items():
    name, school, mapel = meta[nisn]
    out.append({"NISN": nisn, "Nama_Peserta": name, "Nama_Sekolah": school, "Kode_Mapel": mapel,
                "Soal_Dijawab": s["n"], "Skor_Berjalan": round(s["skor"], 2), "Jawaban_FINAL": s["final"]})
out.sort(key=lambda x: -x["Skor_Berjalan"])

with open(os.path.join(DATA, "rekap_siswa_terbaru.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
    w.writeheader(); w.writerows(out)

# full answer export
cols = ["_rowIndex", "NISN", "Nama_Peserta", "Jenis_Kelamin", "Kelas", "Nama_Sekolah", "NPSN",
        "Kode_Mapel", "ID_Soal", "Tipe", "Jawaban_Siswa", "Skor_Otomatis", "Skor_Maksimal",
        "Status_Koreksi", "Timestamp"]
with open(os.path.join(DATA, "jawaban_siswa.csv"), "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
    w.writeheader()
    for r in rows:
        w.writerow(r)

print("students:", len(out), "| latest answers:", len(latest))
