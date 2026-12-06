import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    DiagnosticApiError,
} from "../services/diagnosticsApi";

import type {
    AnyDiagnosticResponse,
} from "../services/diagnosticsApi";


// ==========================================
// DIAGNOSTIC EXECUTION TYPES
// ==========================================

export type DiagnosticRunner = (
    signal: AbortSignal,
) => Promise<AnyDiagnosticResponse>;

export interface DiagnosticExecution {

    result: AnyDiagnosticResponse | null;

    error: DiagnosticApiError | null;

    running: boolean;

    startedAt: number | null;

    run: (
        runner: DiagnosticRunner,
    ) => Promise<void>;

    cancel: () => void;

    reset: () => void;
}


// ==========================================
// DIAGNOSTIC EXECUTION HOOK
// ==========================================

export function useDiagnostic(): DiagnosticExecution {

    const [result, setResult] =
        useState<AnyDiagnosticResponse | null>(
            null,
        );

    const [error, setError] =
        useState<DiagnosticApiError | null>(
            null,
        );

    const [running, setRunning] =
        useState(false);

    const [startedAt, setStartedAt] =
        useState<number | null>(null);

    const controllerRef =
        useRef<AbortController | null>(null);


    // ======================================
    // COMPONENT CLEANUP
    // ======================================

    useEffect(() => {

        return () => {

            const controller =
                controllerRef.current;

            controllerRef.current = null;

            controller?.abort();
        };

    }, []);


    // ======================================
    // EXECUTE DIAGNOSTIC
    // ======================================

    const run = useCallback(async (
        runner: DiagnosticRunner,
    ): Promise<void> => {

        // Prevent duplicate execution.

        if (controllerRef.current !== null) {

            return;
        }

        const controller =
            new AbortController();

        controllerRef.current = controller;

        setResult(null);

        setError(null);

        setRunning(true);

        setStartedAt(Date.now());

        try {

            const response = await runner(
                controller.signal,
            );

            // Ignore stale or cancelled responses.

            if (
                controller.signal.aborted
                || controllerRef.current !== controller
            ) {

                return;
            }

            setResult(response);

        } catch (error: unknown) {

            if (
                controller.signal.aborted
                || controllerRef.current !== controller
            ) {

                return;
            }

            if (
                error instanceof DiagnosticApiError
            ) {

                setError(error);

            } else {

                setError(
                    new DiagnosticApiError(
                        "An unexpected diagnostic "
                        + "execution error occurred.",
                        "unknown",
                    ),
                );
            }

        } finally {

            // Only the active request can
            // update the current execution state.

            if (
                controllerRef.current === controller
            ) {

                controllerRef.current = null;

                setRunning(false);

                setStartedAt(null);
            }
        }

    }, []);


    // ======================================
    // CANCEL FRONTEND REQUEST
    // ======================================

    const cancel = useCallback(() => {

        const controller =
            controllerRef.current;

        if (!controller) {

            return;
        }

        controllerRef.current = null;

        controller.abort();

        setRunning(false);

        setStartedAt(null);

        setResult(null);

        setError(
            new DiagnosticApiError(

                "The frontend stopped waiting "
                + "for the diagnostic response. "
                + "The backend operation may "
                + "still be running.",

                "cancelled",
            ),
        );

    }, []);


    // ======================================
    // RESET DIAGNOSTIC STATE
    // ======================================

    const reset = useCallback(() => {

        // Do not reset an active operation.

        if (controllerRef.current) {

            return;
        }

        setResult(null);

        setError(null);

        setStartedAt(null);

        setRunning(false);

    }, []);


    // ======================================
    // PUBLIC HOOK INTERFACE
    // ======================================

    return {

        result,

        error,

        running,

        startedAt,

        run,

        cancel,

        reset,
    };
}
