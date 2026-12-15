import sys, json
sys.path.insert(0, r"E:\Experiment\cbt-dump-reader\tools")
from http_rpc import call
S = lambda x: json.dumps(x, ensure_ascii=False)[:700]

print("=== recordViolation positional variants ===")
for args in [
    ("91234501", "BIN-09", "probe-pos"),
    ("91234501", "BIN-09"),
]:
    try:
        print(args, "=>", S(call("recordViolation", *args)))
    except Exception as e:
        print(args, "=> ERROR", str(e)[:200])

print("\n=== Rekap_Nilai after forced submit ===")
try:
    rekap = call("getSheetDataAsObjects", "Rekap_Nilai")
    print(type(rekap).__name__, "rows:", len(rekap) if isinstance(rekap, list) else rekap)
    if isinstance(rekap, list) and rekap:
        print("sample:", S(rekap[:2]))
except Exception as e:
    print("ERROR", str(e)[:200])

print("\n=== gradeSingleQuestion signature attempts ===")
cands = [
    ({"ID_Soal": "MAT-TO2_1", "Jawaban_Siswa": "A", "Tipe": "PG"},),
    ("MAT-TO2_1", "A", "PG"),
    ({"idSoal": "MAT-TO2_1", "jawaban": "A", "tipe": "PG", "kodeMapel": "MAT-TO2"},),
]
for a in cands:
    try:
        print(a, "=>", S(call("gradeSingleQuestion", *a)))
    except Exception as e:
        print(a, "=> ERROR", str(e)[:200])

print("\n=== submitExam invalid student ===")
try:
    print(S(call("submitExam", {"nisn": "99999999", "kodeMapel": "MAT-TO2", "answers": {}, "autoSubmittedByViolation": False})))
except Exception as e:
    print("ERROR", str(e)[:300])

print("\n=== sheet enumeration ===")
for name in ("Soal", "Bank_Soal", "Mapel", "Sesi", "Kunci", "Users", "Log", "Rekap_Nilai", "Pengaturan", "Token"):
    try:
        r = call("getSheetDataAsObjects", name)
        n = len(r) if isinstance(r, list) else r
        print(f"{name}: {n}" + (f" first={S(r[0])}" if isinstance(r, list) and r else ""))
    except Exception as e:
        print(f"{name}: ERROR {str(e)[:120]}")
