import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import {
    Radar,
    LayoutDashboard,
    Wifi,
    Activity,
    Network,
    Monitor,
    ShieldAlert,
    History,
    Settings,
    Lock,
    ChevronRight,
    Wrench,
} from "lucide-react";


// ==========================================
// TYPES
// ==========================================

interface DashboardLayoutProps {
    children: ReactNode;
}


// ==========================================
// ACTIVE NAVIGATION
// ==========================================

const navigation = [
    {
        id: "overview",
        label: "Overview",
        icon: LayoutDashboard,
    },
    {
        id: "wifi",
        label: "Wi-Fi Intelligence",
        icon: Wifi,
    },
    {
        id: "traffic",
        label: "Traffic Monitor",
        icon: Activity,
    },
    {
        id: "wifi-analyzer",
        label: "Wi-Fi Analyzer",
        icon: Radar,
    },
    {
        id: "devices",
        label: "Network Devices",
        icon: Network,
    },
    {
        id: "diagnostics",
        label: "Diagnostics",
        icon: Wrench,
    },
    {
        id: "system",
        label: "System & Interfaces",
        icon: Monitor,
    },
];


// ==========================================
// UPCOMING FEATURES
// ==========================================

const upcoming = [
    {
        label: "Anomaly Alerts",
        icon: ShieldAlert,
    },
    {
        label: "History & Reports",
        icon: History,
    },
    {
        label: "Settings",
        icon: Settings,
    },
];


// ==========================================
// APPLICATION VERSION
// ==========================================

const APP_VERSION = "0.6.0";


// ==========================================
// DASHBOARD LAYOUT
// ==========================================

