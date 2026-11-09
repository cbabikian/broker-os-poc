#!/usr/bin/env python3
"""Freeze raw model outputs into fixtures (lab/4c, brief rule 9 as revised by plan critic P3/P16).

  python3 scripts/freeze-ai-runs.py <raw-out-dir> [--model <id>] [--prompt v1] [--date YYYY-MM-DD]

For every <flow>-<package>[-<amendment>].json in the raw dir: parse, verify that every finding / term / source / check
quote occurs at its region's lines in the document text (region = {documentId, page, lineStart, lineEnd}; a +-2 line
slack is accepted and recorded), drop what fails (recorded in `dropped`), add the document content hashes, and write
src/fixtures/ai/runs/<name>.json. Never edits a model's text: a finding is kept whole or dropped whole.
"""
import json, glob, os, re, sys, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "src/fixtures/ai/documents")
OUT = os.path.join(ROOT, "src/fixtures/ai/runs")

def opt(flag, default):
    if flag in sys.argv:
        i = sys.argv.index(flag); v = sys.argv[i + 1]; del sys.argv[i:i + 2]; return v
    return default

MODEL = opt("--model", "claude-fable-5-1 (fresh subagent, no files; stand-in for form-recognition-service)")
PROMPT = opt("--prompt", "v1")
DATE = opt("--date", "2026-11-09")
RAW = sys.argv[1]

pk = {}
for f in glob.glob(os.path.join(DOCS, "*.json")):
    p = json.load(open(f, encoding="utf-8")); pk[p["id"]] = p

def doc(pid, did):
    return next((d for d in pk[pid]["documents"] if d["id"] == did), None)

def dochash(d):
    """JS-stable: sha256 over "n:line" per line, newline-joined (tests/domain4c.test.ts computes the same)."""
    return hashlib.sha256("\n".join(f"{p['n']}:{l}" for p in d["pages"] for l in p["lines"]).encode("utf-8")).hexdigest()[:16]

def norm(s):
    return re.sub(r"\s+", " ", s or "").strip().lower()

def snap(pid, reg, quote):
    """Move a region to the smallest line window (within +-2 of what the model said) that holds the quote.
    A mechanical correction of the model's line arithmetic, never of its words; counted in `snapped`."""
    d = doc(pid, reg.get("documentId"))
    pg = next((p for p in d["pages"] if p["n"] == reg.get("page")), None) if d else None
    if not pg:
        return False
    ls, le = reg.get("lineStart"), reg.get("lineEnd")
    if not isinstance(ls, int) or not isinstance(le, int):
        return False
    q = norm(quote)
    if q in norm(" ".join(pg["lines"][max(1, ls) - 1:le])):
        return False
    lo, hi = max(1, ls - 2), min(len(pg["lines"]), le + 2)
    best = None
    # Critic X5: among windows that hold the quote, take the one closest to what the model said, then the smallest, so a
    # short quote that occurs twice nearby lands on the occurrence the model pointed at.
    for a in range(lo, hi + 1):
        for b in range(a, hi + 1):
            if q in norm(" ".join(pg["lines"][a - 1:b])):
                key = (abs(a - ls) + abs(b - le), b - a)
                if best is None or key < best[0]:
                    best = (key, (a, b))
    best = best[1] if best else None
    if best:
        reg["lineStart"], reg["lineEnd"] = best
        return True
    return False


def quote_ok(pid, reg, quote):
    if not isinstance(reg, dict) or not quote:
        return False, "missing region/quote"
    d = doc(pid, reg.get("documentId"))
    if not d:
        return False, f"unknown document {reg.get('documentId')}"
    pg = next((p for p in d["pages"] if p["n"] == reg.get("page")), None)
    if not pg:
        return False, "unknown page"
    ls, le = reg.get("lineStart"), reg.get("lineEnd")
    if not isinstance(ls, int) or not isinstance(le, int) or ls < 1 or le > len(pg["lines"]) or le < ls:
        return False, "bad lines"
    q = norm(quote)
    if q in norm(" ".join(pg["lines"][ls - 1:le])):
        return True, ""
    lo, hi = max(1, ls - 2), min(len(pg["lines"]), le + 2)
    if q in norm(" ".join(pg["lines"][lo - 1:hi])):
        return True, "loose(+-2)"
    return False, "quote not at lines"

