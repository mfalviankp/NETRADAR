import {
    useEffect,
    useState,
} from "react";

import {
    ANOMALY_WS_URL,
    getAnomalySnapshot,
    parseAnomalySnapshot,
} from "../services/anomalyApi";

import type {
    AnomalySnapshot,
} from "../services/anomalyApi";

export type AnomalyConnection =
    | "connecting"
    | "websocket"
    | "rest"
    | "offline";

export function useAnomalies() {

    const [snapshot, setSnapshot] =
        useState<AnomalySnapshot | null>(null);

    const [connection, setConnection] =
        useState<AnomalyConnection>("connecting");

    useEffect(() => {

        let active = true;

        let socket: WebSocket | null = null;

        let reconnectTimer: number | null = null;

        let lastWsAt: number | null = null;

        let socketStartedAt = 0;

        let wsVersion = 0;

        let fetching = false;

        const controller = new AbortController();

        // ==================================
        // REST FALLBACK
        // ==================================

        async function fetchFallback() {

            if (!active || fetching) return;

            const recentWebSocket =
                lastWsAt !== null
                && performance.now() - lastWsAt < 6500;

            if (recentWebSocket) return;

            fetching = true;

            const versionAtStart = wsVersion;

            try {

                const result = await getAnomalySnapshot(
                    controller.signal,
                );

                if (
                    !active
                    || wsVersion !== versionAtStart
                ) return;

                setSnapshot(result);

                setConnection("rest");

            } catch {

                if (
                    active
                    && wsVersion === versionAtStart
                ) {
                    setConnection("offline");
                }

            } finally {

                fetching = false;
            }
        }

        // ==================================
        // WEBSOCKET CONNECTION
        // ==================================

        function connect() {

            if (!active || socket !== null) return;

            const ws = new WebSocket(ANOMALY_WS_URL);

            socket = ws;

            socketStartedAt = performance.now();

            ws.onmessage = (event) => {

                if (!active || socket !== ws) return;

                try {

                    const envelope = JSON.parse(
                        event.data,
                    );

                    if (
                        envelope.type !== "anomaly_snapshot"
                    ) return;

                    const result = parseAnomalySnapshot(
                        envelope.data,
                    );

                    lastWsAt = performance.now();

                    wsVersion += 1;

                    setSnapshot(result);

                    setConnection("websocket");

                } catch {

                    // Invalid messages do not replace
                    // the previous valid snapshot.
                }
            };

            ws.onerror = () => {

                ws.close();
            };

            ws.onclose = () => {

                if (!active || socket !== ws) return;

                socket = null;

                setConnection((previous) =>
                    previous === "websocket"
                        ? "connecting"
                        : previous,
                );

                if (reconnectTimer === null) {

                    reconnectTimer = window.setTimeout(
                        () => {

                            reconnectTimer = null;

                            connect();
                        },
                        3000,
                    );
                }
            };
        }

        // ==================================
        // INITIAL CONNECTION
        // ==================================

        connect();

        void fetchFallback();

        // Watchdog and REST fallback.

        const watchdog = window.setInterval(() => {

            const now = performance.now();

            const lastActivity = Math.max(
                socketStartedAt,
                lastWsAt ?? 0,
            );

            if (
                socket !== null
                && now - lastActivity > 10000
            ) {

                socket.close();
            }

            void fetchFallback();

        }, 3000);

        // ==================================
        // CLEANUP
        // ==================================

        return () => {

            active = false;

            controller.abort();

            window.clearInterval(watchdog);

            if (reconnectTimer !== null) {

                window.clearTimeout(
                    reconnectTimer,
                );
            }

            const current = socket;

            socket = null;

            current?.close();
        };

    }, []);

    return {
        snapshot,
        connection,
    };
}
