import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, FlatList, RefreshControl, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import type { Article, TrendingItem } from "../../src/lib/types";
import { api, ApiError } from "../../src/lib/api";
import { session } from "../../src/lib/session";
import { COLORS, FONTS } from "../../src/lib/theme";
import TopicStrip from "../../src/components/TopicStrip";
import Band from "../../src/components/Band";
import Trending from "../../src/components/Trending";
import { Loading, ErrorState } from "../../src/components/States";

const PAGE = 30;

export default function FeedScreen() {
  const [topic, setTopic] = useState("");
  const [items, setItems] = useState<Article[]>([]);
  const [trending, setTrending] = useState<TrendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const cursor = useRef("");
  const hasMore = useRef(false);
  const reqSeq = useRef(0);

  const load = useCallback(async (t: string, replace: boolean) => {
    const seq = ++reqSeq.current;
    if (replace) { setLoading(true); setError(null); }
    try {
      const r = await api.feed(t, replace ? "" : cursor.current);
      if (seq !== reqSeq.current) return;
      cursor.current = r.next_cursor || "";
      hasMore.current = !!r.next_cursor;
      setDemo(r.items.some((a) => a.demo));
      setItems((prev) => (replace ? r.items : [...prev, ...r.items]));
    } catch (e) {
      if (seq !== reqSeq.current) return;
      setError(e instanceof ApiError ? e.message : "Не удалось загрузить ленту");
    } finally {
      if (seq === reqSeq.current) { setLoading(false); setMore(false); setRefreshing(false); }
    }
  }, []);

  const loadTrending = useCallback(async () => {
    try { const r = await api.trending(); setTrending(r.items); } catch { setTrending([]); }
  }, []);

  useEffect(() => { load(topic, true); loadTrending(); }, [topic, load, loadTrending]);

  useFocusEffect(useCallback(() => {
    // refresh bookmarks/likes state when returning from an article
    let alive = true;
    (async () => {
      try {
        const r = await api.feed(topic, "");
        if (!alive) return;
        cursor.current = r.next_cursor || "";
        hasMore.current = !!r.next_cursor;
        setDemo(r.items.some((a) => a.demo));
        setItems(r.items);
      } catch { /* keep old items */ }
    })();
    return () => { alive = false; };
  }, [topic]));

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load(topic, true).then(loadTrending);
  }, [topic, load, loadTrending]);

  const onLoadMore = useCallback(() => {
    if (more || !hasMore.current || loading) return;
    setMore(true);
    load(topic, false);
  }, [more, loading, topic, load]);

  const openArticle = useCallback((a: Article) => { router.push("/article/" + a.id); }, []);

  const header = (
    <View>
      <View style={styles.logoRow}><Text style={styles.logo}>Полоса</Text></View>
      {demo ? <View style={styles.demoBox}><Text style={styles.demoText}>Нет связи с источниками, показаны демо-новости</Text></View> : null}
      <Trending items={trending} onOpen={openArticle} />
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <TopicStrip active={topic || "all"} onSelect={setTopic} />
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState message={error} onRetry={() => load(topic, true)} />
      ) : (
        <FlatList
          data={chunked(items)}
          keyExtractor={(k) => "b" + k[0].id}
          renderItem={({ item }) => <Band articles={item} singleTopic={!!topic} onOpen={openArticle} />}
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.empty}>Новостей пока нет.</Text>}
          ListFooterComponent={hasMore.current ? <Text style={styles.footerNote}>{""}</Text> : undefined}
          onEndReached={onLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.text} />}
          contentContainerStyle={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

function chunked(items: Article[]): Article[][] {
  const out: Article[][] = [];
  for (let i = 0; i < items.length; i += 5) out.push(items.slice(i, i + 5));
  return out;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.page },
  logoRow: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  logo: { fontFamily: FONTS.headBlack, fontSize: 30, color: COLORS.text },
  demoBox: { backgroundColor: COLORS.surface, borderLeftWidth: 4, borderLeftColor: COLORS.sport, paddingHorizontal: 12, paddingVertical: 10, marginHorizontal: 16, marginBottom: 12 },
  demoText: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.text },
  list: { paddingBottom: 32, paddingHorizontal: 16 },
  empty: { textAlign: "center", marginTop: 40, fontFamily: FONTS.body, color: COLORS.text2 },
  footerNote: { height: 20 },
});
