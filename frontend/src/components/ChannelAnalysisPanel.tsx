import { memo, useMemo, useState } from "react";

import {
  Radio,
  RadioTower,
  Activity,
  Layers,
  BarChart3,
  Info,
  AlertTriangle,
} from "lucide-react";

import type {
  AccessPoint,
  WifiAnalyzerResponse,
} from "../services/analyzerApi";

// ==========================================
// TYPES AND CONFIGURATION
// ==========================================

interface ChannelAnalysisProps {
  scan: WifiAnalyzerResponse | null;
}

type Band = "2.4 GHz" | "5 GHz" | "6 GHz";

interface ChannelRow {
  channel: number;
  accessPoints: number;
  strongestSignal: number | null;
  utilization: number | null;
  utilizationSamples: number;
  overlapPairs: number;
}

const BANDS: Band[] = [
  "2.4 GHz",
  "5 GHz",
  "6 GHz",
];

const CHANNELS_24 = Array.from(
  { length: 13 },
  (_, index) => index + 1
);

const CHANNELS_5 = [
  36, 40, 44, 48,
  52, 56, 60, 64,
  100, 104, 108, 112,
  116, 120, 124, 128,
  132, 136, 140, 144,
  149, 153, 157, 161, 165,
];

// ==========================================
// FORMATTING
// ==========================================

function validNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value)
  );
}

function validPercentage(
  value: unknown
): value is number {
  return (
    validNumber(value) &&
    value >= 0 &&
    value <= 100
  );
}

function formatPercent(
  value: number | null
): string {
  return validPercentage(value)
    ? `${value}%`
    : "--";
}

function getMaximum(
  values: (number | null)[]
): number | null {
  const valid = values.filter(validPercentage);

  return valid.length > 0
    ? Math.max(...valid)
    : null;
}

// ==========================================
// ACCESS POINT NORMALIZATION
// ==========================================

function getUniqueAccessPoints(
  scan: WifiAnalyzerResponse | null
): AccessPoint[] {

  const unique = new Map<string, AccessPoint>();

  for (const network of scan?.networks ?? []) {
    for (const ap of network.access_points) {

      // Avoid counting the same BSSID and band
      // repeatedly when several interfaces observe it.

      const key =
        `${ap.band ?? "unknown"}-${ap.bssid.toLowerCase()}`;

      const previous = unique.get(key);

      if (
        !previous ||
        (ap.signal_strength ?? -1) >
          (previous.signal_strength ?? -1)
      ) {
        unique.set(key, ap);
      }
    }
  }

  return Array.from(unique.values());
}

// ==========================================
// CHANNEL OVERLAP ANALYSIS
// ==========================================

function canOverlap(
  channelA: number,
  channelB: number
): boolean {

  // Simplified 20 MHz model:
  // adjacent 2.4 GHz channel centers
  // are separated by 5 MHz.
  //
  // Channel 14 is excluded because
  // its frequency spacing is different.

  if (
    channelA < 1 ||
    channelA > 13 ||
    channelB < 1 ||
    channelB > 13
  ) {
    return false;
  }

  const distance = Math.abs(
    channelA - channelB
  );

  return distance > 0 && distance < 4;
}

// ==========================================
// CHANNEL ANALYSIS ENGINE
// ==========================================

