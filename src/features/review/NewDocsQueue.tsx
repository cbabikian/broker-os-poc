import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Eye } from "lucide-react";
import { toast } from "sonner";
import { Btn, Card, Chip, EmptyState } from "@/components/kit";
import { bulkApproveDocs } from "@/domain/actions";
import { dateTime, LANE_LABEL, personOf } from "@/domain/format";
import { canIn } from "@/domain/permissions";
import { allRules } from "@/domain/requirements";
import { useActor, useData } from "@/domain/store";
import { TraceTag } from "@/trace/TraceUI";

/**
 * Phase 3 (Melissa WS @20:08; Pendo: ~1,400 zipForms reviewers make ~326k approvals a quarter):
 * every new document on an active deal, newest first, so compliance clears them as they arrive and
 * the file is mostly approved before the agent submits. Bulk approve for the clean ones.
 */
export function NewDocsQueue({ office }: { office: string }) {
  const data = useData();
  const actor = useActor();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [older, setOlder] = useState(false);
  const rules = useMemo(() => allRules(data), [data]);
  const allRows = data.documents
    .filter((d) => d.review === "on_file" && !d.generated)
    .map((d) => ({ d, tx: data.transactions.find((t) => t.id === d.txId)! }))
    .filter(
      ({ tx }) =>
        tx &&
        tx.status === "active" &&
        !tx.filedAt &&
        tx.agentId !== actor.id &&
        canIn(actor, "doc.review", tx.officeId) &&
        (office === "all" || tx.officeId === office),
    )
    .sort((a, b) => (a.d.uploadedAt < b.d.uploadedAt ? 1 : -1));
  const cutoff = new Date(new Date(data.now).getTime() - 3 * 86_400_000).toISOString();
  const recent = allRows.filter(({ d }) => d.uploadedAt >= cutoff);
  const rows = older ? allRows : recent;
  const today = rows.filter(({ d }) => d.uploadedAt.slice(0, 10) === data.now.slice(0, 10)).length;
  const all = rows.length > 0 && rows.every(({ d }) => picked.has(d.id));
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5 text-sm">
        <span className="font-semibold">{rows.length} new documents</span>
        <span className="text-muted-foreground">
          · {today} uploaded today · last 3 days{older ? " and older" : ""}
        </span>
        <label className="ml-2 flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={older}
            onChange={(e) => setOlder(e.target.checked)}
            className="size-3.5 accent-[var(--primary)]"
          />
          Show older ({allRows.length - recent.length})
        </label>
        <TraceTag id="pre-review" />
        <TraceTag id="bulk-approve" />
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{picked.size} selected</span>
          <Btn
            size="sm"
            disabled={picked.size === 0}
            onClick={() => {
              const n = bulkApproveDocs([...picked]);
              setPicked(new Set());
              toast(`${n} document${n === 1 ? "" : "s"} approved`);
            }}
          >
            <Check className="size-3" /> Approve selected
          </Btn>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Nothing new" body="Every uploaded document has been reviewed." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={all}
                    onChange={() => setPicked(all ? new Set() : new Set(rows.map(({ d }) => d.id)))}
                    className="size-4 accent-[var(--primary)]"
                  />
                </th>
                <th className="px-4 py-2.5">Uploaded</th>
                <th className="px-4 py-2.5">Document</th>
                <th className="px-4 py-2.5">File</th>
                <th className="px-4 py-2.5">Agent</th>
                <th className="px-4 py-2.5">File status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ d, tx }) => {
                const rule = rules.find((r) => r.id === d.ruleId);
                const rejectedBefore =
                  (d.thread ?? []).length > 0 ||
                  data.documents.some(
                    (x) =>
                      x.txId === d.txId &&
                      x.ruleId === d.ruleId &&
                      x.review === "denied" &&
                      d.ruleId,
                  );
                return (
                  <tr key={d.id} className="hover:bg-secondary/40">
                    <td className="px-4 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${d.name}`}
                        checked={picked.has(d.id)}
                        onChange={() => toggle(d.id)}
                        className="size-4 accent-[var(--primary)]"
                      />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs text-muted-foreground">
                      {dateTime(d.uploadedAt)}
                    </td>
                    <td className="px-4 py-2">
                      <span className="font-medium">{rule?.title ?? d.name}</span>
                      {rejectedBefore && (
                        <Chip tone="warn" className="ml-2">
                          Resubmitted
                        </Chip>
                      )}
                      {tx.closingCheck?.docId === d.id && (
                        <Chip tone="warn" className="ml-2">
                          Amendment
                        </Chip>
                      )}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {tx.address}
                      <span className="block text-muted-foreground">{tx.ref}</span>
                    </td>
                    <td className="px-4 py-2 text-xs">{personOf(data, tx.agentId)?.name}</td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">
                      {tx.lane === "none" ? "Working" : LANE_LABEL[tx.lane]}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        to="/reviews/$txId"
                        params={{ txId: tx.id }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <Eye className="size-3" /> Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        Bulk approve is for documents you have looked at. To reject, open the file: every rejection
        needs a reason and a note.
      </p>
    </Card>
  );
}
