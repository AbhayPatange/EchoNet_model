import React from "react";

export const layers = ["Input", "Stem", "Layer 1", "Layer 2", "Layer 3", "Layer 4", "LVEF"];

export function Network({
  frames = [],
  selected,
  onSelect,
  rotation = 0,
  zoom = 1,
}: {
  frames?: string[];
  selected?: number;
  onSelect?: (i: number) => void;
  rotation?: number;
  zoom?: number;
}) {
  const interactive = !!onSelect;
  return (
    <div className="pathway" style={{ perspective: 1300 }}>
      <div className="net-world" style={{ transform: "scale(" + zoom + ") rotateY(" + rotation + "deg)" }}>
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
          {Array.from({ length: 42 }, (_, i) => (
            <path
              key={i}
              d={
                "M80 " +
                (60 + i * 4) +
                " Q280 " +
                i * 8 +
                " 500 " +
                (150 + 100 * Math.sin(i * 20)) +
                " T940 " +
                (120 + i * 1.5)
              }
              style={{ animationDelay: -i * 0.13 + "s" }}
            />
          ))}
        </svg>
        {layers.map((name, i) => {
          const inner = (
            <>
              <span
                className="volume"
                style={{ height: (interactive ? 78 - i * 8 : 70 - Math.abs(i - 3) * 9) + "%" }}
              >
                {i === 6 ? (
                  <i className={interactive ? "net-output" : "net-heart"} />
                ) : (
                  Array.from({ length: i ? 4 : 6 }, (_, j) => (
                    <i
                      key={j}
                      style={{
                        transform: "translateZ(" + j * (i ? 6 : 15) + "px)",
                        animationDelay: -i * 0.29 - j * 0.14 + "s",
                      }}
                    >
                      {!i && <img alt="" src={frames[j * 5] || "/thumb_original_frame.png"} />}
                    </i>
                  ))
                )}
              </span>
              <small>
                {interactive ? name : ["32 frames", "", "", "R3D-18", "", "", "LVEF prediction"][i]}
              </small>
            </>
          );
          return interactive ? (
            <button key={name} aria-pressed={i === selected} onClick={() => onSelect(i)}>
              {inner}
            </button>
          ) : (
            <div key={name}>{inner}</div>
          );
        })}
      </div>
    </div>
  );
}
