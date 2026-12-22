import React, { useCallback, useState } from "react";
import { View, Text, Pressable, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import type { Article } from "../../src/lib/types";
import { api } from "../../src/lib/api";
import { useAuth } from "../../src/lib/AuthContext";
import { COLORS, FONTS } from "../../src/lib/theme";
import { Card } from "../../src/components/Cards";
import { Loading, EmptyState } from "../../src/components/States";

export default function BookmarksScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try { const r = await api.bookmarks(); setItems(r.items); } catch { setItems([]); } finally { setLoading(false); }
  }, [user]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openArticle = useCallback((a: Article) => { router.push("/article/" + a.id); }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}><Text style={styles.logo}>Закладки</Text></View>
      {!user ? (
        <EmptyState message="Войдите, чтобы видеть закладки." actionLabel="Войти" onAction={() => router.push("/auth")} />
      ) : loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState message="Пока нет закладок. Сохраняйте интересные новости." />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(a) => String(a.id)}
          renderItem={({ item }) => <View style={styles.rowWrap}><Card article={item} singleTopic onOpen={openArticle} /></View>}
          contentContainerStyle={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.page },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  logo: { fontFamily: FONTS.headBlack, fontSize: 30, color: COLORS.text },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  rowWrap: { paddingVertical: 4 },
});
