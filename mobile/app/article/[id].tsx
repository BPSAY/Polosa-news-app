import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Image, TextInput, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { Article, Comment } from "../../src/lib/types";
import { api, ApiError } from "../../src/lib/api";
import { useAuth } from "../../src/lib/AuthContext";
import { setPending } from "../../src/lib/pending";
import { topicMeta, relativeTime, fullDate, plural } from "../../src/lib/util";
import { COLORS, FONTS } from "../../src/lib/theme";
import { Loading, ErrorState } from "../../src/components/States";

export default function ArticleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const articleId = parseInt(String(id), 10);
  const { user } = useAuth();
  const [article, setArticle] = useState<Article | null>(null);
  const [similar, setSimilar] = useState<Article[]>([]);
  const [similarHidden, setSimilarHidden] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [commentErr, setCommentErr] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [noPic, setNoPic] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const a = await api.article(articleId);
      setArticle(a);
      const cs = await api.comments(articleId).catch(() => ({ items: [] as Comment[] }));
      setComments(cs.items);
      try { setSimilar((await api.similar(articleId)).items); } catch { setSimilar([]); setSimilarHidden(true); }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось загрузить статью");
    } finally {
      setLoading(false);
    }
  }, [articleId]);

  useEffect(() => { load(); }, [load]);

  const toggleLike = () => {
    if (!article) return;
    if (!user) { setPending(() => toggleLikeRef.current()); router.push("/auth"); return; }
    const on = !article.liked;
    setArticle({ ...article, liked: on, likes: article.likes + (on ? 1 : -1) });
    api.like(article.id, on).then((r) => setArticle((p) => (p ? { ...p, liked: r.liked, likes: r.likes } : p))).catch(() => {});
  };
  const toggleLikeRef = React.useRef(toggleLike);
  toggleLikeRef.current = toggleLike;

  const toggleBookmark = () => {
    if (!article) return;
    if (!user) { setPending(() => toggleBookmarkRef.current()); router.push("/auth"); return; }
    const on = !article.bookmarked;
    setArticle({ ...article, bookmarked: on });
    api.bookmark(article.id, on).then((r) => setArticle((p) => (p ? { ...p, bookmarked: r.bookmarked } : p))).catch(() => {});
  };
  const toggleBookmarkRef = React.useRef(toggleBookmark);
  toggleBookmarkRef.current = toggleBookmark;

  const submitComment = async () => {
    if (!article) return;
    const text = commentText.trim();
    if (!text) { setCommentErr("Введите текст комментария"); return; }
    if (!user) {
      setPending(() => submitCommentRef.current());
      router.push("/auth");
      return;
    }
    setPosting(true); setCommentErr(null);
    try {
      const c = await api.addComment(article.id, text);
      setComments((prev) => [...prev, c]);
      setCommentText("");
      setArticle((p) => (p ? { ...p, comments: p.comments + 1 } : p));
    } catch (e) {
      setCommentErr(e instanceof ApiError ? e.message : "Не удалось отправить");
    } finally {
      setPosting(false);
    }
  };
  const submitCommentRef = React.useRef(submitComment);
  submitCommentRef.current = submitComment;

  const openSource = async () => {
    if (!article) return;
    try { await WebBrowser.openBrowserAsync(article.url); } catch { /* ignore */ }
  };

  if (loading) return <View style={styles.flex}><Loading /></View>;
  if (error || !article) return <View style={styles.flex}><ErrorState message={error || "Статья не найдена"} onRetry={load} /></View>;

  const meta = topicMeta(article.topic);

  return (
    <SafeAreaView style={styles.flex} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content}>
        {article.image_url && !noPic ? (
          <Image source={{ uri: article.image_url }} style={styles.image} resizeMode="cover" onError={() => setNoPic(true)} />
        ) : null}
        <Text style={[styles.tag, { backgroundColor: meta.bg, color: meta.fg }]}>{meta.label}</Text>
        <Text style={styles.title}>{article.title}</Text>
        <Text style={styles.meta}>{article.source} · {fullDate(article.published_at)}</Text>
        {article.summary ? <Text style={styles.summary}>{article.summary}</Text> : null}

        <Pressable style={styles.primary} onPress={openSource}>
          <Text style={styles.primaryText}>Читать на {article.source}</Text>
        </Pressable>

        <View style={styles.actions}>
          <Pressable style={[styles.action, article.liked && styles.actionActive]} onPress={toggleLike}>
            <Text style={[styles.actionText, article.liked && styles.actionTextActive]}>♥ {article.likes}</Text>
          </Pressable>
          <Pressable style={[styles.action, article.bookmarked && styles.actionActive]} onPress={toggleBookmark}>
            <Text style={[styles.actionText, article.bookmarked && styles.actionTextActive]}>{article.bookmarked ? "В закладках" : "В закладки"}</Text>
          </Pressable>
        </View>

        {!similarHidden && similar.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Похожие новости</Text>
            {similar.map((s) => (
              <Pressable key={s.id} style={styles.similarItem} onPress={() => router.push("/article/" + s.id)}>
                <Text style={styles.similarMeta}>{s.source} · {relativeTime(s.published_at)}</Text>
                <Text style={styles.similarTitle}>{s.title}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Комментарии {comments.length > 0 ? "(" + comments.length + ")" : ""}</Text>
          {comments.length === 0 ? <Text style={styles.muted}>Комментариев пока нет.</Text> : null}
          {comments.map((c) => (
            <View key={c.id} style={styles.comment}>
              <Text style={styles.commentHead}>{c.author} · {relativeTime(c.created_at)}</Text>
              <Text style={styles.commentText}>{c.text}</Text>
            </View>
          ))}
          <TextInput
            style={styles.commentInput}
            placeholder={user ? "Написать комментарий…" : "Войдите, чтобы оставить комментарий"}
            value={commentText}
            onChangeText={setCommentText}
            multiline
            placeholderTextColor={COLORS.text2}
          />
          {commentErr ? <Text style={styles.fieldErr}>{commentErr}</Text> : null}
          <Pressable style={styles.primary} onPress={submitComment} disabled={posting}>
            <Text style={styles.primaryText}>{posting ? "Отправка…" : "Отправить"}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.page },
  content: { padding: 16, paddingBottom: 60 },
  image: { width: "100%", aspectRatio: 16 / 9, marginBottom: 14, backgroundColor: COLORS.surface },
  tag: { alignSelf: "flex-start", fontFamily: FONTS.headExtra, fontSize: 13, textTransform: "uppercase", paddingHorizontal: 8, paddingVertical: 3, letterSpacing: 0.4, marginBottom: 8 },
  title: { fontFamily: FONTS.headBlack, fontSize: 34, lineHeight: 35, color: COLORS.text, marginBottom: 10 },
  meta: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.text2, marginBottom: 14 },
  summary: { fontFamily: FONTS.body, fontSize: 17, lineHeight: 26, color: COLORS.text, marginBottom: 16 },
  primary: { backgroundColor: COLORS.text, paddingVertical: 13, alignItems: "center", marginBottom: 16 },
  primaryText: { color: "#fff", fontFamily: FONTS.bodySemi, fontSize: 16 },
  actions: { flexDirection: "row", gap: 12, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  action: { backgroundColor: COLORS.surface, paddingVertical: 10, paddingHorizontal: 16 },
  actionActive: { backgroundColor: COLORS.tech },
  actionText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.text },
  actionTextActive: { color: "#fff" },
  section: { marginTop: 22 },
  sectionTitle: { fontFamily: FONTS.headBlack, fontSize: 24, color: COLORS.text, marginBottom: 10 },
  similarItem: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  similarMeta: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.text2, marginBottom: 2 },
  similarTitle: { fontFamily: FONTS.headExtra, fontSize: 21, lineHeight: 22, color: COLORS.text },
  muted: { fontFamily: FONTS.body, fontSize: 15, color: COLORS.text2 },
  comment: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  commentHead: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.text2, marginBottom: 3 },
  commentText: { fontFamily: FONTS.body, fontSize: 15, color: COLORS.text, lineHeight: 21 },
  commentInput: { borderWidth: 1, borderColor: "#C9CFD3", padding: 10, fontFamily: FONTS.body, fontSize: 15, color: COLORS.text, marginTop: 12, minHeight: 66, textAlignVertical: "top" },
  fieldErr: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.error, marginTop: 4 },
});
