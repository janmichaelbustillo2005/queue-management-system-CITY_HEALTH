import { isPriorityClassified, queuePriorityTitle } from "../lib/queueView";

// The number remains the original stored score; classification comes only from flags.
export default function QueuePriorityBadge({ row }) {
  const priority = isPriorityClassified(row);
  const score = row?.priority_score;
  const hasScore = score != null && Number.isFinite(Number(score)) && Number(score) > 0;
  if (!priority && !hasScore) return <span className="brand-text-muted text-xs">—</span>;
  return (
    <span
      data-priority-classified={priority ? "true" : "false"}
      title={queuePriorityTitle(row)}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-sm leading-5 font-bold ${priority ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}
    >
      <i aria-hidden="true" className="fas fa-star text-sm" />
      {priority ? "PRIORITY" : "SCORE"}{hasScore ? ` · ${score}` : ""}
    </span>
  );
}
