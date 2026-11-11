/** Phase 7: Funding was renamed Payouts (Dan's boss, run 6 demo). The old address still works. */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/funding")({
  beforeLoad: ({ location }) => {
    throw redirect({ to: "/payouts", hash: location.hash.replace(/^#/, ""), replace: true });
  },
});
