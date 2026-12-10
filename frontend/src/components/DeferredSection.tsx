import {
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";

import type { ReactNode } from "react";

import {
  LoaderCircle,
  Layers,
} from "lucide-react";


// ==========================================
// COMPONENT PROPS
// ==========================================

interface DeferredSectionProps {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
}


// ==========================================
// LOADING PLACEHOLDER
// ==========================================

function SectionPlaceholder({
  title,
  loading = false,
}: {
  title: string;
  loading?: boolean;
}) {
  return (
    <div
      role="status"
      className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-6"
    >
      {loading ? (
        <LoaderCircle
          size={28}
          className="animate-spin text-cyan-400"
        />
      ) : (
        <Layers
          size={28}
          className="text-slate-600"
        />
      )}

      <p className="font-medium text-slate-300">
        {title}
      </p>

      <p className="text-xs text-slate-500">
        {loading
          ? "Loading dashboard component..."
          : "Component will load when needed."}
      </p>
    </div>
  );
}


// ==========================================
// DEFERRED SECTION
// ==========================================

function DeferredSection({
  id,
  title,
  children,
  className = "",
}: DeferredSectionProps) {

  const sectionRef =
    useRef<HTMLElement>(null);

  const [mounted, setMounted] = useState(
    () =>
      typeof IntersectionObserver === "undefined"
      || (
        typeof window !== "undefined"
        && window.location.hash === `#${id}`
      ),
  );


  // ========================================
  // VIEWPORT AND NAVIGATION OBSERVER
  // ========================================

  useEffect(() => {

    if (mounted) return;

    const element = sectionRef.current;

    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {

        if (entry?.isIntersecting) {

          setMounted(true);

          observer.disconnect();
        }
      },
      {
        root: null,
        rootMargin: "200px 0px",
        threshold: 0,
      },
    );

    observer.observe(element);


    // Load immediately when selected
    // through sidebar navigation.

    function handleHashChange() {

      if (window.location.hash === `#${id}`) {

        setMounted(true);

        observer.disconnect();
      }
    }

    window.addEventListener(
      "hashchange",
      handleHashChange,
    );


    // Resource cleanup.

    return () => {

      observer.disconnect();

      window.removeEventListener(
        "hashchange",
        handleHashChange,
      );
    };

  }, [id, mounted]);


  // ========================================
  // RENDER
  // ========================================

  return (

    <section
      id={id}
      ref={sectionRef}
      className={`min-w-0 scroll-mt-36 lg:scroll-mt-6 ${className}`}
    >

      {mounted ? (

        <Suspense
          fallback={
            <SectionPlaceholder
              title={title}
              loading
            />
          }
        >
          {children}
        </Suspense>

      ) : (

        <SectionPlaceholder
          title={title}
        />

      )}

    </section>

  );
}

export default DeferredSection;
