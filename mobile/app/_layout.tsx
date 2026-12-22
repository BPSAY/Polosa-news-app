import React, { useEffect } from "react";
import { View, Text } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import {
  useFonts as useSofiaFonts,
  SofiaSansExtraCondensed_700Bold,
  SofiaSansExtraCondensed_800ExtraBold,
  SofiaSansExtraCondensed_900Black,
} from "@expo-google-fonts/sofia-sans-extra-condensed";
import {
  useFonts as useGolosFonts,
  GolosText_400Regular,
  GolosText_500Medium,
  GolosText_600SemiBold,
  GolosText_700Bold,
} from "@expo-google-fonts/golos-text";
import { AuthProvider } from "../src/lib/AuthContext";
import { COLORS } from "../src/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [sofiaLoaded] = useSofiaFonts({
    SofiaBold: SofiaSansExtraCondensed_700Bold,
    SofiaExtra: SofiaSansExtraCondensed_800ExtraBold,
    SofiaBlack: SofiaSansExtraCondensed_900Black,
  });
  const [golosLoaded] = useGolosFonts({
    Golos: GolosText_400Regular,
    GolosMed: GolosText_500Medium,
    GolosSemi: GolosText_600SemiBold,
    GolosBold: GolosText_700Bold,
  });

  const ready = sofiaLoaded && golosLoaded;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" }}>
        <Text>Полоса</Text>
      </View>
    );
  }

  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.page },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="article/[id]" options={{ headerShown: true, title: "", headerShadowVisible: false, headerStyle: { backgroundColor: COLORS.page } }} />
        <Stack.Screen name="auth" options={{ headerShown: false, presentation: "modal", animation: "slide_from_bottom" }} />
      </Stack>
    </AuthProvider>
  );
}
