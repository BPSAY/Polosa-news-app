import React from "react";
import { TOPICS } from "../util";

interface Props {
  active: string;
  onSelect: (t: string) => void;
}

export default function TopicStrip({ active, onSelect }: Props) {
  return (
    <div className="topic-strip-wrap">
      <div className="topic-strip" role="tablist" aria-label="Темы">
        {TOPICS.map((t) => {
          const selected = active === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={selected}
              className={"topic-seg" + (selected ? " selected" : "")}
              style={{ background: t.bg, color: t.fg }}
              onClick={() => onSelect(t.key)}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
