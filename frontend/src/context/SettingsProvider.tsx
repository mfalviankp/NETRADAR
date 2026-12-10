import { useEffect, type ReactNode } from "react";

import { useSettings } from "../hooks/useSettings";

import {
    SettingsContext,
} from "./settingsContext";


interface SettingsProviderProps {

    children: ReactNode;
}


// ==========================================
// APPLICATION SETTINGS PROVIDER
// ==========================================

export default function SettingsProvider({
    children,
}: SettingsProviderProps) {

    const settingsState = useSettings();
    const theme = settingsState.settings?.appearance.theme ?? "dark";

    useEffect(() => {
        const system = window.matchMedia("(prefers-color-scheme: light)");
        const apply = () => {
            document.documentElement.dataset.theme =
                theme === "light" || (theme === "system" && system.matches) ? "light" : "dark";
        };
        apply();
        if (theme === "system") system.addEventListener("change", apply);
        return () => system.removeEventListener("change", apply);
    }, [theme]);

    return (

        <SettingsContext.Provider
            value={settingsState}
        >

            {children}

        </SettingsContext.Provider>
    );
}
