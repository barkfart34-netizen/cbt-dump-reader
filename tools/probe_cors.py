import json, urllib.request, urllib.parse

BASE = "https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc"

body = urllib.parse.urlencode({
    "request": json.dumps(["getSettingsMap", "[]", None, [0], None, None, None, 0])
}).encode()

req = urllib.request.Request(BASE + "/callback?nocache_id=9", data=body, method="POST", headers={
    "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
    "x-same-domain": "1",
    "referer": BASE + "/exec",
    "origin": "https://evil.example",
    "user-agent": "Mozilla/5.0",
})

with urllib.request.urlopen(req, timeout=60) as r:
    print("status:", r.status)
    for k in ("access-control-allow-origin", "access-control-allow-credentials", "access-control-allow-headers", "access-control-allow-methods", "content-type"):
        print(k + ":", r.headers.get(k))
    print("len:", len(r.read()))

# preflight
req2 = urllib.request.Request(BASE + "/callback?nocache_id=10", method="OPTIONS", headers={
    "origin": "https://evil.example",
    "access-control-request-method": "POST",
    "access-control-request-headers": "content-type,x-same-domain",
})
try:
    with urllib.request.urlopen(req2, timeout=30) as r:
        print("OPTIONS:", r.status)
        for k in ("access-control-allow-origin", "access-control-allow-headers", "access-control-allow-methods"):
            print(k + ":", r.headers.get(k))
except Exception as e:
    print("OPTIONS error:", e)
