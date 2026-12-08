import type {
  HistoryRange,
  HistorySummary,
  HistoricalAlertEvent,
} from "./historyApi";

const BASE_URL =
  "http://127.0.0.1:8000/api/history";

export type ExportDataset =
  | "traffic"
  | "latency"
  | "wifi"
  | "alerts"
  | "summary";

export interface ReportRecommendation {
  level: "info" | "warning";
  title: string;
  message: string;
}

export interface PerformanceReport {
  application: string;
  version: string;
  title: string;
  generated_at: string;

  range: HistoryRange & {
    duration_seconds: number;
  };

  summary: HistorySummary;
  recommendations: ReportRecommendation[];
  recent_events: HistoricalAlertEvent[];
  recent_events_limit: number;
  more_events_available: boolean;
}

// ==========================================
// REPORT REQUEST
// ==========================================

async function requestReport(
  path: string,
  range: HistoryRange,
  signal?: AbortSignal,
  dataset?: ExportDataset,
) {
  const params = new URLSearchParams({
    start: range.start,
    end: range.end,
  });

  if (dataset) {
    params.set("dataset", dataset);
  }

  const response = await fetch(
    `${BASE_URL}${path}?${params.toString()}`,
    {
      method: "GET",
      cache: "no-store",
      signal,
    },
  );

  if (!response.ok) {
    const body = await response
      .json()
      .catch(() => null);

    throw new Error(
      typeof body?.detail === "string"
        ? body.detail
        : `Report request failed: HTTP ${response.status}`,
    );
  }

  return response;
}

// ==========================================
// REPORT PREVIEW
// ==========================================

export async function getPerformanceReport(
  range: HistoryRange,
  signal?: AbortSignal,
): Promise<PerformanceReport> {
  const response = await requestReport(
    "/report",
    range,
    signal,
  );

  return response.json();
}

// ==========================================
// FILE DOWNLOAD
// ==========================================

function compactTimestamp(value: string) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function filename(
  range: HistoryRange,
  dataset: string,
  extension: string,
) {
  return (
    `netradar-${dataset}-` +
    `${compactTimestamp(range.start)}-` +
    `${compactTimestamp(range.end)}.${extension}`
  );
}

function downloadBlob(
  blob: Blob,
  name: string,
) {
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = name;

  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 30_000);
  }
}

// ==========================================
// CSV EXPORT
// ==========================================

export async function exportHistoryCsv(
  range: HistoryRange,
  dataset: ExportDataset,
  signal?: AbortSignal,
) {
  const response = await requestReport(
    "/export/csv",
    range,
    signal,
    dataset,
  );

  const contentType =
    response.headers.get("content-type") ?? "";

  if (!contentType.includes("text/csv")) {
    throw new Error(
      "Unexpected CSV response type.",
    );
  }

  const blob = await response.blob();

  if (signal?.aborted) return;

  downloadBlob(
    blob,
    filename(range, dataset, "csv"),
  );
}

// ==========================================
// PDF EXPORT
// ==========================================

export async function exportPerformancePdf(
  range: HistoryRange,
  signal?: AbortSignal,
) {
  const response = await requestReport(
    "/export/pdf",
    range,
    signal,
  );

  const contentType =
    response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/pdf")) {
    throw new Error(
      "Unexpected PDF response type.",
    );
  }

  const blob = await response.blob();

  if (signal?.aborted) return;

  downloadBlob(
    blob,
    filename(
      range,
      "performance-report",
      "pdf",
    ),
  );
}