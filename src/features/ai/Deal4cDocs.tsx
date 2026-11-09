/**
 * 4c: the Documents tab on a file whose documents carry page text. Left: the documents, with how many open AI items
 * point at each one; right: the page viewer with the cited lines highlighted. Above: the reading of each amendment
 * (latest first). Clicking any source line anywhere on the page lands here.
 */
import { Card, Chip } from "@/components/kit";
import { amendmentReading, amendmentsOf, firstLook, isAiFile } from "@/domain/ai4c";
import { dateTime } from "@/domain/format";
import { useData } from "@/domain/store";
import type { AiRegion, Transaction } from "@/domain/types";
import { cn } from "@/lib/utils";
import { AmendmentReadingPanel } from "./AmendmentReadingPanel";
import { PkgDocViewer } from "./Ai4cBits";

export function Deal4cDocs({
  tx,
  selected,
  onSelect,
  focus,
  onFocus,
}: {
  tx: Transaction;
  selected: string | undefined;
  onSelect: (pkgDocId: string) => void;
  focus: AiRegion | undefined;
  onFocus: (r: AiRegion, pkgDocId: string) => void;
}) {
  const data = useData();
  if (!isAiFile(tx)) return null;
  const docs = data.documents.filter((d) => d.txId === tx.id && d.pkgDocId).sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
  const amendments = amendmentsOf(data, tx);
  const fl = firstLook(data, tx);
  const openByDoc = new Map<string, number>();
  for (const f of fl?.findings ?? []) if (!f.decision) openByDoc.set(f.documentId, (openByDoc.get(f.documentId) ?? 0) + 1);
  const readings = amendments.map((a) => ({ a, r: a.pkgDocId ? amendmentReading(data, tx, a.pkgDocId) : undefined }));
  for (const { a, r } of readings) if (r && a.pkgDocId) openByDoc.set(a.pkgDocId, (openByDoc.get(a.pkgDocId) ?? 0) + r.open);
  const current = docs.find((d) => d.pkgDocId === selected) ?? docs[0];
  const highlights: AiRegion[] = [
    ...(fl?.findings.filter((f) => !f.decision).flatMap((f) => [f.region, ...(f.comparedWith ? [f.comparedWith] : [])]) ?? []),
    ...readings.flatMap(({ r }) => (r ? r.terms.filter((t) => !t.decision).map((t) => t.region) : [])),
  ];
  return (
    <div className="space-y-4">
      {readings.map(({ a, r }) =>
        a.pkgDocId && r ? <AmendmentReadingPanel key={a.id} tx={tx} amendmentDocId={a.pkgDocId} onFocus={onFocus} /> : null,
      )}
      <Card title={`Documents on this file · ${docs.length}`}>
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <ul className="space-y-0.5">
            {docs.map((d) => {
              const n = openByDoc.get(d.pkgDocId!) ?? 0;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(d.pkgDocId!)}
                    className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs", current?.id === d.id ? "bg-accent" : "hover:bg-secondary")}
                  >
                    <span className="min-w-0 flex-1 truncate" title={d.name}>
                      {d.name}
                    </span>
                    {n > 0 && <Chip tone="brand">{n} AI</Chip>}
                    <Chip tone={d.review === "approved" ? "ok" : d.review === "denied" ? "urgent" : "muted"}>
                      {d.review === "on_file" ? "On file" : d.review === "approved" ? "Approved" : "Rejected"}
                    </Chip>
                  </button>
                  <p className="px-2 text-[10px] text-muted-foreground">{dateTime(d.uploadedAt)}</p>
                </li>
              );
            })}
          </ul>
          <div className="max-h-[70vh] overflow-y-auto rounded-xl bg-secondary/50 p-4">
            {current ? <PkgDocViewer pkgId={tx.aiPackageId} doc={current} highlights={highlights} focus={focus} /> : <p className="text-xs text-muted-foreground">No documents.</p>}
          </div>
        </div>
      </Card>
    </div>
  );
}