function analyzeChannels(
  accessPoints: AccessPoint[],
  band: Band
) {

  const bandAPs = accessPoints.filter(
    (ap) => ap.band === band
  );

  const validAPs = bandAPs.filter(
    (ap) =>
      validNumber(ap.channel) &&
      Number.isInteger(ap.channel) &&
      ap.channel > 0
  );

  const groups = new Map<number, AccessPoint[]>();

  for (const ap of validAPs) {
    const channel = ap.channel as number;

    const group = groups.get(channel) ?? [];

    group.push(ap);

    groups.set(channel, group);
  }

  const channels = Array.from(groups.keys())
    .sort((a, b) => a - b);

  const occupiedChannels = channels.length;

  const sharedChannels = channels.filter(
    (channel) =>
      (groups.get(channel)?.length ?? 0) > 1
  ).length;

  // Count unordered pairs of APs using
  // the same reported primary channel.

  let coChannelPairs = 0;

  for (const group of groups.values()) {

    const count = group.length;

    coChannelPairs +=
      (count * (count - 1)) / 2;
  }

  // Estimate adjacent-channel overlap
  // only for the supported 2.4 GHz model.

  let potentialOverlapPairs = 0;

  const overlapByChannel = new Map<number, number>();

  if (band === "2.4 GHz") {

    for (let i = 0; i < channels.length; i++) {

      for (
        let j = i + 1;
        j < channels.length;
        j++
      ) {

        const channelA = channels[i];
        const channelB = channels[j];

        if (!canOverlap(channelA, channelB)) {
          continue;
        }

        const countA =
          groups.get(channelA)?.length ?? 0;

        const countB =
          groups.get(channelB)?.length ?? 0;

        const pairs = countA * countB;

        potentialOverlapPairs += pairs;

        overlapByChannel.set(
          channelA,
          (overlapByChannel.get(channelA) ?? 0) +
            pairs
        );

        overlapByChannel.set(
          channelB,
          (overlapByChannel.get(channelB) ?? 0) +
            pairs
        );
      }
    }
  }

  // Select reference channels for display.
  // These are not regulatory recommendations.

  const referenceChannels =
    band === "2.4 GHz"
      ? CHANNELS_24
      : band === "5 GHz"
      ? CHANNELS_5
      : [];

  const displayChannels = Array.from(
    new Set([
      ...referenceChannels,
      ...channels,
    ])
  ).sort((a, b) => a - b);

  const rows: ChannelRow[] =
    displayChannels.map((channel) => {

      const group = groups.get(channel) ?? [];

      const utilizationValues = group.map(
        (ap) => ap.channel_utilization_percent
      );

      return {
        channel,

        accessPoints: group.length,

        strongestSignal: getMaximum(
          group.map(
            (ap) => ap.signal_strength
          )
        ),

        // Report the maximum available BSS
        // utilization observation, not their sum.

        utilization: getMaximum(
          utilizationValues
        ),

        utilizationSamples:
          utilizationValues.filter(
            validPercentage
          ).length,

        overlapPairs:
          overlapByChannel.get(channel) ?? 0,
      };
    });

  const maxCount = Math.max(
    0,
    ...rows.map((row) => row.accessPoints)
  );

  const mostObservedChannels =
    maxCount > 0
      ? rows
          .filter(
            (row) =>
              row.accessPoints === maxCount
          )
          .map((row) => row.channel)
      : [];

  const utilizationValues = validAPs.map(
    (ap) => ap.channel_utilization_percent
  );

  return {
    totalAPs: bandAPs.length,

    validAPCount: validAPs.length,

    unknownChannelCount:
      bandAPs.length - validAPs.length,

    occupiedChannels,

    sharedChannels,

    coChannelPairs,

    potentialOverlapPairs:
      band === "2.4 GHz"
        ? potentialOverlapPairs
        : null,

    mostObservedChannels,

    maxCount,

    maxUtilization: getMaximum(
      utilizationValues
    ),

    utilizationSamples:
      utilizationValues.filter(
        validPercentage
      ).length,

    rows,
  };
}

// ==========================================
// MAIN CHANNEL ANALYSIS PANEL
// ==========================================

