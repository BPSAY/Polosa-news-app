import React from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { COLORS, FONTS } from "../lib/theme";

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={COLORS.text} />
      {label ? <Text style={styles.muted}>{label}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.msg}>{message}</Text>
      {onRetry ? <Pressable style={styles.btn} onPress={onRetry}><Text style={styles.btnText}>Повторить</Text></Pressable> : null}
    </View>
  );
}

export function EmptyState({ message, actionLabel, onAction }: { message: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.msg}>{message}</Text>
      {actionLabel && onAction ? <Pressable style={styles.btn} onPress={onAction}><Text style={styles.btnText}>{actionLabel}</Text></Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { paddingVertical: 60, paddingHorizontal: 24, alignItems: "center", gap: 16 },
  msg: { fontFamily: FONTS.body, fontSize: 16, color: COLORS.text2, textAlign: "center" },
  muted: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.text2, marginTop: 8 },
  btn: { backgroundColor: COLORS.text, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 0 },
  btnText: { color: "#fff", fontFamily: FONTS.bodySemi, fontSize: 15 },
});
