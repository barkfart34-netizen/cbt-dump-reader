import json, urllib.request, urllib.parse

BASE = "https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc"

def call(fn, *args, nocache=1):
    body = urllib.parse.urlencode({
        "request": json.dumps([fn, json.dumps(list(args)), None, [0], None, None, None, 0])
    }).encode()
    req = urllib.request.Request(BASE + "/callback?nocache_id=" + str(nocache), data=body, method="POST", headers={
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        "x-same-domain": "1",
        "referer": BASE + "/exec",
        "user-agent": "Mozilla/5.0",
    })
    raw = urllib.request.urlopen(req, timeout=60).read().decode("utf-8")
    if raw.startswith(")]}'"):
        raw = raw.split("\n", 2)[2] if raw.count("\n") >= 2 else raw[4:]
    data = json.loads(raw)
    op = data[0][0] if data else None
    if op == "op.exec":
        args = data[0][1]
        if not isinstance(args, list):
            return {"__raw__": args}
        status = args[0]
        payload = args[1] if len(args) > 1 else None
        if status == 0:
            try:
                return json.loads(payload)
            except Exception:
                return payload
        return {"__error__": payload}
    return data

if __name__ == "__main__":
    print("getSettingsMap:", json.dumps(call("getSettingsMap"), ensure_ascii=False)[:300])
    rows = call("getSheetDataAsObjects", "Peserta")
    print("Peserta rows:", len(rows) if isinstance(rows, list) else rows)
    if isinstance(rows, list) and rows:
        print("first:", json.dumps(rows[0], ensure_ascii=False)[:300])
    jawab = call("getSheetDataAsObjects", "Jawaban_Siswa")
    print("Jawaban rows:", len(jawab) if isinstance(jawab, list) else str(jawab)[:200])
