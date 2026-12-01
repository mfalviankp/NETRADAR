import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

interface VisibleChartProps {
  children: ReactNode;
  className?: string;
}

function VisibleChart({
  children,
  className = "h-64 w-full",
}: VisibleChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === "undefined"
  );

  useEffect(() => {
    const element = containerRef.current;

    if (!element) return;

    if (typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: "120px 0px",
        threshold: 0,
      }
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`min-w-0 ${className}`}
    >
      {isVisible ? (
        children
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-slate-500">
          Chart visualization paused
        </div>
      )}
    </div>
  );
}

export default VisibleChart;
