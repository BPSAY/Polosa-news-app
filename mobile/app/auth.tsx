import React, { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Stack } from "expo-router";
import { useAuth } from "../src/lib/AuthContext";
import { takePending } from "../src/lib/pending";
import { COLORS, FONTS } from "../src/lib/theme";
import { ApiError } from "../src/lib/api";

export default function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true); setFields({}); setGeneral(null);
    try {
      if (mode === "login") await login(email, password);
      else await register(name, email, password);
      const p = takePending();
      router.back();
      if (p) setTimeout(p, 60);
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.fields) setFields(e.fields); else setGeneral(e.message);
      } else setGeneral("Не удалось выполнить запрос");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ presentation: "modal" }} />
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{mode === "login" ? "Вход" : "Регистрация"}</Text>
          {mode === "register" ? (
            <View style={styles.field}>
              <Text style={styles.label}>Имя</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} autoCapitalize="words" placeholderTextColor={COLORS.text2} />
              {fields.name ? <Text style={styles.fieldErr}>{fields.name}</Text> : null}
            </View>
          ) : null}
          <View style={styles.field}>
            <Text style={styles.label}>E-mail</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholderTextColor={COLORS.text2} />
            {fields.email ? <Text style={styles.fieldErr}>{fields.email}</Text> : null}
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Пароль</Text>
            <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholderTextColor={COLORS.text2} />
            {fields.password ? <Text style={styles.fieldErr}>{fields.password}</Text> : null}
          </View>
          {general ? <Text style={styles.generalErr}>{general}</Text> : null}
          <Pressable style={styles.btn} onPress={submit} disabled={busy}>
            <Text style={styles.btnText}>{busy ? "Подождите…" : mode === "login" ? "Войти" : "Зарегистрироваться"}</Text>
          </Pressable>
          <Pressable onPress={() => { setMode(mode === "login" ? "register" : "login"); setFields({}); setGeneral(null); }}>
            <Text style={styles.switch}>{mode === "login" ? "Нет аккаунта? Зарегистрируйтесь" : "Уже есть аккаунт? Войдите"}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.page },
  safe: { flex: 1 },
  body: { padding: 24, gap: 16 },
  title: { fontFamily: FONTS.headBlack, fontSize: 34, color: COLORS.text, marginBottom: 8 },
  field: { gap: 6 },
  label: { fontFamily: FONTS.bodySemi, fontSize: 14, color: COLORS.text },
  input: { borderWidth: 1, borderColor: "#C9CFD3", paddingHorizontal: 12, height: 46, fontFamily: FONTS.body, fontSize: 15, color: COLORS.text, backgroundColor: "#fff" },
  fieldErr: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.error },
  generalErr: { backgroundColor: "#FDECEC", color: COLORS.error, padding: 10, fontFamily: FONTS.body, fontSize: 14 },
  btn: { backgroundColor: COLORS.text, paddingVertical: 13, alignItems: "center", marginTop: 6 },
  btnText: { color: "#fff", fontFamily: FONTS.bodySemi, fontSize: 16 },
  switch: { fontFamily: FONTS.body, fontSize: 14, color: COLORS.tech, marginTop: 6, textAlign: "center" },
});
