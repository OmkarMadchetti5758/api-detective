import { useMemo } from "react";
import type { CapturedRequest } from "../../types";
import {
  analyzeRequest,
  explainStatus,
  type Severity,
} from "../../utils/analyzer";
import { buildCurl } from "../../utils/curl";
import { formatBytes, statusColor } from "../../utils/format";
import CopyButton from "../components/CopyButton";

const TONE = {
  success: "border-green-500/30 bg-green-500/10 text-green-300",
  info: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  warning: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
  error: "border-red-500/30 bg-red-500/10 text-red-300",
};

const DOT: Record<Severity, string> = {
  error: "bg-red-400",
  warning: "bg-yellow-400",
  info: "bg-blue-400",
};

export default function OverviewTab({
  request: r,
}: {
  request: CapturedRequest;
}) {
  const info = explainStatus(r.status);
  // Re-runs when the body finishes loading, so body findings appear on their own.
  const findings = useMemo(() => analyzeRequest(r), [r]);

  const rows: [string, string][] = [
    ["Method", r.method],
    ["Host", r.host || "-"],
    ["Time", `${r.time} ms`],
    ["Size", formatBytes(r.responseSize)],
    ["Content type", r.responseMimeType || "-"],
    ["Started", new Date(r.startedAt).toLocaleString()],
  ];

  return (
    <div className="space-y-4">
      <div className={`rounded border p-3 ${TONE[info.tone]}`}>
        <p className="font-semibold">
          <span className={statusColor(r.status)}>{r.status}</span> {info.label}
        </p>
        <p className="mt-1 text-xs">{info.summary}</p>
        {info.tips.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-xs">
            {info.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase text-gray-400">
          Findings ({findings.length})
        </h3>
        {findings.length === 0 ? (
          <p className="text-xs text-green-400">No problems detected.</p>
        ) : (
          <ul className="space-y-1.5">
            {findings.map((f) => (
              <li key={f.id} className="flex items-start gap-2 text-xs">
                <span
                  className={`mt-1 h-2 w-2 shrink-0 rounded-full ${DOT[f.severity]}`}
                />
                <span>{f.message}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs uppercase text-gray-500">URL</span>
          <div className="flex gap-1">
            <CopyButton getText={() => buildCurl(r)} label="Copy as cURL" />
            <CopyButton text={r.url} />
          </div>
        </div>
        <p className="break-all font-mono text-xs">{r.url}</p>
      </div>

      <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-gray-500">{k}</dt>
            <dd className="break-all font-mono">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
