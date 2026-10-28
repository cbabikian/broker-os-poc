import type { Org } from "./types";

/** Test-only fixtures (not seeded into the app). All use Summit Realty Group names. */

/** 1. The real flat structure (Brokerage > Office). */
export const FLAT_ORG: Org = {
  levels: [
    { id: "lvl-brokerage", label: "Brokerage", rank: 0 },
    { id: "lvl-office", label: "Office", rank: 1 },
  ],
  units: [
    { id: "summit", name: "Summit Realty Group", parentId: null, levelId: "lvl-brokerage", isLocation: false },
    { id: "austin-central", name: "Austin Central Office", parentId: "summit", levelId: "lvl-office", isLocation: true },
    { id: "austin-downtown", name: "Austin Downtown Office", parentId: "summit", levelId: "lvl-office", isLocation: true },
    { id: "cedar-park", name: "Cedar Park Office", parentId: "summit", levelId: "lvl-office", isLocation: true },
    { id: "dallas-north", name: "Dallas North Office", parentId: "summit", levelId: "lvl-office", isLocation: true },
  ],
};

/** 2. Same offices grouped under regions, with teams below offices. */
export const REGIONS_TEAMS_ORG: Org = {
  levels: [
    { id: "lvl-b", label: "Brokerage", rank: 0 },
    { id: "lvl-r", label: "Region", rank: 1 },
    { id: "lvl-o", label: "Office", rank: 2 },
    { id: "lvl-t", label: "Team", rank: 3 },
  ],
  units: [
    { id: "summit", name: "Summit Realty Group", parentId: null, levelId: "lvl-b", isLocation: false },
    { id: "central-tx", name: "Central Texas Region", parentId: "summit", levelId: "lvl-r", isLocation: false },
    { id: "north-tx", name: "North Texas Region", parentId: "summit", levelId: "lvl-r", isLocation: false },
    { id: "austin-central", name: "Austin Central Office", parentId: "central-tx", levelId: "lvl-o", isLocation: true },
    { id: "austin-downtown", name: "Austin Downtown Office", parentId: "central-tx", levelId: "lvl-o", isLocation: true },
    { id: "cedar-park", name: "Cedar Park Office", parentId: "central-tx", levelId: "lvl-o", isLocation: true },
    { id: "dallas-north", name: "Dallas North Office", parentId: "north-tx", levelId: "lvl-o", isLocation: true },
    { id: "team-davis", name: "Davis Home Team", parentId: "austin-central", levelId: "lvl-t", isLocation: false },
  ],
};

/** 3. An extra Division level between brokerage and some offices. */
export const DIVISION_ORG: Org = {
  levels: [
    { id: "lvl-b", label: "Brokerage", rank: 0 },
    { id: "lvl-d", label: "Division", rank: 1 },
    { id: "lvl-o", label: "Office", rank: 2 },
  ],
  units: [
    { id: "summit", name: "Summit Realty Group", parentId: null, levelId: "lvl-b", isLocation: false },
    { id: "austin-division", name: "Austin Division", parentId: "summit", levelId: "lvl-d", isLocation: false },
    { id: "austin-central", name: "Austin Central Office", parentId: "austin-division", levelId: "lvl-o", isLocation: true },
    { id: "austin-downtown", name: "Austin Downtown Office", parentId: "austin-division", levelId: "lvl-o", isLocation: true },
    { id: "cedar-park", name: "Cedar Park Office", parentId: "summit", levelId: "lvl-o", isLocation: true },
    { id: "dallas-north", name: "Dallas North Office", parentId: "summit", levelId: "lvl-o", isLocation: true },
  ],
};
