import React from "react";

export function BandSkeleton() {
  return (
    <section className="band">
      <div className="band-lead">
        <div className="lead skeleton"><div className="sk-media" /><div className="sk-line w80" /><div className="sk-line w95" /><div className="sk-line w60" /></div>
      </div>
      <div className="band-cards">
        {[0, 1, 2, 3].map((i) => (
          <div className="card skeleton" key={i}><div className="sk-media small" /><div className="sk-line w90" /><div className="sk-line w50" /></div>
        ))}
      </div>
    </section>
  );
}