function DashboardLayout({
    children,
}: DashboardLayoutProps) {

    const [activeSection, setActiveSection] =
        useState("overview");


    // ======================================
    // SCROLL SPY
    // ======================================

    useEffect(() => {

        let frameId = 0;

        const updateActiveSection = () => {

            let currentSection = navigation[0].id;

            const offset =
                window.innerWidth >= 1024
                    ? 48
                    : 160;


            // Detect current visible section.

            for (const item of navigation) {

                const element =
                    document.getElementById(item.id);

                if (!element) continue;

                if (
                    element.getBoundingClientRect().top
                    <= offset
                ) {

                    currentSection = item.id;
                }
            }


            // Detect bottom of dashboard.

            const documentHeight =
                document.documentElement.scrollHeight;

            const isAtBottom =
                window.scrollY > 0
                && window.scrollY + window.innerHeight
                >= documentHeight - 20;


            // Dynamically select the last section.

            if (isAtBottom) {

                const lastSection =
                    navigation[navigation.length - 1];

                if (lastSection) {

                    currentSection = lastSection.id;
                }
            }

            setActiveSection(currentSection);
        };


        // Optimize scroll event handling.

        const handleScroll = () => {

            cancelAnimationFrame(frameId);

            frameId = requestAnimationFrame(
                updateActiveSection,
            );
        };


        // Initial section detection.

        updateActiveSection();


        // Register event listeners.

        window.addEventListener(
            "scroll",
            handleScroll,
            { passive: true },
        );

        window.addEventListener(
            "resize",
            handleScroll,
        );

        window.addEventListener(
            "hashchange",
            handleScroll,
        );


        // Cleanup event listeners.

        return () => {

            cancelAnimationFrame(frameId);

            window.removeEventListener(
                "scroll",
                handleScroll,
            );

            window.removeEventListener(
                "resize",
                handleScroll,
            );

            window.removeEventListener(
                "hashchange",
                handleScroll,
            );
        };

    }, []);


    // ======================================
    // ACTIVE SECTION LABEL
    // ======================================

    const activeLabel =
        navigation.find(
            (item) => item.id === activeSection,
        )?.label ?? "Overview";


    // ======================================
    // LAYOUT RENDER
    // ======================================

    return (

        <div className="min-h-screen bg-[#080e19] text-slate-200">


            {/* ==================================
                DESKTOP SIDEBAR
            ================================== */}

            <aside
                className="
                    fixed inset-y-0 left-0 z-40
                    hidden w-64 flex-col overflow-y-auto
                    border-r border-slate-800
                    bg-[#101827] lg:flex
                "
            >


                {/* BRAND */}

                <div className="border-b border-slate-800 px-5 py-7">

                    <div className="flex items-center gap-3">

                        <div
                            className="
                                shrink-0 rounded-xl border
                                border-cyan-500/20
                                bg-cyan-500/10 p-3
                            "
                        >

                            <Radar className="h-7 w-7 text-cyan-400"/>

                        </div>

                        <div className="min-w-0">

                            <p className="text-lg font-bold tracking-wider text-white">

                                NETRADAR

                            </p>

                            <p className="mt-1 text-[9px] tracking-widest text-slate-500">

                                NETWORK OBSERVABILITY

                            </p>

                        </div>

                    </div>

                </div>


                {/* ==================================
                    MAIN NAVIGATION
                ================================== */}

                <nav

                    aria-label="Main navigation"

                    className="flex-1 space-y-7 px-4 py-6"

                >

                    <div>

                        <p className="mb-3 px-3 text-[10px] font-semibold tracking-widest text-slate-500">

                            WORKSPACE

                        </p>

                        <div className="space-y-1.5">

                            {navigation.map((item) => {

                                const Icon = item.icon;

                                const isActive =
                                    activeSection === item.id;

                                return (

                                    <a

                                        key={item.id}

                                        href={`#${item.id}`}

                                        aria-current={
                                            isActive
                                                ? "location"
                                                : undefined
                                        }

                                        className={`
                                            relative flex items-center
                                            gap-3 rounded-xl border
                                            px-3 py-3 text-sm
                                            transition-colors duration-200
                                            focus-visible:outline-2
                                            focus-visible:outline-cyan-400
                                            ${isActive
                                                ? "border-cyan-500/20 bg-cyan-500/10 font-medium text-cyan-400"
                                                : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                                            }
                                        `}

                                    >

                                        <Icon className="h-5 w-5 shrink-0"/>

                                        <span className="min-w-0 flex-1">

                                            {item.label}

                                        </span>

                                        {isActive && (

                                            <ChevronRight
                                                className="
                                                    h-4 w-4 shrink-0
                                                    text-cyan-400
                                                "
                                            />

                                        )}

                                    </a>
                                );
                            })}

                        </div>

                    </div>


                    {/* ==================================
                        UPCOMING FEATURES
                    ================================== */}

                    <div>

                        <p className="mb-3 px-3 text-[10px] font-semibold tracking-widest text-slate-500">

                            UPCOMING FEATURES

                        </p>

                        <div className="space-y-1">

                            {upcoming.map((item) => {

                                const Icon = item.icon;

                                return (

                                    <div

                                        key={item.label}

                                        aria-disabled="true"

                                        title="Coming in a future development stage"

                                        className="
                                            flex cursor-not-allowed
                                            items-center gap-3
                                            rounded-xl px-3 py-3
                                            text-sm text-slate-600
                                        "

                                    >

                                        <Icon className="h-5 w-5 shrink-0"/>

                                        <span className="min-w-0 flex-1">

                                            {item.label}

                                        </span>

                                        <Lock className="h-3 w-3 shrink-0"/>

                                    </div>
                                );
                            })}

                        </div>

                    </div>

                </nav>


                {/* ==================================
                    SIDEBAR FOOTER
                ================================== */}

                <div className="border-t border-slate-800 p-4">

                    <div className="rounded-xl border border-slate-800 bg-[#080e19] p-4">

                        <div className="flex items-center gap-2">

                            <span className="h-2 w-2 rounded-full bg-cyan-400"/>

                            <span className="text-xs font-medium text-slate-300">

                                Local Workspace

                            </span>

                        </div>

                        <p className="mt-2 text-[11px] text-slate-500">

                            Personal Network Monitoring

                        </p>

                        <div className="mt-4 border-t border-slate-800 pt-3">

                            <p className="text-[10px] text-slate-500">

                                NETRADAR v{APP_VERSION}

                            </p>

                            <p className="mt-1 text-[10px] text-slate-600">

                                Under Development

                            </p>

                        </div>

                    </div>

                </div>

            </aside>


            {/* ==================================
                MOBILE HEADER
            ================================== */}

            <header
                className="
                    sticky top-0 z-40
                    border-b border-slate-800
                    bg-[#101827] lg:hidden
                "
            >

                <div className="flex items-center justify-between gap-3 px-4 py-4">

                    <div className="flex min-w-0 items-center gap-3">

                        <div className="shrink-0 rounded-lg bg-cyan-500/10 p-2">

                            <Radar className="h-6 w-6 text-cyan-400"/>

                        </div>

                        <div className="min-w-0">

                            <p className="font-bold tracking-wider text-white">

                                NETRADAR

                            </p>

                            <p className="text-[9px] tracking-wider text-slate-500">

                                NETWORK OBSERVABILITY

                            </p>

                        </div>

                    </div>

                    <span
                        className="
                            shrink-0 rounded-full border
                            border-cyan-500/20
                            bg-cyan-500/10 px-3 py-1
                            text-[10px] text-cyan-400
                        "
                    >

                        Local

                    </span>

                </div>


                {/* ==================================
                    MOBILE NAVIGATION
                ================================== */}

                <nav

                    aria-label="Mobile navigation"

                    className="flex gap-2 overflow-x-auto px-4 pb-3"

                >

                    {navigation.map((item) => {

                        const Icon = item.icon;

                        const isActive =
                            activeSection === item.id;

                        return (

                            <a

                                key={item.id}

                                href={`#${item.id}`}

                                aria-current={
                                    isActive
                                        ? "location"
                                        : undefined
                                }

                                className={`
                                    flex shrink-0 items-center
                                    gap-2 whitespace-nowrap
                                    rounded-lg border px-3 py-2
                                    text-xs transition-colors
                                    focus-visible:outline-2
                                    focus-visible:outline-cyan-400
                                    ${isActive
                                        ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-400"
                                        : "border-slate-800 text-slate-400 hover:text-slate-100"
                                    }
                                `}

                            >

                                <Icon className="h-4 w-4 shrink-0"/>

                                {item.label}

                            </a>
                        );
                    })}

                </nav>

            </header>


            {/* ==================================
                MAIN CONTENT
            ================================== */}

            <div className="min-w-0 lg:ml-64">

                <div
                    className="
                        mx-auto w-full max-w-[1920px]
                        px-4 py-5 sm:px-6 lg:px-8
                    "
                >


                    {/* BREADCRUMB */}

                    <div
                        className="
                            mb-5 flex flex-wrap items-center
                            gap-2 text-xs text-slate-500
                        "
                    >

                        <span>

                            Workspace

                        </span>

                        <ChevronRight className="h-3 w-3"/>

                        <span className="font-medium text-cyan-400">

                            {activeLabel}

                        </span>

                    </div>


                    {/* DASHBOARD CONTENT */}

                    {children}

                </div>

            </div>

        </div>
    );
}

export default DashboardLayout;