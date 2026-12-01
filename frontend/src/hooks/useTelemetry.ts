import { useEffect, useState } from "react";

const WS_URL = "ws://127.0.0.1:8000/api/network/ws";
const MAX_HISTORY = 60;
const RECONNECT_DELAY = 3000;

export interface TrafficData {
  status: string;
  interface?: string | null;
  download_mbps?: number | null;
  upload_mbps?: number | null;
  total_received_mb?: number;
  total_sent_mb?: number;
  total_usage_mb?: number;
  packets_received?: number;
  packets_sent?: number;
  errors_in?: number;
  errors_out?: number;
  dropped_in?: number;
  dropped_out?: number;
  sampling_interval?: number;
  timestamp?: string;
}

export interface PingData {
  status: string;
  target?: string;
  reachable?: boolean | null;
  latency_ms?: number | null;
  min_latency_ms?: number | null;
  max_latency_ms?: number | null;
  jitter_ms?: number | null;
  packet_loss_percent?: number | null;
  packets_sent?: number;
  packets_received?: number;
  timestamp?: string;
}

export interface LatencyData {
  status: string;
  interface?: string;
  gateway?: PingData;
  internet?: PingData;
  timestamp?: string;
}

export interface TelemetryData {
  type: string;
  traffic: TrafficData;
  latency: LatencyData;
  timestamp: string;
}

export interface TrafficPoint {
  time: string;
  timestamp: string;
  download: number | null;
  upload: number | null;
}

export type ConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected";

export function useTelemetry() {
  const [telemetry, setTelemetry] =
    useState<TelemetryData | null>(null);

  const [history, setHistory] =
    useState<TrafficPoint[]>([]);

  const [connection, setConnection] =
    useState<ConnectionStatus>("connecting");

  useEffect(() => {
    let socket: WebSocket | null = null;

    let reconnectTimer:
      ReturnType<typeof setTimeout> | undefined;

    let disposed = false;
    let lastTimestamp = "";
    let lastMessageAt = Date.now();

    function connect() {
      if (disposed) return;

      setConnection("connecting");
      lastMessageAt = Date.now();

      const ws = new WebSocket(WS_URL);
      socket = ws;

      ws.onopen = () => {
        if (disposed) return;

        lastMessageAt = Date.now();
        setConnection("connected");
      };

      ws.onmessage = (event) => {
        if (disposed) return;

        try {
          const data = JSON.parse(
            event.data
          ) as TelemetryData;

          if (
            data.type !== "telemetry" ||
            !data.traffic ||
            !data.latency
          ) {
            return;
          }

          lastMessageAt = Date.now();
          setTelemetry(data);

          const traffic = data.traffic;
          const timestamp = traffic.timestamp;

          // Hindari sampel duplikat dari cache
          if (!timestamp || timestamp === lastTimestamp) {
            return;
          }

          lastTimestamp = timestamp;

          const time = new Date(
            timestamp
          ).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });

          const point: TrafficPoint = {
            time,
            timestamp,

            download:
              traffic.status === "success"
                ? traffic.download_mbps ?? null
                : null,

            upload:
              traffic.status === "success"
                ? traffic.upload_mbps ?? null
                : null,
          };

          setHistory((previous) =>
            [...previous, point].slice(-MAX_HISTORY)
          );
        } catch (error) {
          console.error(
            "Invalid telemetry data:",
            error
          );
        }
      };

      ws.onerror = () => {
        if (!disposed) {
          ws.close();
        }
      };

      ws.onclose = () => {
        if (disposed) return;

        setConnection("disconnected");
        setTelemetry(null);
        setHistory([]);

        lastTimestamp = "";

        reconnectTimer = setTimeout(
          connect,
          RECONNECT_DELAY
        );
      };
    }

    connect();

    // Reconnect jika stream berhenti mengirim data
    const watchdog = setInterval(() => {
      if (
        socket?.readyState === WebSocket.OPEN &&
        Date.now() - lastMessageAt > 10000
      ) {
        socket.close();
      }
    }, 2000);

    return () => {
      disposed = true;

      clearTimeout(reconnectTimer);
      clearInterval(watchdog);

      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;

        socket.close();
      }
    };
  }, []);

  return {
    telemetry,
    history,
    connection,
  };
}
