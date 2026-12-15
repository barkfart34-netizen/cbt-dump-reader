import json, os, csv, collections, glob
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "out")
OUT = os.path.join(ROOT, "public", "data")
os.makedirs(OUT, exist_ok=True)

def load(name):
    p = os.path.join(SRC, name)
    if not os.path.exists(p):
        p = os.path.join(OUT, name)
    try:
        return json.load(open(p, encoding="utf-8"))
    except Exception:
        return None

def unwrap(x):
    return x.get("data") if isinstance(x, dict) and "ok" in x else x

# label -> sheet name
known = {
    "sheetData_Peserta": "Peserta",
    "sheet_Jawaban_Siswa": "Jawaban_Siswa",
    "sheetData_Pengaturan": "Pengaturan",
}

sheets = {}
for f in glob.glob(os.path.join(SRC, "*.json")):
    label = os.path.basename(f)[:-5]
    if label in ("settingsMap", "initial_exam_info", "initialExamInfo"):
        continue
    sheet = known.get(label)
    if not sheet and label.startswith("sheet_"):
        sheet = label[len("sheet_"):]
    if not sheet:
        continue
    payload = load(os.path.basename(f))
    data = unwrap(payload)
    if isinstance(data, list) and data:
        sheets[sheet] = data

if not sheets:
    raise SystemExit("no sheet output found in tools/out")

master = {
    "exported_at": date.today().isoformat(),
    "source": "https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec",
    "sheets": sheets,
}
json.dump(master, open(os.path.join(OUT, "full_dump.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

for name, rows in sheets.items():
    cols, seen = [], set()
    for r in rows:
        for k in r.keys():
            if k not in seen and k != "_rowIndex":
                seen.add(k); cols.append(k)
    with open(os.path.join(OUT, name.lower() + ".csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in cols})
    print("wrote", name, len(rows), "rows")

settings = unwrap(load("settingsMap.json"))
if settings:
    json.dump(settings, open(os.path.join(OUT, "settings.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

exam = unwrap(load("initial_exam_info.json")) or unwrap(load("initialExamInfo.json"))
if exam:
    json.dump(exam, open(os.path.join(OUT, "exam_info.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

peserta = sheets.get("Peserta", [])
if peserta:
    with open(os.path.join(OUT, "peserta.csv"), "w", newline="", encoding="utf-8-sig") as f:
        cols = [k for k in peserta[0].keys() if k != "_rowIndex"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader(); w.writerows(peserta)

    schools = collections.Counter()
    npsn = {}
    active = 0
    for r in peserta:
        schools[r.get("Nama_Sekolah") or "(tanpa sekolah)"] += 1
        npsn[r.get("Nama_Sekolah") or "(tanpa sekolah)"] = r.get("NPSN", "")
        if str(r.get("Status_Ujian") or "").strip():
            active += 1
    with open(os.path.join(OUT, "sekolah.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=["Nama_Sekolah", "NPSN", "Jumlah_Peserta"])
        w.writeheader()
        for k, v in sorted(schools.items(), key=lambda x: -x[1]):
            w.writerow({"Nama_Sekolah": k, "NPSN": npsn.get(k, ""), "Jumlah_Peserta": v})
    with open(os.path.join(OUT, "peserta_aktif.csv"), "w", newline="", encoding="utf-8-sig") as f:
        cols = [k for k in peserta[0].keys() if k != "_rowIndex"]
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        w.writerows([r for r in peserta if str(r.get("Status_Ujian") or "").strip()])

summary = {
    "exported_at": master["exported_at"],
    "source": master["source"],
    "data_sets": {k: len(v) for k, v in sheets.items()},
    "peserta_total": len(peserta),
    "unique_nisn": len({str(r.get("NISN")) for r in peserta}),
    "sekolah_total": len(schools),
    "status_counts": dict(collections.Counter((str(r.get("Status_Ujian") or "").strip() or "(kosong)") for r in peserta)),
    "violations_logged": sum(1 for r in peserta if r.get("Jumlah_Pelanggaran") not in ("", 0, None)),
}
json.dump(summary, open(os.path.join(OUT, "summary.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(summary, ensure_ascii=False, indent=1))
