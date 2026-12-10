import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getSettings,
  saveSettings,
  resetSettings,
} from "../services/settingsApi";

import type {
  AppSettings,
} from "../services/settingsApi";

type Operation = "loading" | "saving" | "resetting";

export function useSettings() {
  const [settings, setSettings] =
    useState<AppSettings | null>(null);

  const [draft, setDraft] =
    useState<AppSettings | null>(null);

  const [operation, setOperation] =
    useState<Operation | null>("loading");

  const [error, setError] =
    useState<string | null>(null);

  const [notice, setNotice] =
    useState<string | null>(null);

  const activeRequest = useRef<AbortController | null>(null);

  // ========================================
  // COMMON REQUEST MANAGEMENT
  // ========================================

  const run = useCallback(
    async (
      kind: Operation,
      task: (signal: AbortSignal) => Promise<AppSettings>,
      successMessage?: string,
    ) => {
      if (activeRequest.current) {
        return;
      }

      const controller = new AbortController();

      activeRequest.current = controller;

      setOperation(kind);
      setError(null);
      setNotice(null);

      try {
        const result = await task(controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setSettings(result);
        setDraft(result);

        if (successMessage) {
          setNotice(successMessage);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to access application settings.",
          );
        }
      } finally {
        if (activeRequest.current === controller) {
          activeRequest.current = null;
          setOperation(null);
        }
      }
    },
    [],
  );

  // ========================================
  // LOAD SETTINGS
  // ========================================

  const reload = useCallback(() => {
    return run("loading", getSettings);
  }, [run]);

  useEffect(() => {
    void reload();

    return () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [reload]);

  // ========================================
  // UPDATE UNSAVED SETTINGS
  // ========================================

  const updateDraft = useCallback(
    (updater: (previous: AppSettings) => AppSettings) => {
      if (activeRequest.current) {
        return;
      }

      setDraft((previous) =>
        previous ? updater(previous) : previous,
      );

      setNotice(null);
      setError(null);
    },
    [],
  );

  // ========================================
  // SAVE CURRENT DRAFT
  // ========================================

  const save = useCallback(
    async (confirmRetentionReduction = false) => {
      if (!draft) {
        return;
      }

      await run(
        "saving",
        (signal) =>
          saveSettings(
            draft,
            confirmRetentionReduction,
            signal,
          ),
        "Settings saved successfully.",
      );
    },
    [draft, run],
  );

  // ========================================
  // DISCARD UNSAVED CHANGES
  // ========================================

  const discard = useCallback(() => {
    if (activeRequest.current) {
      return;
    }

    setDraft(settings);
    setError(null);
    setNotice(null);
  }, [settings]);

  // ========================================
  // RESET CONFIGURATION
  // ========================================

  const reset = useCallback(async () => {
    await run(
      "resetting",
      resetSettings,
      "Default settings restored.",
    );
  }, [run]);

  const dirty =
    settings !== null &&
    draft !== null &&
    JSON.stringify(settings) !== JSON.stringify(draft);

  return {
    settings,
    draft,
    operation,
    busy: operation !== null,
    error,
    notice,
    dirty,
    updateDraft,
    reload,
    save,
    discard,
    reset,
  };
}
