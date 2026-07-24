import Link from "next/link";
import { formatMonthLabel, nextMonthStr, previousMonthStr } from "@/lib/ecodrive";

export default function EcoMonthPicker({ month }: { month: string }) {
  const prev = previousMonthStr(month);
  const next = nextMonthStr(month);

  return (
    <div className="month-nav">
      <Link href={`/dashboard?mes=${prev}`} className="btn-secondary btn" style={{ width: "auto", padding: "6px 12px" }}>
        ← {formatMonthLabel(prev)}
      </Link>
      <span className="month-label">{formatMonthLabel(month)}</span>
      <Link href={`/dashboard?mes=${next}`} className="btn-secondary btn" style={{ width: "auto", padding: "6px 12px" }}>
        {formatMonthLabel(next)} →
      </Link>
    </div>
  );
}
