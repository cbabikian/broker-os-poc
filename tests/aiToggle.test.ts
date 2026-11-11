/** Demo switch: "AI recommendations" off hides every AI surface and stops metering, without touching the licence. */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { isAiFile } from "../src/domain/ai4c";
import { aiHidden, aiOn } from "../src/domain/aiVisibility";
import { getState, resetDemo } from "../src/domain/store";

const data = () => getState().data;
beforeEach(() => {
  resetDemo();
  A.setAiHiddenForDemo(false);
  A.setActor("jordan");
  A.setClient("all");
  A.setLicense("aiReview", true);
});

describe("AI recommendations demo switch", () => {
  it("hides AI for this viewer without changing the licence, and shows it again", () => {
    const tx = data().transactions.find((t) => t.aiPackageId)!;
    expect(isAiFile(tx)).toBe(true);
    A.setAiHiddenForDemo(true);
    expect(aiHidden()).toBe(true);
    expect(aiOn(data())).toBe(false);
    expect(data().licenses.aiReview).toBe(true);
    expect(isAiFile(tx)).toBe(false);
    A.setAiHiddenForDemo(false);
    expect(aiOn(data())).toBe(true);
    expect(isAiFile(tx)).toBe(true);
  });
  it("meters nothing while hidden", () => {
    A.setAiHiddenForDemo(true);
    const t = data().transactions.find((x) => x.agentId === "jordan" && x.status === "active" && !x.locked && !x.aiPackageId)!;
    const before = (data().aiCalls ?? []).length;
    A.uploadDoc(t.id, null, "Seller's Disclosure Notice");
    expect((data().aiCalls ?? []).length).toBe(before);
  });
  it("survives a demo reset (it is the viewer's setting, not seed data)", () => {
    A.setAiHiddenForDemo(true);
    resetDemo();
    expect(getState().session.aiHidden).toBe(true);
    expect(aiHidden()).toBe(true);
    A.setAiHiddenForDemo(false);
  });
});
