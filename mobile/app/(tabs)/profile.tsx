import React, { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useAuth } from "../../src/lib/AuthContext";
import { session, saveApiUrl } from "../../src/lib/session";
import { api } from "../../src/lib/api";
import { appVersion } from "../../src/lib/config";
import { COLORS, FONTS } from "../../src/lib/theme";

export default function ProfileScreen() {
  const { user, logout, refresh } = useAuth();
  const [url, setUrl] = useState(session.base);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<null | { ok: boolean; text: string }>(null);

  const check = async () => {
    setChecking(true); setResult(null);
    try {
      const base = await saveApiUrl(url);
      const ok = await api.checkServer(base);
      setResult({ ok, text: ok ? "Сервер отвечает: " + base : "Сервер не отвечает. Проверьте адрес и что ПК в той же Wi-Fi сети." });
      if (ok) await refresh();
    } catch {
      setResult({ ok: false, text: "Не удалось сохранить адрес" });
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}><Text style={styles.logo}>Профиль</Text></View>
      <View style={styles.body}>
        {user ? (
          <View style={styles.block}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.email}>{user.email}</Text>
            <Pressable style={[styles.btn, styles.logout]} onPress={logout}><Text style={styles.btnText}>Выйти</Text></Pressable>
          </View>
        ) : (
          <View style={styles.block}>
            <Text style={styles.muted}>Вы не вошли. Закладки, лайки и комментарии доступны после входа.</Text>
            <Pressable style={styles.btn} onPress={() => router.push("/auth")}><Text style={styles.btnText}>Войти</Text></Pressable>
          </View>
        )}

        <View style={[styles.block, styles.card]}>
          <Text style={styles.sectionTitle}>Адрес сервера</Text>
          <Text style={styles.hint}>Введите IP вашего компьютера в локальной сети, например 192.168.1.110 (порт 8080 добавится автоматически), или полный адрес http://192.168.1.110:8080. Телефон и ПК должны быть в одной сети Wi-Fi.</Text>
          <TextInput
            style={styles.input}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.1.20:8080"
            placeholderTextColor={COLORS.text2}
          />
          <Pressable style={styles.btn} onPress={check} disabled={checking}>
            {checking ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}>Проверить</Text>}
          </Pressable>
          {result ? <Text style={[styles.result, { color: result.ok ? COLORS.science : COLORS.error }]}>{result.text}</Text> : null}
          <Text style={styles.version}>Версия {appVersion()} · {Platform.OS}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.page },
  header: { paddingHorizontal: 16, paddingTop: 8 },
  logo: { fontFamily: FONTS.headBlack, fontSize: 30, color: COLORS.text },
  body: { padding: 16, gap: 24 },
  block: { gap: 12 },
  card: { backgroundColor: COLORS.surface, padding: 16 },
  name: { fontFamily: FONTS.bodyBold, fontSize: 20, color: COLORS.text },
  email: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.text2 },
  muted: { fontFamily: FONTS.body, fontSize: 15, color: COLORS.text2 },
  sectionTitle: { fontFamily: FONTS.headExtra, fontSize: 22, color: COLORS.text },
  hint: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.text2 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#C9CFD3", paddingHorizontal: 12, height: 44, fontFamily: FONTS.body, fontSize: 15, color: COLORS.text },
  btn: { backgroundColor: COLORS.text, alignItems: "center", justifyContent: "center", paddingVertical: 12 },
  logout: { alignSelf: "flex-start", paddingHorizontal: 22 },
  btnText: { color: "#fff", fontFamily: FONTS.bodySemi, fontSize: 15 },
  result: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 18 },
  version: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.text2, marginTop: 8 },
});
