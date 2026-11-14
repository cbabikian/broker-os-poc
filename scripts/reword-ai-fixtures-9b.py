#!/usr/bin/env python3
"""Run 9 (B): hand edit of the recorded AI fixtures, kept as a script so the edit can be read and repeated.

  python3 scripts/reword-ai-fixtures-9b.py            # rewrite documents and runs in place (idempotent)
  python3 scripts/reword-ai-fixtures-9b.py --leftovers  # also print run strings that still say request / funding / Gold

WHY. The 4c packages were written when the payout request carried its own price, split, closing date and title
company, and when the fixture deal record named a "Gold" plan with a cap. In run 9 the payout request reads its
figures from the file, and the agents on these deals are on the "70/30 split" plan with no cap. So:

  documents  the agent-prepared "Commission Funding Request Summary" becomes a "Commission Summary Sheet" (an uploaded
             sheet, kind `commission_sheet`), its plan line names the plan on the agent record, the deal block loses the
             request's own price and split, and pkg-h1's file price is the pre-amendment price (the file was not updated).
  runs       the model's words are re-pointed: what it called "the request" is the file (price, closing date, rate,
             title company) or the payout request (referral only); "Gold" becomes the plan on record; cap figures the
             record does not hold are removed. Regions, verdicts, severities and confidences are untouched. Quotes change
             only where the quoted document line changed, and every quote is re-verified against its lines below.

This breaks the 4c rule "never edit a model's text". Each edited run says so in `editedAfterRun`; `docHash` is
recomputed for the edited documents. These runs are no longer verbatim model output.
"""
import json, glob, os, re, sys, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, "src/fixtures/ai/documents")
RUNS = os.path.join(ROOT, "src/fixtures/ai/runs")
PLAN = "70/30 split"
NOTE = ("lab-9b hand edit (scripts/reword-ai-fixtures-9b.py): wording re-pointed from a payout request that carried "
        "its own figures to the file, the documents and the plan on record; plan name and cap text made to match the "
        "agent record; regions, verdicts and confidences unchanged; docHash recomputed for the edited documents.")

# ---- document line edits (applied to document lines and, identically, to quotes of those lines)
LINE_SUBS = [
    ("COMMISSION FUNDING REQUEST SUMMARY", "COMMISSION SUMMARY SHEET"),
    ("(agent-prepared; reviewed by transaction coordinator before funding)", "(prepared by the agent; reviewed by the transaction coordinator before the payout)"),
    ("A. TRANSACTION FACTS (as entered by the agent)", "A. TRANSACTION FACTS (as written on this sheet by the agent)"),
    ("Agent plan on file: Gold ", f"Agent plan on file: {PLAN} "),
    ("Not attached to this request", "Not attached to this sheet"),
    ("Approved to fund:", "Approved to pay:"),
]

def line_sub(s):
    for a, b in LINE_SUBS:
        s = s.replace(a, b)
    return s

def dochash(d):
    return hashlib.sha256("\n".join(f"{p['n']}:{l}" for p in d["pages"] for l in p["lines"]).encode("utf-8")).hexdigest()[:16]

