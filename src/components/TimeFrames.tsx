import { useRef, type KeyboardEvent } from "react";
import type { TimeFrameId } from "@/lib/constants";
import { TIME_FRAMES } from "@/lib/constants";

export interface TimeFramesProps {
  activeTf: TimeFrameId;
  onChange: (tf: TimeFrameId) => void;
  className?: string;
}

const timeFrameList = Object.values(TIME_FRAMES);

/**
 * Timeframe selector component
 */
export default function TimeFrames({
  activeTf,
  onChange,
  className = "",
}: TimeFramesProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % timeFrameList.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + timeFrameList.length) % timeFrameList.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = timeFrameList.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    onChange(timeFrameList[nextIndex].id);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Chart timeframe"
      className={`flex w-full items-center justify-center gap-1 rounded-lg bg-slate-100 p-1 ${className}`}
    >
      {timeFrameList.map(({ id, name, longName }, index) => {
        const isActive = id === activeTf;
        return (
          <button
            key={id}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls="portfolio-chart-panel"
            tabIndex={isActive ? 0 : -1}
            title={longName}
            data-timeframe={id}
            onClick={() => onChange(id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`flex-1 rounded-md px-2 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              isActive
                ? "bg-white text-blue-600 shadow-sm"
                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
