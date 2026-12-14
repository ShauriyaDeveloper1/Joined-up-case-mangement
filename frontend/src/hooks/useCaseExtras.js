import { useAsync } from "./useAsync";
import { handoffs as handoffApi, swarm as swarmApi, workflows } from "../api/endpoints";

/**
 * Per-case extras the list APIs don't include: handoffs (teams + 48h clock)
 * and the swarm. Failures (e.g. 403 when a student hasn't consented) are
 * treated as "nothing to show" so a row never breaks the list.
 */
export function useCaseExtras(caseList) {
  return useAsync(
    async () => {
      const departments = await workflows.departments().catch(() => []);
      const map = {};
      await Promise.all(
        caseList.map(async (c) => {
          const [caseHandoffs, swarm] = await Promise.all([
            handoffApi.list(c.id).catch(() => []),
            swarmApi.get(c.id).catch(() => null),
          ]);
          map[c.id] = { handoffs: caseHandoffs || [], swarm };
        }),
      );
      return { departments, map };
    },
    [caseList.map((c) => c.id).join(",")],
    { enabled: caseList.length > 0 },
  );
}

export function teamNamesFor(extras, caseId) {
  const entry = extras?.map?.[caseId];
  if (!entry) return [];
  const names = new Map((extras.departments || []).map((d) => [d.id, d.name]));
  const ids = new Set(
    (entry.handoffs || [])
      .filter((h) => !["cancelled", "rejected"].includes(h.status))
      .map((h) => h.receiving_department_id),
  );
  return [...ids].map((id) => names.get(id) || "Support team");
}

export function latestHandoffFor(extras, caseId) {
  return extras?.map?.[caseId]?.handoffs?.[0] || null;
}

export function swarmFor(extras, caseId) {
  return extras?.map?.[caseId]?.swarm || null;
}