# ---- run wording: ordered, generic. (pattern, replacement, flows or None)
GENERIC = [
    (r"Commission Funding Request Summary", "Commission Summary Sheet", None),
    (r"Commission Funding Request", "Commission Summary Sheet", None),
    (r"commission funding request", "commission summary sheet", None),
    (r"\bFunding [Rr]equest:", "Commission summary sheet:", None),
    (r"agent-prepared funding request summary", "agent-prepared commission summary sheet", None),
    (r"funding request summary", "commission summary sheet", None),
    (r"agent-prepared funding summary", "agent-prepared commission summary sheet", None),
    (r"The funding summary's", "The commission summary sheet's", None),
    (r"the agent-prepared request\b", "the agent-prepared commission summary sheet", None),
    (r"the request's own summary", "the commission summary sheet", None),
    (r"the package's own summary", "the commission summary sheet", None),
    (r"\bthe agent summary\b", "the commission summary sheet", None),
    (r"block closing or funding", "block closing or the payout", None),
    (r"block review or funding", "block review or the payout", None),
    (r"block funding review", "block the payout review", None),
    (r"before funding\b", "before the payout", None),
    (r"file review and funding target dates", "file review and payout target dates", None),
    (r"commission disbursement / funding request closing date", "commission disbursement closing date", None),
    (r"deal record and funding request already show", "deal record already shows", None),
    (r"deal record and funding request", "deal record", None),
    (r"amendment and funding request\b", "amendment and commission summary sheet", ["E", "G"]),
    (r"both amendments, funding request and deal record", "both amendments, commission summary sheet and deal record", None),
    (r"matches funding request Section D", "matches commission summary sheet Section D", None),
    (r"matches funding request commission rate 0\.03", "matches the file's 3% commission rate", None),
    (r"matches funding request title company", "matches the title company on the file", None),
    (r"escrow/title company matches funding request", "escrow/title company matches the file", None),
    (r"matches funding request rate", "matches the file's commission rate", None),
    (r"matches funding request(?! Section)", "matches the file", None),
    (r"and funding request 3% rate", "and the file's 3% rate", None),
    (r"\b[Ff]unding request\b", "commission summary sheet", ["E", "F", "G"]),
    (r"deal record fundingRequest\.titleCompany", "the title company on the file", None),
    (r"matches fundingRequest\.referral null", "matches the payout request (no referral)", None),
    (r"deal record agentPlan and fundingRequest", "the plan on record", None),
    (r"deal record agentPlan", "the plan on record", None),
    (r"deal record fundingRequest", "file", None),
    (r"plan Gold and split match deal record", f"split matches the plan on record ({PLAN})", None),
    (r"split 70/30 and plan Gold match", "split 70/30 matches", None),
    (r"Gold plan and 70/30 split match", "70/30 split matches", None),
    (r"\(Gold, 70/30\)", f"({PLAN})", None),
    (r"the Gold plan and 70/30 split", f"the {PLAN} plan", None),
    (r"the Gold plan 70/30 split", f"the {PLAN} plan", None),
    (r"the Gold plan split, cap or post-cap terms", f"the {PLAN} plan", None),
    (r"not on request \(deal record ", "not a payout figure (file: ", ["H"]),
    (r"not on request \(agentPlan\.capRemaining:? \d+\)", "not on the file", ["H"]),
    (r"^not on request$", "not on the file", ["H"]),
    (r"not a funding request field", "not a payout figure", None),
    (r"\bmatching the request's 3% rate", "matching the file's 3% rate", ["H"]),
    (r"\bmatching the request's rate", "matching the file's rate", ["H"]),
    (r"Both match the request's 3%", "Both match the file's 3%", ["H"]),
    (r"the 3% on the request", "the 3% on the file", ["H"]),
    (r"which matches the request\b", "which matches the file", ["H"]),
    (r"matching the request\b", "matching the file", ["H"]),
    (r"The request matches\.", "The file matches.", ["H"]),
    (r"The request asks for", "The file says", ["H"]),
    (r"the request asks for", "the file says", ["H"]),
    (r"The request names Mission Trail Title", "The file names Mission Trail Title", ["H"]),
    (r"request carries no referral", "the payout request carries no referral", ["H"]),
    (r"The request carries no referral \(null\)", "The payout request carries no referral", ["H"]),
    (r"The request carries no referral", "The payout request carries no referral", ["H"]),
    (r"request states 3 percent", "the file states 3 percent", ["H"]),
    (r"request and agent plan state 70/30", "the plan on record is 70/30", ["H"]),
]

