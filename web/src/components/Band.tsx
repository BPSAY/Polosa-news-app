import React from "react";
import type { Article } from "../types";
import Lead from "./Lead";
import Card from "./Card";

interface Props {
  articles: Article[];
  index: number;
  singleTopic: boolean;
  onOpen: (a: Article) => void;
}

// Pick the lead: highest heat, then one with a picture, then the newest.
function pickLead(articles: Article[]): Article {
  const sorted = [...articles].sort((a, b) => {
    if (b.heat !== a.heat) return b.heat - a.heat;
    const pa = a.image_url ? 1 : 0;
    const pb = b.image_url ? 1 : 0;
    if (pb !== pa) return pb - pa;
    return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
  });
  return sorted[0];
}

export default function Band({ articles, index, singleTopic, onOpen }: Props) {
  if (articles.length === 0) return null;
  const lead = pickLead(articles);
  const rest = articles.filter((a) => a.id !== lead.id);
  const reverse = index % 2 === 1;
  return (
    <section className={"band" + (reverse ? " band-reverse" : "")}>
      <div className="band-lead">
        <Lead article={lead} singleTopic={singleTopic} onOpen={onOpen} />
      </div>
      <div className="band-cards">
        {rest.map((a) => (
          <Card key={a.id} article={a} singleTopic={singleTopic} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}
