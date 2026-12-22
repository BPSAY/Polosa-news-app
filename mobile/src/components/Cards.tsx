import React, { useState } from "react";
import { View, Text, Image, Pressable, StyleSheet } from "react-native";
import type { Article } from "../lib/types";
import { topicMeta, relativeTime } from "../lib/util";
import { COLORS, FONTS } from "../lib/theme";

function usePic(a: Article) {
  const [noPic, setNoPic] = useState(!a.image_url);
  return { noPic, setNoPic };
}

export function Lead({ article, singleTopic, onOpen }: { article: Article; singleTopic: boolean; onOpen: (a: Article) => void }) {
  const meta = topicMeta(article.topic);
  const { noPic, setNoPic } = usePic(article);
  return (
    <Pressable onPress={() => onOpen(article)} style={[styles.lead, { backgroundColor: meta.bg }]}>
      {!noPic && article.image_url ? (
        <Image source={{ uri: article.image_url }} style={styles.leadImg} resizeMode="cover" onError={() => setNoPic(true)} />
      ) : null}
      <View style={styles.leadBody}>
        {!singleTopic ? <Text style={[styles.leadTopic, { color: meta.fg }]}>{meta.label}</Text> : null}
        <Text style={[styles.leadTitle, noPic && styles.leadTitleNoPic, { color: meta.fg }]}>{article.title}</Text>
        {article.summary ? <Text style={[styles.leadSummary, { color: meta.fg }]} numberOfLines={3}>{article.summary}</Text> : null}
        <Text style={[styles.meta, { color: meta.fg }]}>{article.source} · {relativeTime(article.published_at)}</Text>
      </View>
    </Pressable>
  );
}

export function Card({ article, singleTopic, onOpen }: { article: Article; singleTopic: boolean; onOpen: (a: Article) => void }) {
  const meta = topicMeta(article.topic);
  const { noPic, setNoPic } = usePic(article);
  return (
    <Pressable onPress={() => onOpen(article)} style={styles.card}>
      <View style={styles.cardBody}>
        {!singleTopic ? <Text style={[styles.tag, { backgroundColor: meta.bg, color: meta.fg }]}>{meta.label}</Text> : null}
        <Text style={[styles.cardTitle, noPic && styles.cardTitleNoPic]}>{article.title}</Text>
        {noPic && article.summary ? <Text style={styles.cardSummary} numberOfLines={3}>{article.summary}</Text> : null}
        <Text style={styles.metaSmall}>{article.source} · {relativeTime(article.published_at)}</Text>
      </View>
      {!noPic && article.image_url ? (
        <Image source={{ uri: article.image_url }} style={styles.cardImg} resizeMode="cover" onError={() => setNoPic(true)} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lead: { marginBottom: 20 },
  leadImg: { width: "100%", aspectRatio: 16 / 9 },
  leadBody: { padding: 16 },
  leadTopic: { fontFamily: FONTS.headExtra, fontSize: 15, textTransform: "uppercase", letterSpacing: 0.5 },
  leadTitle: { fontFamily: FONTS.headBlack, fontSize: 34, lineHeight: 35, marginTop: 6, marginBottom: 8 },
  leadTitleNoPic: { fontSize: 42, lineHeight: 43 },
  leadSummary: { fontFamily: FONTS.body, fontSize: 15, lineHeight: 22, marginBottom: 8 },
  meta: { fontFamily: FONTS.body, fontSize: 13, opacity: 0.95 },
  card: { flexDirection: "row-reverse", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  cardBody: { flex: 1 },
  cardImg: { width: 112, height: 112, backgroundColor: COLORS.surface },
  tag: { alignSelf: "flex-start", fontFamily: FONTS.headExtra, fontSize: 12, textTransform: "uppercase", paddingHorizontal: 7, paddingVertical: 2, letterSpacing: 0.4, marginBottom: 6 },
  cardTitle: { fontFamily: FONTS.headExtra, fontSize: 23, lineHeight: 24 },
  cardTitleNoPic: { fontSize: 30, lineHeight: 31 },
  cardSummary: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.text2, marginTop: 6 },
  metaSmall: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.text2, marginTop: 6 },
});