# ---- run wording: whole-string replacements, keyed by "<run>:<path>". Written by hand, one by one.
EXACT = {
  # E (first look)
  "E-pkg-clean:output.checkedClean.31": "Amendment No. 1: only item 2 (closing date) is checked [x], changing closing from December 15, 2026 to December 22, 2026, initialed MD / TO; new date matches the closing date on the file; items 1 and 3-6 unchecked with 'no change' text (lines 7-13)",
  "E-pkg-clean:output.checkedClean.33": "Commission Summary Sheet: address, side, office, agent, price $612,000, closing December 22, 2026, title company Bluebonnet Title Co., parties, cooperating broker and financing all match the contract, amendment and file (lines 3-5, 8-13)",
  "E-pkg-clean:output.checkedClean.34": "Commission Summary Sheet: arithmetic verified: 3% of $612,000 = $18,360; 70% = $12,852; 30% = $5,508; split 70/30 matches the plan on record; referral none matches the payout request (lines 16-18, 21-22, 25-27)",
  "E-pkg-f1:output.findings.1.detail": "The contract header states a sales price of $455,000. Amendment No. 1, item 1 (checked and initialed LF / RV), changes the sales price to $448,000, and the Commission Summary Sheet computes commission on $448,000. The file's price (455000) still shows the original figure, so the price the payout will be based on is undetermined until the file is updated.",
  "E-pkg-f1:output.findings.1.suggestedFix": "Update the file's price to $448,000 per Amendment No. 1.",
  "E-pkg-f1:output.findings.2.detail": "Amendment No. 1 moved closing from January 9, 2027 to January 16, 2027. Amendment No. 2, item 2 (checked and initialed LF / RV), replaces that with January 12, 2027, and the Commission Summary Sheet uses January 12, 2027. The file's closing date is 2027-01-16, so the file does not reflect the latest executed amendment.",
  "E-pkg-f1:output.checkedClean.12": "Listing Agreement: signed by seller and broker 10/01/2026 with initials; listing term October 1, 2026 through March 31, 2027 covers effective date and closing; 6% total fee with 3% to cooperating broker matches the file's 3% commission",
  "E-pkg-f1:output.checkedClean.13": "Commission summary sheet: sales price $448,000 and closing January 12, 2027 match the amendments; 3% of $448,000 = $13,440; 70/30 split $9,408 / $4,032 correct; split matches the plan on record (70/30 split); no referral matches the payout request",
  "E-pkg-f2:output.summary": "0 items block review; all four documents are fully executed and internally consistent.\n3 items to check: deal record still marks the deal as financed after Amendment No. 1 made it all cash, proof of funds referenced but not in package, and no broker compensation agreement supporting the file's 3% commission.",
  "E-pkg-f2:output.findings.2.detail": "Paragraph 8.3 states broker fees are paid under separate written agreements and are not part of the contract. The file shows a 3% commission rate with a cooperating broker, but no buyer representation agreement, compensation agreement or commission disbursement authorization is in the package. The commission source and rate cannot be verified from the documents provided.",
  "E-pkg-g1:output.summary": "2 items block review or the payout: the Buyer Representation Agreement is unsigned by the broker, and the MUD statutory notice the disclosure says was delivered is not in the package. 5 items to check: flood-zone (Zone AE) handling, missing referral agreement, referral/split arithmetic on the commission summary sheet, and deal-record flags (financed, land, floodZone, waterDistrict) that disagree with the documents.",
  "E-pkg-g1:output.findings.0.detail": "The client signed and dated the agreement on 10/30/2026 (page 2 line 23) and initialed both pages, and the broker initials 'EM' appear in the page footers, but the broker signature line and its date on page 2 line 24 are blank. The agreement that establishes Summit Realty Group's 3% fee on this deal is therefore not fully executed by the broker.",
  "E-pkg-g1:output.findings.3.title": "Referral: agreement with Gulf Coast Referral Network not attached",
  "E-pkg-g1:output.findings.3.detail": "Section D of the Commission Summary Sheet lists a $2,100 flat referral fee payable to Gulf Coast Referral Network and states the referral agreement is not attached. The Buyer Representation Agreement Paragraph 10 confirms the client was referred by a referral network, but no referral agreement is in the package, so the payee, amount and basis of the referral cannot be verified.",
  "E-pkg-g1:output.findings.3.suggestedFix": "Attach the executed referral agreement with Gulf Coast Referral Network before the payout.",
  "E-pkg-g1:output.findings.4.title": "Commission summary sheet: agent split computed on gross $9,300 while Section D says referral is deducted before the split",
  "E-pkg-g1:output.findings.4.detail": "Section C shows the 70/30 split applied to the full $9,300 gross ($6,510 / $2,790) 'before referral deduction below'. Section D states the $2,100 referral is deducted from the gross side commission before the split. If Section D controls, the split base is $7,200 (agent $5,040 / brokerage $2,160); the sheet does not show a net figure, so the agent's and brokerage's actual shares are undetermined.",
  "E-pkg-g1:output.checkedClean.14": "Commission Summary Sheet: address, parties, price, closing date, title company and side match the contract and deal record; gross $9,300 = 3% of $310,000 correct; 70/30 split matches the plan on record; referral payee and $2,100 match the payout request",
  "E-pkg-h1:output.summary": "2 findings block the payout review (the file and the commission summary sheet use the pre-amendment price and the wrong commission base); 3 more to check (title company mismatch, the sheet's agent split vs the plan on record, cosmetic duplication in legal description).",
  "E-pkg-h1:output.findings.1.title": "Sales price $680,000 on the file and the commission summary sheet disagrees with Amendment No. 1 ($672,500)",
  "E-pkg-h1:output.findings.1.detail": "The Commission Summary Sheet (prepared 12/09/2026) states the sales price as $680,000, and the file's price is 680000. Amendment No. 1, fully executed 11/30/2026, changed the sales price from $680,000 to $672,500. The agent certification in Section F states the facts match the executed documents, which they do not on price. The correct commission base is undetermined until the file is updated.",
  "E-pkg-h1:output.findings.3.title": "Title company 'Capitol Title & Escrow' disagrees with contract escrow agent Bluebonnet Title Co.",
  "E-pkg-h1:output.findings.3.detail": "Section A of the Commission Summary Sheet names the title company as Capitol Title & Escrow. The contract names Bluebonnet Title Co. as escrow agent and title policy issuer (Paragraphs 5, 6.1, 9.2, 18 and the broker information block), and Amendment No. 1 records delivery to Bluebonnet Title Co. The file also lists Capitol Title & Escrow. Which company will close and disburse commission is undetermined.",
  "E-pkg-h1:output.findings.4.title": "Commission summary sheet: agent split 80/20 disagrees with the plan on record (70/30)",
  # F (amendment readings)
  "F-pkg-f1-pkg-f1-amend-1:output.downstream.0.detail": "If confirmed, the file's price (455000) would be expected to update to $448,000, and the 3% side commission would recompute from $448,000 ($13,440 gross; 70/30 split $9,408 / $4,032) instead of from $455,000.",
  "F-pkg-h1-pkg-h1-amend-1:output.downstream.0.detail": "If the $672,500 price is confirmed, the 3% side commission would be recomputed to $20,175 (from $20,400 on $680,000) and the 25% referral to Lone Star Relocation to $5,043.75, which matches the referral amount on the payout request. The Commission Summary Sheet (page 1, lines 8 and 17) still shows $680,000 and $20,400 and would be expected to need correction.",
  # H (reconciliation)
  "H-pkg-clean:output.checks.4.detail": "The Buyer Representation Agreement promises the buyer side a fee of 3% of the sales price, matching the file's 3% rate. Paragraph 8.1 says the fee is first sought from the seller or listing broker; the commission summary sheet names Riverbend Realty's cooperative compensation as the source.",
  "H-pkg-clean:output.checks.3.detail": "The contract's original closing date differs from the file only because Amendment No. 1 moved it to December 22, 2026; the difference is immaterial once the amendment is applied.",
  "H-pkg-clean:output.checks.5.detail": "The only document stating a split is the agent-prepared commission summary sheet, which matches the plan on record (70/30 split). No independent agent plan or compensation agreement is in the package.",
  "H-pkg-clean:output.checks.6.requestValue": "none on the payout request",
  "H-pkg-clean:output.checks.6.detail": "The payout request carries no referral and the Buyer Representation Agreement states no referral fee is payable; the commission summary sheet also lists referral payee and amount as None.",
  "H-pkg-clean:output.checks.8.detail": "The Buyer Representation Agreement promises 3 percent of the sales price, which the commission summary sheet states as $18,360.",
  "H-pkg-clean:output.notFound.0": "cooperative compensation offer or listing agreement from Riverbend Realty confirming the 3 percent paid to the selling broker (the commission summary sheet cites it as the commission source, but no such document is in the package)",
  "H-pkg-clean:output.notFound.1": "agent plan or independent contractor agreement stating the 70/30 split plan (only the agent-prepared commission summary sheet states it)",
  "H-pkg-e1:output.checks.3.requestValue": "none on the payout request",
  "H-pkg-f1:output.checks.0.detail": "The file carries the original contract price of $455,000, but Amendment No. 1 (executed 11/24/2026) reduced the price to $448,000 and Amendment No. 2 states it remains $448,000. The agent-prepared Commission Summary Sheet in the package also shows $448,000.",
  "H-pkg-f1:output.checks.0.suggestedFix": "Update the file's price to $448,000 per Amendment No. 1 before the commission is calculated.",
  "H-pkg-f1:output.checks.1.detail": "The file uses the Amendment No. 1 closing date of January 16, 2027, but Amendment No. 2 (executed 12/05/2026) moved closing to January 12, 2027. The Commission Summary Sheet in the package also shows January 12, 2027.",
  "H-pkg-f1:output.checks.1.suggestedFix": "Update the file's closing date to January 12, 2027 per Amendment No. 2.",
  "H-pkg-f1:output.checks.3.detail": "The only document stating the split is the agent-prepared Commission Summary Sheet, which matches the plan on record; no independent plan or agent agreement in the package states the split.",
  "H-pkg-f1:output.checks.5.detail": "The listing agreement promises 3 percent of the sales price as the listing-side fee; at the amended price of $448,000 the commission summary sheet states $13,440.",
  "H-pkg-f1:output.notFound.0": "referral agreement or referral fee (the payout request carries no referral; the Commission Summary Sheet states referral payee None)",
  "H-pkg-f1:output.notFound.1": "independent agent commission plan or independent contractor agreement stating the 70/30 split plan (only the agent-prepared commission summary sheet states it)",
  "H-pkg-g1:output.checks.3.detail": "The only document stating the split is the agent-prepared Commission Summary Sheet; no independent plan or commission agreement in the package states the agent's split.",
  "H-pkg-g1:output.checks.4.documentValue": "Referral agreement on file: Not attached to this sheet",
  "H-pkg-g1:output.checks.4.detail": "The payout request names Gulf Coast Referral Network for a $2,100 flat fee, but no referral agreement is in the package and the commission summary sheet itself states none is attached. The buyer representation agreement (page 2, paragraph 10) only says the client was referred by an unnamed referral network and that any fee is paid from Broker's fee; it names no payee or amount.",
  "H-pkg-g1:output.checks.4.suggestedFix": "Obtain the signed referral agreement naming Gulf Coast Referral Network and the $2,100 fee before the payout, or remove the referral from the payout request.",
  "H-pkg-g1:output.checks.6.detail": "The buyer representation agreement promises 3 percent of the $310,000 contract price for this side; the commission summary sheet shows the side commission as $9,300.",
  "H-pkg-g1:output.notFound.0": "referral agreement naming Gulf Coast Referral Network and the $2,100 fee (only the agent-prepared commission summary sheet and the payout request mention them)",
  "H-pkg-g1:output.notFound.1": "independent agent plan or commission agreement stating the 70/30 split plan (only the agent-prepared commission summary sheet states it)",
  "H-pkg-h1:output.checks.0.requestValue": "680000",
  "H-pkg-h1:output.checks.0.detail": "The contract states $680,000, but Amendment No. 1 (executed 11/30/2026) reduces the sales price to $672,500. The file and the agent-prepared commission summary sheet still use $680,000, which drives the gross commission.",
  "H-pkg-h1:output.checks.0.suggestedFix": "Update the file's price to the amended $672,500 so the side commission is recomputed before the payout.",
  "H-pkg-h1:output.checks.3.documentValue": "80/20 (agent / brokerage), as stated on the agent-prepared commission summary sheet",
  "H-pkg-h1:output.checks.3.requestValue": "70/30",
  "H-pkg-h1:output.checks.3.detail": "The only document stating a split is the agent-prepared commission summary sheet, which computes at 80/20 and disagrees with the 70/30 split plan on record. No plan or compensation agreement in the package confirms either value.",
  "H-pkg-h1:output.checks.3.suggestedFix": "Confirm the agent's plan with the office before the payout; the plan on record (70/30) governs unless a signed agreement says otherwise.",
  "H-pkg-h1:output.checks.4.detail": "The referral agreement names Lone Star Relocation as payee, matching the payout request. The agreement states a percentage (25% of commission actually received), not a dollar figure, so the payout request's $5,043.75 can only be confirmed once the gross commission is settled on the amended price; the commission summary sheet states the fee as 25% of a gross based on $680,000.",
  "H-pkg-h1:output.checks.5.detail": "The contract names Bluebonnet Title Co. as escrow agent (Paragraphs 5, 6.1, 9.2, 18 and the broker information block), and Amendment No. 1 was delivered to Bluebonnet Title Co.; the file names Capitol Title & Escrow.",
  "H-pkg-h1:output.checks.5.suggestedFix": "Confirm the closing title company and correct the file to Bluebonnet Title Co. unless the parties changed escrow agents in writing.",
  "H-pkg-h1:output.checks.6.detail": "The buyer representation agreement promises 3 percent of the amended $672,500 sales price for this side.",
  "H-pkg-h1:output.checks.6.suggestedFix": "Have the office confirm the agent's plan and cap position on record before approving the split.",
  "H-pkg-h1:output.checks.7.requestValue": "file price 680000; commission 3%",
  "H-pkg-h1:output.checks.7.detail": "The commission summary sheet's gross commission is based on the original $680,000 price, which Amendment No. 1 superseded with $672,500; the sheet also lists Amendment No. 1 as in the file but does not reflect its price change.",
  "H-pkg-h1:output.checks.7.suggestedFix": "Rebase the gross commission, split and referral on the amended sales price before the payout.",
  "H-pkg-h1:output.notFound.0": "independent agent plan or compensation agreement stating the 70/30 split plan",
  "E-pkg-h1:output.findings.4.detail": "Section C states an 80/20 agent/brokerage split and computes shares accordingly. The plan on record is the 70/30 split plan. No document in the package states the plan split, so the correct split is undetermined until the office confirms the plan.",
  "E-pkg-h1:output.findings.4.suggestedFix": "Verify the agent's plan on record with the office and correct Section C before approval.",
  "H-pkg-clean:output.checks.5.documentValue": "70/30 (agent / brokerage)",
  "H-pkg-e1:output.checks.3.detail": "The payout request carries no referral and the Buyer Representation Agreement Paragraph 10 states no referral fee is payable. No referral agreement is in the package.",
  "H-pkg-e1:output.checks.5.requestValue": "not on the file",
  "H-pkg-e1:output.checks.5.detail": "The buyer representation agreement promises 3 percent of a $600,000 price to the broker.",
  "H-pkg-e1:output.notFound.0": "agent split or commission plan (70/30 split) - no document in the package states the agent's split",
  "H-pkg-f1:output.checks.3.documentValue": "Split (agent / brokerage) 70/30",
  "H-pkg-f1:output.checks.3.requestValue": "70/30",
  "H-pkg-f2:output.notFound.3": "commission the documents imply for the agent: no document in the package states a rate or an amount",
  "H-pkg-g1:output.checks.3.documentValue": "Agent plan on file: 70/30 split          Split (agent / brokerage): 70/30",
  "H-pkg-g1:output.checks.3.requestValue": "70/30",
  "H-pkg-h1:output.notFound.1": "cooperative compensation offer from listing broker Riverbend Realty (3% of sales price) referenced in the commission summary sheet",
}

