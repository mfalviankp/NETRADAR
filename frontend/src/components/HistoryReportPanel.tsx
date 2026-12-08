import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  FileText,
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertTriangle,
  Info,
  CheckCircle,
  X,
} from "lucide-react";

import {
  getPerformanceReport,
  exportHistoryCsv,
  exportPerformancePdf,
} from "../services/reportApi";

import type {
  ExportDataset,
  PerformanceReport,
} from "../services/reportApi";

import type {
  HistoryRange,
} from "../services/historyApi";


// ==========================================
// STYLING
// ==========================================

const PANEL =
  "rounded-2xl border border-slate-800 " +
  "bg-slate-900/70 p-5";

const INNER =
  "rounded-xl border border-slate-800 " +
  "bg-slate-950/60 p-4";

const BUTTON =
  "flex items-center justify-center gap-2 " +
  "rounded-lg px-4 py-2.5 text-sm " +
  "font-medium transition-colors " +
  "disabled:cursor-not-allowed " +
  "disabled:opacity-40";


// ==========================================
// EXPORT DATASETS
// ==========================================

const DATASETS: {
  value: ExportDataset;
  label: string;
  description: string;
}[] = [
  {
    value: "traffic",
    label: "Traffic Samples",
    description:
      "Download, upload, and interface byte counters.",
  },
  {
    value: "latency",
    label: "Latency & QoS Samples",
    description:
      "Gateway and internet RTT, jitter, and packet loss.",
  },
  {
    value: "wifi",
    label: "Wi-Fi Samples",
    description:
      "Connection observations, RSSI, and signal quality.",
  },
  {
    value: "alerts",
    label: "Anomaly Alert Events",
    description:
      "All retained alert events in the selected period.",
  },
  {
    value: "summary",
    label: "Performance Summary",
    description:
      "Average, minimum, maximum, P95, and event counts.",
  },
];

interface HistoryReportPanelProps {
  range: HistoryRange;
}

type Operation =
  | "preview"
  | "csv"
  | "pdf";


// ==========================================
// MAIN REPORT PANEL
// ==========================================

