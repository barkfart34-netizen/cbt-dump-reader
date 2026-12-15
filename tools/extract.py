import json, os, urllib.request

TARGET = os.environ.get("TARGET_URL",
    "https://script.google.com/macros/s/AKfycbxx52BRtTt65OcCmX7af08mp7BLYeR9loCm-C6Yw0aQwMWQtwBcwGEpyHzpG1Cscafc/exec")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "out")
os.makedirs(OUT, exist_ok=True)

req = urllib.request.Request(TARGET, headers={"User-Agent": "Mozilla/5.0"})
raw = urllib.request.urlopen(req, timeout=60).read().decode("utf-8")

needle = 'goog.script.init("'
i = raw.find(needle)
if i < 0:
    raise SystemExit("goog.script.init not found")
j = i + len(needle)
buf = []
while j < len(raw):
    c = raw[j]
    if c == '\\':
        buf.append(raw[j:j + 2]); j += 2; continue
    if c == '"':
        break
    buf.append(c); j += 1

def dec(x):
    out, k, n = [], 0, len(x)
    simple = {'n': '\n', 'r': '\r', 't': '\t', '"': '"', "'": "'", '\\': '\\', '/': '/'}
    while k < n:
        c = x[k]
        if c == '\\' and k + 1 < n:
            d = x[k + 1]
            if d == 'x' and k + 3 < n:
                out.append(chr(int(x[k + 2:k + 4], 16))); k += 4; continue
            if d == 'u' and k + 5 < n:
                out.append(chr(int(x[k + 2:k + 6], 16))); k += 6; continue
            out.append(simple.get(d, d)); k += 2; continue
        out.append(c); k += 1
    return ''.join(out)

payload = json.loads(dec(''.join(buf)))
json.dump(payload, open(os.path.join(OUT, "init.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
open(os.path.join(OUT, "userHtml.html"), "w", encoding="utf-8").write(payload.get("userHtml", ""))
print("functions:", payload.get("functionNames"))
print("sandboxHost:", payload.get("sandboxHost"))
print("userHtml chars:", len(payload.get("userHtml", "")))
