import React from "react";
import { View } from "react-native";
import type { Article } from "../lib/types";
import { Lead, Card } from "./Cards";

function pickLead(articles: Article[]): Article {
  const sorted = [...articles].sort((a, b) => {
    if (b.heat !== a.heat) return b.heat - a.heat;
    const pa = a.image_url ? 1 : 0, pb = b.image_url ? 1 : 0;
    if (pb !== pa) return pb - pa;
    return new Date(b.published_at).getTime() - new Date(a.published_at).getTime();
  });
  return sorted[0];
}

export default function Band({ articles, singleTopic, onOpen }: { articles: Article[]; singleTopic: boolean; onOpen: (a: Article) => void }) {
  if (articles.length === 0) return null;
  const lead = pickLead(articles);
  const rest = articles.filter((a) => a.id !== lead.id);
  return (
    <View>
      <Lead article={lead} singleTopic={singleTopic} onOpen={onOpen} />
      {rest.map((a) => <Card key={a.id} article={a} singleTopic={singleTopic} onOpen={onOpen} />)}
    </View>
  );
}
