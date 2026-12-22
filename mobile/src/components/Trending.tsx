import React from "react";
import { ScrollView, View, Text, Pressable, StyleSheet } from "react-native";
import type { TrendingItem } from "../lib/types";
import { topicMeta, sourcesLabel, likesLabel, plural, relativeTime } from "../lib/util";
import { COLORS, FONTS } from "../lib/theme";

function reason(it: TrendingItem): string {
  const a = it.article;
  if (it.sources && it.sources.length > 1) return sourcesLabel(it.sources.length);
  if (a.likes > 0) return likesLabel(a.likes);
  if (a.comments > 0) return a.comments + " " + plural(a.comments, ["комментарий", "комментария", "комментариев"]);
  return relativeTime(a.published_at);
}

export default function Trending({ items, onOpen }: { items: TrendingItem[]; onOpen: (a: any) => void }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>В тренде</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map((it) => {
          const meta = topicMeta(it.article.topic);
          return (
            <Pressable key={it.article.id} style={styles.item} onPress={() => onOpen(it.article)}>
              <Text style={[styles.tag, { backgroundColor: meta.bg, color: meta.fg }]}>{meta.label}</Text>
              <Text style={styles.headline} numberOfLines={4}>{it.article.title}</Text>
              <Text style={styles.reason}>{reason(it)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: COLORS.surface, paddingVertical: 18, marginBottom: 20 },
  title: { fontFamily: FONTS.headBlack, fontSize: 26, paddingHorizontal: 16, marginBottom: 12 },
  row: { paddingHorizontal: 16, gap: 16 },
  item: { width: 220 },
  tag: { alignSelf: "flex-start", fontFamily: FONTS.headExtra, fontSize: 12, textTransform: "uppercase", paddingHorizontal: 7, paddingVertical: 2, letterSpacing: 0.4, marginBottom: 6 },
  headline: { fontFamily: FONTS.headExtra, fontSize: 21, lineHeight: 22 },
  reason: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.text2, marginTop: 6 },
});