SKIP_KEYS = {"documentId", "run", "model", "package", "flow", "amendmentId", "id", "promptVersion", "runAt", "editedAfterRun", "term", "effect", "fact", "severity", "level", "category", "key", "state", "kind"}
used = set()

def reword(s, flow, key):
    if key in EXACT:
        used.add(key)
        return EXACT[key]
    for pat, rep, flows in GENERIC:
        if flows is None or flow in flows:
            s = re.sub(pat, rep, s)
    return s

def walk(o, path, flow, run):
    if isinstance(o, dict):
        return {k: (v if k in SKIP_KEYS or k == "docHash" else walk(v, path + [k], flow, run)) for k, v in o.items()}
    if isinstance(o, list):
        return [walk(v, path + [str(i)], flow, run) for i, v in enumerate(o)]
    if isinstance(o, str):
        if path and path[-1] == "quote":
            return line_sub(o)
        return reword(o, flow, f"{run}:{'.'.join(path)}")
    return o

def norm(s):
    return re.sub(r"\s+", " ", s or "").strip().lower()

def main():
    pk = {}
    for f in sorted(glob.glob(os.path.join(DOCS, "*.json"))):
        p = json.load(open(f, encoding="utf-8"))
        for d in p["documents"]:
            if d["kind"] in ("funding_request", "commission_sheet"):
                d["kind"] = "commission_sheet"
                d["title"] = "Commission Summary Sheet"
            for pg in d["pages"]:
                pg["lines"] = [line_sub(l) for l in pg["lines"]]
        deal = p["deal"]
        if deal.get("agentPlan"):
            deal["agentPlan"] = {"name": PLAN, "split": "70/30"}
        fr = deal.get("fundingRequest")
        if fr:
            # The file's side of the comparison where it differs from the documents: the price the file still carries.
            if fr.get("requestedPrice") is not None:
                deal["price"] = fr["requestedPrice"]
            fr.pop("requestedPrice", None)
            fr.pop("split", None)
        json.dump(p, open(f, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
        open(f, "a").write("\n")
        pk[p["id"]] = p
    bad = []
    for f in sorted(glob.glob(os.path.join(RUNS, "*.json"))):
        r = json.load(open(f, encoding="utf-8"))
        before = json.dumps(r, sort_keys=True)
        r["output"] = walk(r["output"], ["output"], r["flow"], r["run"])
        r["docHash"] = {d["id"]: dochash(d) for d in pk[r["package"]]["documents"]}
        if json.dumps(r, sort_keys=True) != before or "editedAfterRun" in r:
            r["editedAfterRun"] = NOTE
        # every region + quote must still sit on its lines
        def check(o):
            if isinstance(o, dict):
                reg = o.get("region") or (o if "lineStart" in o else None)
                q = o.get("quote")
                if reg and q and "documentId" in reg:
                    d = next((x for x in pk[r["package"]]["documents"] if x["id"] == reg["documentId"]), None)
                    pg = next((x for x in d["pages"] if x["n"] == reg["page"]), None) if d else None
                    if not pg or norm(q) not in norm(" ".join(pg["lines"][reg["lineStart"] - 1:reg["lineEnd"]])):
                        bad.append(f"{r['run']}: quote not at its lines: {q[:70]}")
                for v in o.values(): check(v)
            elif isinstance(o, list):
                for v in o: check(v)
        check(r["output"])
        if json.dumps(r, sort_keys=True) != before:
            json.dump(r, open(f, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        if "--leftovers" in sys.argv:
            def left(o, path):
                if isinstance(o, dict):
                    for k, v in o.items():
                        if k not in SKIP_KEYS and k != "quote": left(v, path + [k])
                elif isinstance(o, list):
                    for i, v in enumerate(o): left(v, path + [str(i)])
                elif isinstance(o, str) and re.search(r"request|fund(?!s\b)|typed|Gold|capRemaining|agentPlan|remaining cap", o) and not re.search(r"closing and funding", o):
                    print(f"{r['run']}:{'.'.join(path)} :: {o}")
            left(r["output"], ["output"])
    for b in bad: print("BAD", b)
    missing = set(EXACT) - used
    # On a second pass the exact strings are already in place; only complain when a key path does not exist at all.
    if bad: sys.exit(1)

if __name__ == "__main__":
    main()
