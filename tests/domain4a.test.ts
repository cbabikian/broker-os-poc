/**
 * Phase 4a domain tests: Part 1 corrections (community broadcast-first) and features A–D.
 * Same style as domain.test.ts: set a persona, call an action, read the store.
 */
import { beforeEach, describe, expect, it } from "vitest";
import * as A from "../src/domain/actions";
import { getState, resetDemo } from "../src/domain/store";

const data = () => getState().data;
const as = (id: string) => A.setActor(id);

beforeEach(() => {
  resetDemo();
  as("priya");
  A.setClient("brokerage");
});

describe("4a Part 1: community is broadcast first (D10 re-analysis)", () => {
  it("the module and the feed are off by default; the feed is a second switch", () => {
    expect(data().settings.community).toBe(false);
    expect(data().settings.communityFeed).toBe(false);
  });

  it("with the feed off, agents can't post haves & wants; staff can still post recognition", () => {
    as("melissa");
    A.setCommunity(true);
    as("jordan");
    const before = data().posts.length;
    A.createPost("haves_wants", "aus", "Have: a spare lockbox");
    expect(data().posts.length).toBe(before);
    A.createPost("recognition", "aus", "Nice try"); // agents don't broadcast
    expect(data().posts.length).toBe(before);
    as("marcus"); // office manager, Austin
    A.createPost("recognition", "aus", "Austin closed ten sides this week.");
    expect(data().posts.length).toBe(before + 1);
    expect(data().posts[0]!.channel).toBe("recognition");
  });

  it("with the feed on, agents post to their own office's feed", () => {
    as("melissa");
    A.setCommunity(true);
    A.setCommunityFeed(true);
    as("jordan");
    const before = data().posts.length;
    A.createPost("haves_wants", "aus", "Have: a spare lockbox");
    expect(data().posts.length).toBe(before + 1);
    A.createPost("haves_wants", "all", "Everyone: lockbox");
    expect(data().posts.length).toBe(before + 1);
  });
});
