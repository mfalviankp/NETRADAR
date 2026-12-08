import { useEffect, useState } from "react";

import {
  getHistoryStatus,
  getHistorySeries,
  getHistorySummary,
  getHistoryAlerts,
} from "../services/historyApi";

import type {
  HistoryRange,
  HistoryStatus,
  HistorySeries,
  HistorySummary,
  HistoricalAlerts,
  AlertSeverity,
  AlertKind,
} from "../services/historyApi";


// ==========================================
// HISTORY DATA
// ==========================================

export interface HistoryData {
  status: HistoryStatus;
  summary: HistorySummary;

  traffic: HistorySeries;
  latency: HistorySeries;
  wifi: HistorySeries;
}

interface RequestResult<T> {
  key: string;
  data: T | null;
  error: string | null;
}

function errorMessage(error: unknown) {

  return error instanceof Error
    ? error.message
    : "Unable to load historical data.";
}


// ==========================================
// MAIN HISTORY HOOK
// ==========================================

export function useHistory(
  range: HistoryRange,
  revision = 0,
) {

  const { start, end } = range;

  const key = `${start}:${end}:${revision}`;

  const [result, setResult] =
    useState<RequestResult<HistoryData> | null>(
      null,
    );

  useEffect(() => {

    const controller = new AbortController();

    const signal = controller.signal;

    const currentRange = { start, end };

    async function load() {

      try {

        const [
          status,
          summary,
          traffic,
          latency,
          wifi,
        ] = await Promise.all([

          getHistoryStatus(signal),

          getHistorySummary(
            currentRange,
            signal,
          ),

          getHistorySeries(
            "traffic",
            currentRange,
            signal,
          ),

          getHistorySeries(
            "latency",
            currentRange,
            signal,
          ),

          getHistorySeries(
            "wifi",
            currentRange,
            signal,
          ),
        ]);

        if (signal.aborted) return;

        setResult({
          key,
          error: null,
          data: {
            status,
            summary,
            traffic,
            latency,
            wifi,
          },
        });

      } catch (error) {

        if (signal.aborted) return;

        setResult({
          key,
          data: null,
          error: errorMessage(error),
        });

        // Cancel remaining requests if one fails.

        controller.abort();
      }
    }

    void load();

    return () => {
      controller.abort();
    };

  }, [start, end, key]);

  // Never display a previous range as current data.

  const current =
    result?.key === key
      ? result
      : null;

  return {

    data: current?.data ?? null,

    error: current?.error ?? null,

    loading: current === null,
  };
}


// ==========================================
// ALERT HISTORY HOOK
// ==========================================

export function useHistoryAlerts(
  range: HistoryRange,

  severity: AlertSeverity | "",

  kind: AlertKind | "",

  offset: number,

  limit = 15,

  revision = 0,
) {

  const { start, end } = range;

  const key = [
    start,
    end,
    severity,
    kind,
    offset,
    limit,
    revision,
  ].join("|");

  const [result, setResult] =
    useState<
      RequestResult<HistoricalAlerts> | null
    >(null);

  useEffect(() => {

    const controller = new AbortController();

    const signal = controller.signal;

    async function load() {

      try {

        const data = await getHistoryAlerts(

          { start, end },

          {
            severity,
            kind,
            offset,
            limit,
          },

          signal,
        );

        if (signal.aborted) return;

        setResult({
          key,
          data,
          error: null,
        });

      } catch (error) {

        if (signal.aborted) return;

        setResult({
          key,
          data: null,
          error: errorMessage(error),
        });
      }
    }

    void load();

    return () => {
      controller.abort();
    };

  }, [
    start,
    end,
    severity,
    kind,
    offset,
    limit,
    key,
  ]);

  const current =
    result?.key === key
      ? result
      : null;

  return {

    data: current?.data ?? null,

    error: current?.error ?? null,

    loading: current === null,
  };
}
