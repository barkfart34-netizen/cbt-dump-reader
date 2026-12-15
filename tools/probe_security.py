import sys, json
sys.path.insert(0, r"E:\Experiment\cbt-dump-reader\tools")
from http_rpc import call

S = lambda x: json.dumps(x, ensure_ascii=False)[:600]

def roster():
    return {str(int(r["NISN"])) if isinstance(r.get("NISN"), float) else str(r.get("NISN")): r
            for r in call("getSheetDataAsObjects", "Peserta")}

def show(nisn, tag):
    r = roster().get(nisn)
    if not r:
        print(tag, nisn, "NOT FOUND"); return
    print(tag, {k: r.get(k) for k in ("Status_Ujian","Mapel_Aktif","Sisa_Detik","Jumlah_Pelanggaran","Waktu_Mulai","Waktu_Selesai")})

print("=== 1. loginAndStartExam token checks ===")
for label, payload in [
    ("wrong token", {"kodeMapel":"MAT-TO2","nisn":"91234503","namaSekolah":"SMP NEGERI 2 NUSANTARA","token":"SALAH123"}),
    ("missing token", {"kodeMapel":"MAT-TO2","nisn":"91234503","namaSekolah":"SMP NEGERI 2 NUSANTARA"}),
    ("global token", {"kodeMapel":"MAT-TO2","nisn":"91234503","namaSekolah":"SMP NEGERI 2 NUSANTARA","token":"TKASMP26"}),
]:
    try:
        res = call("loginAndStartExam", payload)
        if isinstance(res, dict) and res.get("success"):
            qs = res.get("questions") or []
            print(label, "=> SUCCESS, questions:", len(qs), "first:", S(qs[0]) if qs else None)
            print("   session:", S(res.get("session")))
        else:
            print(label, "=>", S(res))
    except Exception as e:
        print(label, "=> ERROR", str(e)[:300])

print("\n=== 2. recordViolation without auth ===")
show("91234501", "before")
try:
    v = call("recordViolation", {"nisn":"91234501","kodeMapel":"BIN-09","reason":"probe-test"})
    print("recordViolation =>", S(v))
except Exception as e:
    print("recordViolation => ERROR", str(e)[:300])
show("91234501", "after ")

print("\n=== 3. saveProgress overwrite ===")
show("91234502", "before")
try:
    v = call("saveProgress", {"nisn":"91234502","kodeMapel":"MAT-TO2","answers":{"MAT-TO2_Q01":"A"},"sisaDetik":42})
    print("saveProgress =>", S(v))
except Exception as e:
    print("saveProgress => ERROR", str(e)[:300])
show("91234502", "after ")

print("\n=== 4. submitExam force-finish ===")
show("91234502", "before")
try:
    v = call("submitExam", {"nisn":"91234502","kodeMapel":"MAT-TO2","answers":{},"autoSubmittedByViolation":False})
    print("submitExam =>", S(v))
except Exception as e:
    print("submitExam => ERROR", str(e)[:300])
show("91234502", "after ")

print("\n=== 5. upsertStudentAnswers signature probe ===")
for payload in [
    {"nisn":"91234501","kodeMapel":"BIN-09","answers":{"BIN-09_Q01":"A"},"skorOtomatis":None},
    {"NISN":"91234501","Kode_Mapel":"BIN-09","ID_Soal":"BIN-09_Q01","Jawaban_Siswa":"A","Skor_Otomatis":0},
]:
    try:
        v = call("upsertStudentAnswers", payload)
        print("upsert", S(payload), "=>", S(v))
    except Exception as e:
        print("upsert", S(payload), "=> ERROR", str(e)[:200])

print("\n=== 6. read-side enumeration ===")
try:
    print("checkPesertaByNisn(bad) =>", S(call("checkPesertaByNisn", "123")))
except Exception as e:
    print("checkPesertaByNisn => ERROR", str(e)[:200])
try:
    print("getSheetDataAsObjects(Admin/Users) =>", S(call("getSheetDataAsObjects", "Users")))
except Exception as e:
    print("sheet probe => ERROR", str(e)[:200])
