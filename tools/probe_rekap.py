import sys
sys.path.insert(0, r"E:\Experiment\cbt-dump-reader\tools")
from http_rpc import call
import json

print("calculateRekapForStudent probes:")
for args in [
    ({"nisn": "91234503", "kodeMapel": "MAT-09"},),
    ("91234503", "MAT-09"),
]:
    try:
        print(args, "=>", json.dumps(call("calculateRekapForStudent", *args), ensure_ascii=False)[:400])
    except Exception as e:
        print(args, "=> ERROR", str(e)[:200])
