import {
    createContext,
    useContext,
} from "react";

import type {
    useSettings,
} from "../hooks/useSettings";


// ==========================================
// SHARED SETTINGS CONTEXT
// ==========================================

export type SettingsContextValue =
    ReturnType<typeof useSettings>;

export const SettingsContext =
    createContext<SettingsContextValue | null>(
        null,
    );


// ==========================================
// SHARED SETTINGS HOOK
// ==========================================

export function useSharedSettings() {

    const context = useContext(
        SettingsContext,
    );

    if (!context) {

        throw new Error(
            "useSharedSettings must be used " +
            "inside SettingsProvider.",
        );
    }

    return context;
}
