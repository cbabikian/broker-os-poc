#!/usr/bin/env python3
"""Score the frozen model fixtures against the planted-issue answer key (lab/4c).

  python3 scripts/score-ai-runs.py [--json <out.json>]

Counts, not percentages (plan critic P5): per flow, planted issues found / planted, findings that match no plant
(listed, so a person can judge whether they are real), and false findings on clean files. Matching rules:
  E  same package + document, lines overlap the key's lines +-3, and category in {key.category} U acceptAlso
     (a 'consistency' plant also matches when the finding's comparedWith points at the key's document/lines).
  F  same amendment + term, and the normalised `to` value equals the key's (prices as integers, dates as YYYY-MM-DD);
     chain items match on kind; execution items match on the amendment + lines +-3.
  G  per package and key: state/value equal to the expected, or any entry in `accept`.
  H  same package + fact with agrees == key.agrees; expectedAgree facts must appear with agrees true (or be absent
     when the key allows notFound); expectedNotFound facts must be in notFound (or agree, where the key notes allow).
Also enforces rule 9 for every kept item: quote occurs at its region's lines, and the fixture's docHash matches.
Exit code 1 if rule 9 fails anywhere; the counts themselves never fail the run (they are reported).
"""
import json, glob, os, re, sys, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "src/fixtures/ai/documents")
RUNS = os.path.join(ROOT, "src/fixtures/ai/runs")
KEY = os.path.join(ROOT, "tests/ai-answer-key")

pk = {json.load(open(f))["id"]: json.load(open(f)) for f in glob.glob(os.path.join(DOCS, "*.json"))}
runs = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(RUNS, "*.json")))]

def doc(pid, did):
    return next((d for d in pk[pid]["documents"] if d["id"] == did), None)

def dochash(d):
    return hashlib.sha256("\n".join(f"{p['n']}:{l}" for p in d["pages"] for l in p["lines"]).encode("utf-8")).hexdigest()[:16]

def norm(s):
    return re.sub(r"\s+", " ", s or "").strip().lower()

def quote_at(pid, reg, quote):
    d = doc(pid, reg.get("documentId")) if isinstance(reg, dict) else None
    if not d or not quote:
        return False
    pg = next((p for p in d["pages"] if p["n"] == reg.get("page")), None)
    if not pg:
        return False
    ls, le = reg.get("lineStart"), reg.get("lineEnd")
    if not isinstance(ls, int) or not isinstance(le, int):
        return False
    lo, hi = max(1, ls - 2), min(len(pg["lines"]), le + 2)
    return norm(quote) in norm(" ".join(pg["lines"][lo - 1:hi]))

def overlap(reg, item, slack=3):
    return (reg.get("documentId") == item["documentId"] and reg.get("page") == item["page"]
            and reg.get("lineStart", 0) <= item["lineEnd"] + slack and reg.get("lineEnd", 0) >= item["lineStart"] - slack)

def norm_val(term, v):
    s = str(v or "").strip()
    if term == "price":
        m = re.search(r"\$?\s*([\d,]{4,})", s)
        return str(int(m.group(1).replace(",", ""))) if m else norm(s)
    if term in ("closingDate", "optionPeriodEnd", "inspectionDeadline", "financingDeadline"):
        m = re.search(r"(\d{4})-(\d{2})-(\d{2})", s)
        if m: return m.group(0)
        months = {m: i for i, m in enumerate(["january","february","march","april","may","june","july","august","september","october","november","december"], 1)}
        m = re.search(r"([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})", s)
        if m and m.group(1).lower() in months:
            return f"{m.group(3)}-{months[m.group(1).lower()]:02d}-{int(m.group(2)):02d}"
        m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", s)
        if m: return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
    return norm(s)

rule9_fail = []
report = {}

# ---- rule 9 + hash
for r in runs:
    pid = r["package"]
    for d in pk[pid]["documents"]:
        if r["docHash"].get(d["id"]) != dochash(d):
            rule9_fail.append(f"{r['run']}: document {d['id']} changed since the run")
    o = r["output"]
    items = []
    if r["flow"] == "E": items = [(x["region"], x["quote"]) for x in o.get("findings", [])]
    if r["flow"] == "F": items = [(x["region"], x["quote"]) for x in o.get("terms", []) + o.get("execution", []) + o.get("chain", [])]
    if r["flow"] == "G": items = [(s, s.get("quote")) for a in o.get("answers", []) for s in a.get("sources", [])]
    if r["flow"] == "H": items = [(x["source"], x["source"].get("quote")) for x in o.get("checks", [])]
    for reg, q in items:
        if not quote_at(pid, reg, q):
            rule9_fail.append(f"{r['run']}: quote not at lines ({reg})")

# ---- E
E = json.load(open(os.path.join(KEY, "E.json")))
found, missed, unexpected, clean_false = [], [], [], []
efix = {r["package"]: r for r in runs if r["flow"] == "E"}
matched_ids = set()
for it in E["items"]:
    r = efix.get(it["package"]); hits = []
    for f in (r["output"]["findings"] if r else []):
        cats = {it["category"], *it.get("acceptAlso", [])}
        reg_ok = overlap(f["region"], it) or (f.get("comparedWith") and overlap(f["comparedWith"], it))
        if reg_ok and (f.get("category") in cats or it["level"] == f.get("level") == "consistency"):
            hits.append(f["id"])
    (found if hits else missed).append({"id": it["id"], "package": it["package"], "what": it["what"], "by": hits, "optional": it.get("optional", False)})
    matched_ids.update((it["package"], h) for h in hits)