export default function HistoryReportPanel({
  range,
}: HistoryReportPanelProps) {

  const [dataset, setDataset] =
    useState<ExportDataset>("traffic");

  const [busy, setBusy] =
    useState<Operation | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  const [message, setMessage] =
    useState<string | null>(null);

  const [preview, setPreview] =
    useState<PerformanceReport | null>(null);

  const controllerRef =
    useRef<AbortController | null>(null);


  // ========================================
  // REQUEST CLEANUP
  // ========================================

  useEffect(() => {

    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
    };

  }, []);


  // ========================================
  // REPORT ACTIONS
  // ========================================

  async function run(operation: Operation) {

    if (controllerRef.current !== null) {
      return;
    }

    const controller = new AbortController();

    controllerRef.current = controller;

    const signal = controller.signal;

    setBusy(operation);
    setError(null);
    setMessage(null);

    try {

      if (operation === "preview") {

        setPreview(null);

        const report = await getPerformanceReport(
          range,
          signal,
        );

        if (signal.aborted) return;

        setPreview(report);

        setMessage(
          "Performance report preview generated.",
        );

      } else if (operation === "csv") {

        await exportHistoryCsv(
          range,
          dataset,
          signal,
        );

        if (signal.aborted) return;

        setMessage(
          "CSV download requested.",
        );

      } else {

        await exportPerformancePdf(
          range,
          signal,
        );

        if (signal.aborted) return;

        setMessage(
          "PDF download requested.",
        );
      }

    } catch (exception) {

      if (signal.aborted) return;

      setError(
        exception instanceof Error
          ? exception.message
          : "Unable to generate report.",
      );

    } finally {

      if (controllerRef.current === controller) {

        controllerRef.current = null;
        setBusy(null);
      }
    }
  }


  function cancel() {

    controllerRef.current?.abort();

    controllerRef.current = null;

    setBusy(null);
    setError(null);

    setMessage("Report request cancelled.");
  }

  const selectedDataset = DATASETS.find(
    (item) => item.value === dataset,
  );


  // ========================================
  // RENDER
  // ========================================

  return (

    <div className={`${PANEL} space-y-5`}>

      {/* REPORT HEADER */}

      <div className="flex flex-wrap items-start justify-between gap-4">

        <div className="flex items-center gap-3">

          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">

            <FileText
              size={24}
              className="text-cyan-400"
            />

          </div>

          <div>

            <h3 className="text-lg font-semibold text-slate-100">

              Network Performance Reports

            </h3>

            <p className="mt-1 text-sm text-slate-400">

              Generate reports from historical telemetry.

            </p>

          </div>

        </div>

        <button
          type="button"
          disabled={busy !== null}
          className={`${BUTTON} border border-slate-700 text-slate-200 hover:bg-slate-800`}
          onClick={() => void run("preview")}
        >

          <RefreshCw
            size={15}
            className={
              busy === "preview"
                ? "animate-spin"
                : ""
            }
          />

          Generate Preview

        </button>

      </div>


      {/* REPORT DATE RANGE */}

      <div className={INNER}>

        <p className="mb-2 text-xs font-medium text-slate-400">

          Applied Report Period

        </p>

        <p className="text-sm text-slate-200">

          {new Date(range.start).toLocaleString("id-ID")}

          {" — "}

          {new Date(range.end).toLocaleString("id-ID")}

        </p>

        <p className="mt-2 text-xs text-slate-500">

          Uses the applied History &amp; Reports date range.

        </p>

      </div>


      {/* EXPORT CARDS */}

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">

        {/* CSV EXPORT */}

        <div className={`${INNER} flex flex-col gap-4`}>

          <div className="flex items-center gap-3">

            <div className="rounded-lg bg-emerald-500/10 p-3">

              <FileSpreadsheet
                size={24}
                className="text-emerald-400"
              />

            </div>

            <div>

              <h4 className="font-semibold text-slate-100">
                CSV Export
              </h4>

              <p className="mt-1 text-xs text-slate-400">

                Raw telemetry and statistical data.

              </p>

            </div>

          </div>

          <label className="flex flex-col gap-2 text-xs text-slate-400">

            Select Dataset

            <select
              value={dataset}
              disabled={busy !== null}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-cyan-500"
              onChange={(event) => {

                setDataset(
                  event.target.value as ExportDataset,
                );
              }}
            >

              {DATASETS.map((item) => (

                <option
                  key={item.value}
                  value={item.value}
                >

                  {item.label}

                </option>

              ))}

            </select>

          </label>

          <p className="text-xs leading-relaxed text-slate-500">

            {selectedDataset?.description}

          </p>

          <button
            type="button"
            disabled={busy !== null}
            className={`${BUTTON} mt-auto bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25`}
            onClick={() => void run("csv")}
          >

            {busy === "csv" ? (

              <RefreshCw
                size={16}
                className="animate-spin"
              />

            ) : (

              <Download size={16} />

            )}

            Export CSV

          </button>

        </div>


        {/* PDF EXPORT */}

        <div className={`${INNER} flex flex-col gap-4`}>

          <div className="flex items-center gap-3">

            <div className="rounded-lg bg-red-500/10 p-3">

              <FileText
                size={24}
                className="text-red-400"
              />

            </div>

            <div>

              <h4 className="font-semibold text-slate-100">

                PDF Report

              </h4>

              <p className="mt-1 text-xs text-slate-400">

                Formatted network performance analysis.

              </p>

            </div>

          </div>

          <div className="space-y-2">

            {[
              "Measurement coverage",
              "Network performance statistics",
              "Wi-Fi connection analysis",
              "Anomaly and alert summary",
              "Network recommendations",
              "Recent alert events",
              "Methodology and limitations",
            ].map((item) => (

              <div
                key={item}
                className="flex items-center gap-2 text-xs text-slate-400"
              >

                <CheckCircle
                  size={14}
                  className="shrink-0 text-cyan-400"
                />

                {item}

              </div>

            ))}

          </div>

          <button
            type="button"
            disabled={busy !== null}
            className={`${BUTTON} mt-auto bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25`}
            onClick={() => void run("pdf")}
          >

            {busy === "pdf" ? (

              <RefreshCw
                size={16}
                className="animate-spin"
              />

            ) : (

              <Download size={16} />

            )}

            Export PDF

          </button>

        </div>

      </div>


      {/* LOADING STATE */}

      {busy !== null && (

        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4"
        >

          <div className="flex items-center gap-3 text-sm text-cyan-300">

            <RefreshCw
              size={17}
              className="animate-spin"
            />

            Generating report...

          </div>

          <button
            type="button"
            onClick={cancel}
            className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs text-slate-400 hover:bg-slate-800"
          >

            <X size={14} />

            Cancel

          </button>

        </div>

      )}


      {/* ERROR STATE */}

      {error && (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4"
        >

          <AlertTriangle
            size={18}
            className="shrink-0 text-red-400"
          />

          <div>

            <p className="text-sm font-medium text-red-400">

              Report request failed

            </p>

            <p className="mt-1 text-xs text-red-300">

              {error}

            </p>

          </div>

        </div>

      )}


      {/* STATUS MESSAGE */}

      {message && (

        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm text-slate-300"
        >

          <Info
            size={16}
            className="text-cyan-400"
          />

          {message}

        </div>

      )}


      {/* REPORT PREVIEW */}

      {preview && (

        <div className="space-y-4">

          <div>

            <h4 className="font-semibold text-slate-100">

              Network Performance Report Preview

            </h4>

            <p className="mt-1 text-xs text-slate-500">

              Generated: {
                new Date(
                  preview.generated_at,
                ).toLocaleString("id-ID")
              }

            </p>

          </div>


          {/* MEASUREMENT COVERAGE */}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">

            {[
              {
                label: "Traffic Samples",
                value: preview.summary.sample_counts.traffic,
              },
              {
                label: "Latency Samples",
                value: preview.summary.sample_counts.latency,
              },
              {
                label: "Wi-Fi Samples",
                value: preview.summary.sample_counts.wifi,
              },
              {
                label: "Alert Events",
                value: preview.summary.alerts.total_events,
              },
            ].map((item) => (

              <div
                key={item.label}
                className={INNER}
              >

                <p className="text-xs text-slate-400">

                  {item.label}

                </p>

                <p className="mt-2 text-xl font-semibold text-cyan-300">

                  {item.value.toLocaleString()}

                </p>

              </div>

            ))}

          </div>


          {/* NETWORK RECOMMENDATIONS */}

          <div className={INNER}>

            <h4 className="mb-4 font-semibold text-slate-100">

              Network Recommendations

            </h4>

            <div className="space-y-3">

              {preview.recommendations.map(

                (item, index) => (

                  <div
                    key={`${item.title}-${index}`}
                    className={`flex items-start gap-3 rounded-xl border p-4 ${
                      item.level === "warning"
                        ? "border-amber-500/20 bg-amber-500/5"
                        : "border-cyan-500/20 bg-cyan-500/5"
                    }`}
                  >

                    {item.level === "warning" ? (

                      <AlertTriangle
                        size={18}
                        className="shrink-0 text-amber-400"
                      />

                    ) : (

                      <Info
                        size={18}
                        className="shrink-0 text-cyan-400"
                      />

                    )}

                    <div>

                      <p className="text-sm font-medium text-slate-200">

                        {item.title}

                      </p>

                      <p className="mt-1 text-xs leading-relaxed text-slate-400">

                        {item.message}

                      </p>

                    </div>

                  </div>

                ),

              )}

            </div>

          </div>

        </div>

      )}


      {/* EXPORT NOTES */}

      <p className="text-xs leading-relaxed text-slate-500">

        Reports use retained measurements in the
        selected period. CSV exports include the entire
        selected dataset, regardless of alert table filters.
        PDF reports include up to 30 recent alert events.
        Recommendations are heuristic, not definitive
        network diagnoses.

      </p>

    </div>

  );
}