os.makedirs(OUT, exist_ok=True)
summary = []
for f in sorted(glob.glob(os.path.join(RAW, "*.json"))):
    name = os.path.basename(f)[:-5]; flow = name[0]
    raw = re.sub(r"^```json\s*|\s*```$", "", open(f, encoding="utf-8").read().strip())
    try:
        out = json.loads(raw)
    except Exception as e:
        print("PARSE FAIL", name, e); continue
    pid = re.match(r"[EFGH]-(pkg-[a-z0-9]+)", name).group(1)
    dropped = []; loose = 0; snapped = 0

    def check(items, regkey="region", label="items"):
        global loose, snapped
        keep = []
        for it in items:
            reg = it.get(regkey)
            quote = reg.get("quote") if (regkey == "source" and isinstance(reg, dict)) else it.get("quote")
            if isinstance(reg, dict) and snap(pid, reg, quote):
                snapped += 1
            ok, why = quote_ok(pid, reg, quote)
            if ok:
                if why: loose += 1
                keep.append(it)
            else:
                dropped.append({"where": label, "id": it.get("id") or it.get("term") or it.get("fact") or it.get("key"), "why": why})
        return keep

    if flow == "E":
        out["findings"] = check(out.get("findings", []), label="findings")
        for it in out["findings"]:
            cw = it.get("comparedWith")
            if cw and snap(pid, cw, cw.get("quote")):
                snapped += 1
            if cw and not quote_ok(pid, cw, cw.get("quote"))[0]:
                it["comparedWith"] = None; dropped.append({"where": "comparedWith", "id": it["id"], "why": "quote not at lines"})
    elif flow == "F":
        out["terms"] = check(out.get("terms", []), label="terms")
        for t in out["terms"]:
            fs = t.get("fromSource")
            if isinstance(fs, dict) and "documentId" in fs and snap(pid, fs, fs.get("quote")):
                snapped += 1
            if isinstance(fs, dict) and "documentId" in fs and not quote_ok(pid, fs, fs.get("quote"))[0]:
                t["fromSource"] = {"unverified": True}; dropped.append({"where": "fromSource", "id": t.get("term"), "why": "quote not at lines"})
        out["execution"] = check(out.get("execution", []), label="execution")
        out["chain"] = check(out.get("chain", []), label="chain")
        for c in out["chain"]:
            cw = c.get("comparedWith")
            if isinstance(cw, dict) and snap(pid, cw, cw.get("quote")):
                snapped += 1
            # Critic X4: a chain's comparedWith is verified like E's; one that fails is removed, not shown.
            if isinstance(cw, dict) and not quote_ok(pid, cw, cw.get("quote"))[0]:
                c.pop("comparedWith", None); dropped.append({"where": "chain.comparedWith", "id": c.get("kind"), "why": "quote not at lines"})
        for u in out.get("unchanged", []):
            if isinstance(u.get("region"), dict) and snap(pid, u["region"], u.get("quote")):
                snapped += 1
        out["unchanged"] = [u for u in out.get("unchanged", []) if not u.get("region") or quote_ok(pid, u["region"], u.get("quote"))[0]]
    elif flow == "G":
        for a in out.get("answers", []):
            for src in a.get("sources", []):
                if snap(pid, src, src.get("quote")):
                    snapped += 1
            good = [s for s in a.get("sources", []) if quote_ok(pid, s, s.get("quote"))[0]]
            if len(good) < len(a.get("sources", [])):
                dropped.append({"where": "sources", "id": a["key"], "why": f"{len(a['sources']) - len(good)} source(s) quote not at lines"})
            a["sources"] = good
            if a.get("state") != "noEvidence" and not good:
                a["state"] = "noEvidence"; a["value"] = None
                dropped.append({"where": "answer->noEvidence", "id": a["key"], "why": "no verifiable source"})
    elif flow == "H":
        out["checks"] = check(out.get("checks", []), regkey="source", label="checks")

    fx = {"flow": flow, "package": pid, "run": name, "model": MODEL, "promptVersion": PROMPT, "runAt": DATE,
          "docHash": {d["id"]: dochash(d) for d in pk[pid]["documents"]}, "snapped": snapped, "dropped": dropped, "output": out}
    json.dump(fx, open(os.path.join(OUT, name + ".json"), "w", encoding="utf-8"), indent=1)
    cnt = (len(out.get("findings", [])) if flow == "E" else len(out.get("terms", [])) if flow == "F"
           else sum(1 for a in out["answers"] if a["state"] != "noEvidence") if flow == "G" else len(out.get("checks", [])))
    summary.append((name, cnt, len(dropped), loose))
    print(f"{name:40} kept {cnt:3}  dropped {len(dropped)}  snapped {snapped}", [f"{d['where']}:{d['id']}:{d['why']}" for d in dropped][:3])
