import sys, json
sys.path.insert(0, r"E:\Experiment\cbt-dump-reader\tools")
from http_rpc import call

print("=== gradeSingleQuestion oracle — MAT-01 (PG) options A-D ===")
for opt in "ABCD":
    r = call("gradeSingleQuestion", {"ID_Soal": "MAT-01", "Jawaban_Siswa": opt, "Tipe": "PG"})
    print(opt, "=>", json.dumps(r, ensure_ascii=False))

print("\n=== oracle — MAT-02 (PGK), combo A,B ===")
for opt in ("A", "B", "A,B", "C,D", "A,C"):
    r = call("gradeSingleQuestion", {"ID_Soal": "MAT-02", "Jawaban_Siswa": opt, "Tipe": "PG_KOMPLEKS"})
    print(opt, "=>", json.dumps(r, ensure_ascii=False))

print("\n=== oracle — MAT-04 (B/S) pairs ===")
for opt in ("1:BENAR|2:SALAH", "1:SALAH|2:SALAH", "1:BENAR|2:BENAR"):
    r = call("gradeSingleQuestion", {"ID_Soal": "MAT-04", "Jawaban_Siswa": opt, "Tipe": "SOAL_BENAR_ATAU_SALAH"})
    print(opt, "=>", json.dumps(r, ensure_ascii=False))
