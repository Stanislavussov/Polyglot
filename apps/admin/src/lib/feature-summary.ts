import type { FeatureStatsRow } from "./api";
import { featureName, money, percent, ratio, whole } from "./feature-table";

const UNATTRIBUTED = "unattributed";
/** Spending outside any feature is worth a line once it could change the picture. */
const LOUD_SHARE = 0.1;
/** A price per use of a feature tried once or twice says nothing yet. */
const ENOUGH_USES = 5;

export interface SummaryLine {
  question: string;
  answer: string;
  detail: string;
}

function top(rows: FeatureStatsRow[], value: (row: FeatureStatsRow) => number): FeatureStatsRow | undefined {
  const best = [...rows].sort((a, b) => value(b) - value(a))[0];
  return best && value(best) > 0 ? best : undefined;
}

const perUse = (row: FeatureStatsRow) => (row.uses >= ENOUGH_USES ? row.costUsd / row.uses : 0);

/** The page in a few plain answers, for somebody who reads nothing below them. */
export function summarize(features: FeatureStatsRow[], total: FeatureStatsRow): SummaryLine[] {
  const named = features.filter(({ key }) => key !== UNATTRIBUTED);
  const lines: SummaryLine[] = [];
  const used = top(named, (row) => row.uses);
  if (used)
    lines.push({
      question: "Used most",
      answer: featureName(used.key),
      detail: `${whole(used.uses)} uses by ${whole(used.users)} of ${whole(total.users)} people`,
    });
  const costly = top(named, (row) => row.costUsd);
  if (costly)
    lines.push({
      question: "Costs most",
      answer: featureName(costly.key),
      detail: `${money(costly.costUsd)}, ${percent(ratio(costly.costUsd, total.costUsd) ?? 0)} of all spending`,
    });
  const dear = top(named, perUse);
  if (dear)
    lines.push({
      question: "Dearest to use",
      answer: featureName(dear.key),
      detail: `${money(perUse(dear) * 1000)} per 1,000 uses`,
    });
  const unattributed = features.find(({ key }) => key === UNATTRIBUTED);
  const share = ratio(unattributed?.costUsd ?? 0, total.costUsd) ?? 0;
  if (unattributed && share >= LOUD_SHARE)
    lines.push({
      question: "Not tied to a feature",
      answer: money(unattributed.costUsd),
      detail: `${percent(share)} of all spending, mostly calls from before features were recorded`,
    });
  return lines;
}

/** "+35%" against the period before; nothing when there is nothing to compare with. */
export function change(now: number, before: number | undefined): string {
  if (!before) return "";
  const share = Math.round((now / before - 1) * 100);
  return share === 0 ? "no change" : `${share > 0 ? "+" : "\u2212"}${Math.abs(share)}%`;
}

export interface ComparedFeature {
  row: FeatureStatsRow;
  /** Both from 0 to 1, against the longest bar of their own column. */
  peopleBar: number;
  costBar: number;
  costShare: number | null;
}

export function compareFeatures(
  features: FeatureStatsRow[],
  total: FeatureStatsRow,
  by: "people" | "cost",
): { shown: ComparedFeature[]; untouched: string[] } {
  const touched = features.filter((row) => row.uses > 0 || row.aiCalls > 0);
  const mostPeople = Math.max(0, ...touched.map((row) => row.users));
  const mostCost = Math.max(0, ...touched.map((row) => row.costUsd));
  const order = (a: FeatureStatsRow, b: FeatureStatsRow) =>
    by === "cost" ? b.costUsd - a.costUsd || b.users - a.users : b.users - a.users || b.uses - a.uses;
  return {
    shown: [...touched].sort(order).map((row) => ({
      row,
      peopleBar: ratio(row.users, mostPeople) ?? 0,
      costBar: ratio(row.costUsd, mostCost) ?? 0,
      costShare: ratio(row.costUsd, total.costUsd),
    })),
    untouched: features.filter((row) => row.uses === 0 && row.aiCalls === 0).map(({ key }) => featureName(key)),
  };
}