function ChannelAnalysisPanel({
  scan,
}: ChannelAnalysisProps) {

  const [band, setBand] =
    useState<Band>("5 GHz");

  const [occupiedOnly, setOccupiedOnly] =
    useState(false);

  const available =
    scan?.status === "success" ||
    scan?.status === "partial";

  const accessPoints = useMemo(
    () => getUniqueAccessPoints(
      available ? scan : null
    ),
    [scan, available]
  );

  const analysis = useMemo(
    () => analyzeChannels(
      accessPoints,
      band
    ),
    [accessPoints, band]
  );

  const displayedRows =
    analysis.rows.filter(
      (row) =>
        !occupiedOnly ||
        row.accessPoints > 0
    );

  const occupiedRows =
    analysis.rows.filter(
      (row) => row.accessPoints > 0
    );

  const hasPotentialContention =
    analysis.sharedChannels > 0 ||
    (analysis.potentialOverlapPairs ?? 0) > 0;

  const unknownBandCount =
    accessPoints.filter(
      (ap) => !BANDS.includes(ap.band as Band)
    ).length;

  // ========================================
  // SUMMARY METRICS
  // ========================================

  const metrics = [
    {
      label: "Occupied Channels",
      value: available
        ? analysis.occupiedChannels
        : "--",
      icon: Radio,
      color: "text-cyan-400",
      background: "bg-cyan-500/10",
    },
    {
      label: "Shared Channels",
      value: available
        ? analysis.sharedChannels
        : "--",
      icon: Layers,
      color:
        analysis.sharedChannels > 0
          ? "text-amber-400"
          : "text-emerald-400",
      background: "bg-emerald-500/10",
    },
    {
      label: "Potential Overlap Pairs",
      value:
        available &&
        analysis.potentialOverlapPairs !== null
          ? analysis.potentialOverlapPairs
          : "--",
      icon: Activity,
      color:
        analysis.potentialOverlapPairs === null
          ? "text-slate-400"
          : analysis.potentialOverlapPairs > 0
          ? "text-amber-400"
          : "text-emerald-400",
      background: "bg-blue-500/10",
    },
    {
      label: "Most Observed Channel",
      value:
        available &&
        analysis.mostObservedChannels.length > 0
          ? analysis.mostObservedChannels.join(", ")
          : "--",
      icon: BarChart3,
      color: "text-violet-400",
      background: "bg-violet-500/10",
    },
  ];

  return (
    <div className="min-w-0 space-y-5">

      {/* CHANNEL INTELLIGENCE HEADER */}

      <header className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div className="flex min-w-0 items-center gap-3">

            <div className="shrink-0 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">
              <RadioTower className="h-6 w-6 text-cyan-400" />
            </div>

            <div className="min-w-0">

              <h3 className="text-xl font-semibold text-white">
                Channel Intelligence
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Channel distribution and potential
                wireless contention
              </p>

            </div>

          </div>

          <span className="rounded-lg bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-400">
            Shared scan data
          </span>

        </div>

        {/* BAND SELECTOR */}

        <div
          role="group"
          aria-label="Channel analysis frequency band"
          className="mt-5 flex flex-wrap gap-2"
        >

          {BANDS.map((item) => (

            <button
              type="button"
              key={item}
              aria-pressed={band === item}
              onClick={() => setBand(item)}
              className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors ${
                band === item
                  ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                  : "border-slate-800 bg-[#080e19] text-slate-400 hover:text-white"
              }`}
            >
              {item}
            </button>

          ))}

        </div>

      </header>

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {metrics.map((metric) => {

          const Icon = metric.icon;

          return (
            <div
              key={metric.label}
              className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5"
            >

              <div className={`mb-4 inline-flex rounded-xl p-3 ${metric.background}`}>
                <Icon className={`h-5 w-5 ${metric.color}`} />
              </div>

              <p className="text-sm text-slate-400">
                {metric.label}
              </p>

              <p className={`mt-2 break-words text-2xl font-bold ${metric.color}`}>
                {metric.value}
              </p>

            </div>
          );
        })}

      </div>

      {/* CHANNEL DISTRIBUTION */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">

          <div>

            <h4 className="font-semibold text-white">
              {band} Channel Distribution
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Unique observed access points per
              reported primary channel
            </p>

          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">

            <input
              type="checkbox"
              checked={occupiedOnly}
              onChange={(event) =>
                setOccupiedOnly(event.target.checked)
              }
              className="accent-cyan-500"
            />

            Occupied only

          </label>

        </div>

        {!available ? (

          <div className="flex h-48 items-center justify-center text-sm text-slate-500">
            Waiting for Wi-Fi scan data...
          </div>

        ) : displayedRows.length === 0 ? (

          <div className="flex h-48 items-center justify-center text-sm text-slate-500">
            No observed channels in this band.
          </div>

        ) : (

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#080e19] p-4">

            <div
              role="img"
              aria-label={`Access point distribution for ${band}`}
              className="flex h-52 items-end gap-3"
              style={{
                minWidth: `${Math.max(
                  280,
                  displayedRows.length * 34
                )}px`,
              }}
            >

              {displayedRows.map((row) => {

                const height =
                  analysis.maxCount > 0
                    ? (
                        row.accessPoints /
                        analysis.maxCount
                      ) * 100
                    : 0;

                const color =
                  row.accessPoints > 1
                    ? "#fbbf24"
                    : row.overlapPairs > 0
                    ? "#f59e0b"
                    : "#22d3ee";

                return (

                  <div
                    key={row.channel}
                    className="flex h-full min-w-[24px] flex-1 flex-col justify-end text-center"
                  >

                    <div className="relative flex min-h-0 flex-1 flex-col justify-end">

                      <span className="mb-1 text-[10px] text-slate-400">
                        {row.accessPoints}
                      </span>

                      <div
                        title={`Channel ${row.channel}: ${row.accessPoints} AP`}
                        className="mx-auto w-full max-w-[26px] rounded-t-md"
                        style={{
                          height: `calc(${height}% - ${height > 0 ? 18 : 0}px)`,
                          minHeight:
                            row.accessPoints > 0
                              ? "4px"
                              : "1px",
                          backgroundColor:
                            row.accessPoints > 0
                              ? color
                              : "#334155",
                        }}
                      />

                    </div>

                    <div className="border-t border-slate-800 pt-2">

                      <span className="text-[10px] text-slate-400">
                        {row.channel}
                      </span>

                    </div>

                  </div>
                );
              })}

            </div>

          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">

          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyan-400" />
            Single observed AP
          </span>

          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Shared channel
          </span>

          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            Potential overlap
          </span>

        </div>

      </div>

      {/* OCCUPIED CHANNEL TABLE */}

      <div className="min-w-0 rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5">

          <h4 className="font-semibold text-white">
            Channel Details
          </h4>

          <p className="mt-1 text-xs text-slate-500">
            Observed channel statistics and BSS Load
          </p>

        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800">

          <table className="w-full min-w-[650px] text-left text-sm">

            <thead className="bg-[#080e19] text-xs text-slate-500">

              <tr>
                <th className="px-4 py-4">Channel</th>
                <th className="px-4 py-4">AP Count</th>
                <th className="px-4 py-4">Strongest Signal</th>
                <th className="px-4 py-4">Max BSS Load</th>
                <th className="px-4 py-4">Overlap Pairs</th>
                <th className="px-4 py-4">Status</th>
              </tr>

            </thead>

            <tbody className="divide-y divide-slate-800">

              {occupiedRows.map((row) => (

                <tr
                  key={row.channel}
                  className="hover:bg-slate-800/40"
                >

                  <td className="px-4 py-4 font-semibold text-cyan-400">
                    CH {row.channel}
                  </td>

                  <td className="px-4 py-4 text-slate-200">
                    {row.accessPoints}
                  </td>

                  <td className="px-4 py-4 text-slate-200">
                    {formatPercent(
                      row.strongestSignal
                    )}
                  </td>

                  <td className="px-4 py-4 text-slate-200">

                    {formatPercent(
                      row.utilization
                    )}

                    <p className="mt-1 text-[10px] text-slate-500">
                      {row.utilizationSamples}/
                      {row.accessPoints} AP reports
                    </p>

                  </td>

                  <td className="px-4 py-4 text-slate-300">
                    {band === "2.4 GHz" &&
                    row.channel >= 1 &&
                    row.channel <= 13
                      ? row.overlapPairs
                      : "N/A"}
                  </td>

                  <td className="px-4 py-4">

                    <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${
                      row.accessPoints > 1 ||
                      row.overlapPairs > 0
                        ? "bg-amber-500/10 text-amber-400"
                        : "bg-cyan-500/10 text-cyan-400"
                    }`}>

                      {row.accessPoints > 1
                        ? "Shared channel"
                        : row.overlapPairs > 0
                        ? "Potential overlap"
                        : "Single AP observed"}

                    </span>

                  </td>

                </tr>

              ))}

              {occupiedRows.length === 0 && (

                <tr>
                  <td
                    colSpan={6}
                    className="p-8 text-center text-sm text-slate-500"
                  >
                    No occupied channel observations available.
                  </td>
                </tr>

              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ENVIRONMENT ASSESSMENT */}

      <div className="rounded-2xl border border-slate-800 bg-[#101827] p-5">

        <div className="mb-5 flex items-center gap-3">

          <div className={`rounded-xl p-3 ${
            hasPotentialContention
              ? "bg-amber-500/10"
              : "bg-cyan-500/10"
          }`}>

            {hasPotentialContention ? (
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            ) : (
              <Info className="h-5 w-5 text-cyan-400" />
            )}

          </div>

          <div>

            <h4 className="font-semibold text-white">
              Wireless Environment Assessment
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Observation-based channel analysis
            </p>

          </div>

        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

          {[
            {
              label: "Observed APs",
              value: available
                ? analysis.totalAPs
                : "--",
            },
            {
              label: "Co-Channel AP Pairs",
              value: available
                ? analysis.coChannelPairs
                : "--",
            },
            {
              label: "Unknown Channel",
              value: available
                ? analysis.unknownChannelCount
                : "--",
            },
            {
              label: "Unknown Band APs",
              value: available
                ? unknownBandCount
                : "--",
            },
          ].map((item) => (

            <div
              key={item.label}
              className="min-w-0 rounded-xl border border-slate-800 bg-[#080e19] p-4"
            >

              <p className="text-xs text-slate-500">
                {item.label}
              </p>

              <p className="mt-2 text-xl font-bold text-slate-200">
                {item.value}
              </p>

            </div>

          ))}

        </div>

        <div className="mt-5 rounded-xl border border-slate-800 bg-[#080e19] p-4">

          <p className="text-sm font-medium text-slate-200">

            {!available
              ? "Scan data unavailable"
              : analysis.validAPCount === 0
              ? "Insufficient channel observations"
              : hasPotentialContention
              ? "Potential channel contention detected"
              : "No shared channels or modeled overlap detected"}

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-500">

            {band === "2.4 GHz"
              ? "Adjacent-channel overlap is estimated using a simplified 20 MHz model for channels 1–13."
              : "Only reported primary channels are compared. Bonded-channel overlap cannot be evaluated without channel-width information."}

          </p>

        </div>

        {/* REPORTED CHANNEL UTILIZATION */}

        <div className="mt-5">

          <div className="mb-3 flex items-center justify-between gap-3">

            <span className="text-sm text-slate-400">
              Maximum Reported Channel Utilization
            </span>

            <span className="text-lg font-semibold text-cyan-400">
              {formatPercent(
                analysis.maxUtilization
              )}
            </span>

          </div>

          <div className="h-2 overflow-hidden rounded-full bg-slate-800">

            <div
              className="h-full rounded-full bg-cyan-400 transition-all duration-500"
              style={{
                width: `${analysis.maxUtilization ?? 0}%`,
              }}
            />

          </div>

          <p className="mt-3 text-xs text-slate-500">

            BSS Load available from{" "}
            {analysis.utilizationSamples} of{" "}
            {analysis.validAPCount} APs
            with known channels.

          </p>

        </div>

        <p className="mt-5 border-t border-slate-800 pt-4 text-xs leading-relaxed text-slate-500">

          Channel counts describe observed access
          points, not measured RF congestion.
          Reference channels do not represent
          regulatory availability or channel recommendations.
          Windows may return cached observations.

          Actual interference cannot be confirmed
          without additional radio measurements.

        </p>

      </div>

    </div>
  );
}

export default memo(ChannelAnalysisPanel);