for pid, r in efix.items():
    for f in r["output"]["findings"]:
        if (pid, f["id"]) not in matched_ids:
            (clean_false if pid in E.get("clean", []) else unexpected).append({"package": pid, "id": f["id"], "level": f.get("level"), "category": f.get("category"), "title": f.get("title")})
report["E"] = {"planted": len([i for i in E["items"] if not i.get("optional")]), "found": len([f for f in found if not f["optional"]]),
               "optionalFound": len([f for f in found if f["optional"]]), "missed": missed, "unexpected": unexpected, "falseOnClean": clean_false}

# ---- F
F = json.load(open(os.path.join(KEY, "F.json")))
ffix = {}
for r in runs:
    if r["flow"] == "F":
        ffix[r["output"].get("amendmentId") or r["run"].split("-", 2)[-1]] = r
found, missed, unexpected = [], [], []
matched = set()
for it in F["items"]:
    r = ffix.get(it["amendmentId"]); hit = None
    if r:
        o = r["output"]
        if it.get("kind") == "execution":
            hit = next((x["id"] for x in o.get("execution", []) if overlap(x["region"], {**it, "documentId": it["amendmentId"]})), None)
        elif it.get("kind") == "chain":
            hit = next((x.get("kind") for x in o.get("chain", []) if x.get("kind") == it.get("chain")), None)
        else:
            for t in o.get("terms", []):
                if t.get("term") == it["term"] and norm_val(it["term"], t.get("to")) == norm_val(it["term"], it["to"]):
                    hit = t["term"]; matched.add((it["amendmentId"], t["term"])); break
                if t.get("term") == it["term"] and it["term"] in ("possession", "financingType") and norm_val(it["term"], it["to"])[:12] in norm_val(it["term"], t.get("to")):
                    hit = t["term"]; matched.add((it["amendmentId"], t["term"])); break
    (found if hit else missed).append({"id": it["id"], "amendment": it["amendmentId"], "term": it.get("term") or it.get("kind"), "by": hit})
for am, r in ffix.items():
    for t in r["output"].get("terms", []):
        if (am, t.get("term")) not in matched:
            unexpected.append({"amendment": am, "term": t.get("term"), "to": t.get("to")})
    if am in F.get("clean", []):
        for x in r["output"].get("execution", []):
            unexpected.append({"amendment": am, "term": "execution (clean amendment)", "to": x.get("title")})
report["F"] = {"planted": len(F["items"]), "found": len(found), "missed": missed, "unexpected": unexpected}

# ---- G
G = json.load(open(os.path.join(KEY, "G.json")))
gfix = {r["package"]: r for r in runs if r["flow"] == "G"}
total = right = 0; wrong = []
for pid, keys in G["expected"].items():
    r = gfix.get(pid)
    ans = {a["key"]: a for a in (r["output"]["answers"] if r else [])}
    for k, exp in keys.items():
        total += 1
        a = ans.get(k)
        accept = [{"state": exp["state"], **({"value": exp["value"]} if "value" in exp else {})}] + exp.get("accept", [])
        ok = a is not None and any(a.get("state") == ac["state"] and ("value" not in ac or a.get("value") == ac["value"]) for ac in accept)
        if ok: right += 1
        else: wrong.append({"package": pid, "key": k, "expected": accept, "got": {"state": a.get("state"), "value": a.get("value")} if a else None})
report["G"] = {"questions": total, "right": right, "wrong": wrong}

# ---- H
H = json.load(open(os.path.join(KEY, "H.json")))
hfix = {r["package"]: r for r in runs if r["flow"] == "H"}
found, missed, unexpected, agree_wrong = [], [], [], []
for it in H["items"]:
    r = hfix.get(it["package"])
    hit = next((c for c in (r["output"]["checks"] if r else []) if c.get("fact") == it["fact"] and c.get("agrees") is False), None)
    (found if hit else missed).append({"id": it["id"], "package": it["package"], "fact": it["fact"], "severity": hit.get("severity") if hit else None})
planted = {(i["package"], i["fact"]) for i in H["items"]}
for pid, r in hfix.items():
    checks = r["output"].get("checks", []); nf = [norm(x) for x in r["output"].get("notFound", [])]
    for c in checks:
        if c.get("agrees") is False and (pid, c.get("fact")) not in planted:
            unexpected.append({"package": pid, "fact": c.get("fact"), "detail": c.get("detail")})
    for fact in H.get("expectedAgree", {}).get(pid, []):
        c = next((x for x in checks if x.get("fact") == fact), None)
        if c is None or c.get("agrees") is not True:
            agree_wrong.append({"package": pid, "fact": fact, "got": (c or {}).get("agrees", "absent")})
    for fact in H.get("expectedNotFound", {}).get(pid, []):
        c = next((x for x in checks if x.get("fact") == fact), None)
        if c is not None and c.get("agrees") is False:
            agree_wrong.append({"package": pid, "fact": fact, "got": "disagree, expected notFound"})
report["H"] = {"planted": len(H["items"]), "found": len(found), "missed": missed, "unexpected": unexpected, "agreeOrNotFoundWrong": agree_wrong}

report["rule9Failures"] = rule9_fail
print(json.dumps(report, indent=1))
if "--json" in sys.argv:
    json.dump(report, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
sys.exit(1 if rule9_fail else 0)
