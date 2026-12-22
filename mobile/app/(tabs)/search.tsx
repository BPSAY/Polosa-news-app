import React, { useCallback, useState } from "react";
import { View, Text, TextInput, Pressable, FlatList, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import type { Article } from "../../src/lib/types";
import { api, ApiError } from "../../src/lib/api";
import { COLORS, FONTS } from "../../src/lib/theme";
import TopicStrip from "../../src/components/TopicStrip";
import { Card } from "../../src/components/Cards";
import { Loading } from "../../src/components/States";

export default function SearchScreen() {
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState("");
  const [items, setItems] = useState<Article[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doSearch = useCallback(async (term: string) => {
    const query = term.trim();
    if (!query) { setItems([]); setSearched(false); setError(null); return; }
    setLoading(true); setError(null); setSearched(true);
    try {
      const r = await api.search(query, topic);
      setItems(r.items);
    } catch (e) {
      setItems([]);
      if (e instanceof ApiError && e.code === "engine_unavailable") {
        setError("Поиск временно недоступен. Лента работает как обычно.");
      } else {
        setError(e instanceof ApiError ? e.message : "Ошибка поиска");
      }
    } finally {
      setLoading(false);
    }
  }, [topic]);

  const openArticle = useCallback((a: Article) => { router.push("/article/" + a.id); }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}><Text style={styles.logo}>Поиск</Text></View>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          placeholder="Что найти?"
          value={q}
          onChangeText={setQ}
          onSubmitEditing={() => doSearch(q)}
          returnKeyType="search"
          autoCorrect={false}
          placeholderTextColor={COLORS.text2}
        />
        <Pressable style={styles.btn} onPress={() => doSearch(q)}><Text style={styles.btnText}>Найти</Text></Pressable>
      </View>
      <TopicStrip active={topic || "all"} onSelect={(t) => { setTopic(t === "all" ? "" : t); }} />
      {loading ? (
        <Loading />
      ) : error ? (
        <View style={styles.center}><Text style={styles.msg}>{error}</Text></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(a) => String(a.id)}
          renderItem={({ item }) => (
            <View style={styles.rowWrap}><Card article={item} singleTopic={!!topic} onOpen={openArticle} /></View>
          )}
          ListEmptyComponent={
            searched ? <Text style={styles.empty}>Ничего не найдено. Попробуйте другой запрос.</Text>
              : <Text style={styles.empty}>Введите запрос, чтобы найти новости.</Text>
          }
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.page },
  header: { paddingHorizontal: 16, paddingTop: 8 },
  logo: { fontFamily: FONTS.headBlack, fontSize: 30, color: COLORS.text },
  searchRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  input: { flex: 1, backgroundColor: COLORS.surface, paddingHorizontal: 14, height: 44, fontFamily: FONTS.body, fontSize: 15, color: COLORS.text },
  btn: { backgroundColor: COLORS.text, paddingHorizontal: 18, justifyContent: "center" },
  btnText: { color: "#fff", fontFamily: FONTS.bodySemi, fontSize: 15 },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  rowWrap: { paddingVertical: 4 },
  empty: { textAlign: "center", marginTop: 40, fontFamily: FONTS.body, color: COLORS.text2, paddingHorizontal: 24 },
  center: { padding: 40, alignItems: "center" },
  msg: { fontFamily: FONTS.body, fontSize: 16, color: COLORS.text2, textAlign: "center" },
});
