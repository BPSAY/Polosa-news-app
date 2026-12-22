import React from "react";
import { ScrollView, Text, Pressable, StyleSheet } from "react-native";
import { TOPICS } from "../lib/util";
import { FONTS } from "../lib/theme";

export default function TopicStrip({ active, onSelect }: { active: string; onSelect: (t: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.wrap} contentContainerStyle={styles.row}>
      {TOPICS.map((t) => {
        const selected = active === t.key;
        return (
          <Pressable key={t.key} onPress={() => onSelect(t.key)} accessibilityRole="tab" accessibilityState={{ selected }}
            style={[styles.seg, { backgroundColor: t.bg }, selected && styles.selected]}>
            <Text style={[styles.label, { color: t.fg }]} numberOfLines={1}>{t.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 0, backgroundColor: "#fff" },
  row: { flexDirection: "row" },
  seg: { height: 44, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", borderRightWidth: 2, borderRightColor: "#fff" },
  selected: { height: 56 },
  label: { fontFamily: FONTS.headExtra, fontSize: 19 },
});
