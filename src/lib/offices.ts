export type OfficeId = "austin" | "dallas";

export interface Office {
  id: OfficeId;
  name: string;
}

export interface LocalContent {
  sectionTitle: string;
  market: {
    header: string;
    stats: { label: string; value: string }[];
  };
  news: string[];
  event: {
    title: string;
    detail: string;
  };
}

export const LOCAL_CONTENT: Record<OfficeId, LocalContent> = {
  austin: {
    sectionTitle: "Around Austin",
    market: {
      header: "Austin Metro",
      stats: [
        { label: "New Listings This Week", value: "428" },
        { label: "Median List Price", value: "$612K" },
        { label: "Average Days on Market", value: "42" },
      ],
    },
    news: [
      "Austin housing inventory continues to rise",
      "New development announced near downtown",
      "Austin named among fastest-growing technology markets",
    ],
    event: {
      title: "Austin Board of REALTORS® Networking Breakfast",
      detail: "Thursday · 8:30 AM",
    },
  },
  dallas: {
    sectionTitle: "Around Dallas",
    market: {
      header: "Dallas Metro",
      stats: [
        { label: "New Listings This Week", value: "512" },
        { label: "Median List Price", value: "$448K" },
        { label: "Average Days on Market", value: "36" },
      ],
    },
    news: [
      "Dallas-Fort Worth leads the state in new construction permits",
      "Major corporate relocation announced for Uptown district",
      "Dallas rental demand climbs as population growth continues",
    ],
    event: {
      title: "MetroTex Association of REALTORS® Morning Mixer",
      detail: "Thursday · 8:30 AM",
    },
  },
};
