import React from "react";
import { Text } from "react-native";
import { Tabs } from "expo-router";
import { COLORS, FONTS } from "../../src/lib/theme";

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  return <Text style={{ fontSize: 11, color: focused ? COLORS.text : COLORS.text2, fontFamily: FONTS.bodyMedium }}>{label}</Text>;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.text,
        tabBarInactiveTintColor: COLORS.text2,
        tabBarStyle: { backgroundColor: "#fff", borderTopColor: COLORS.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Лента", tabBarIcon: ({ focused }) => <TabIcon label="Лента" focused={focused} />, tabBarLabel: "Лента" }} />
      <Tabs.Screen name="search" options={{ title: "Поиск", tabBarIcon: ({ focused }) => <TabIcon label="Поиск" focused={focused} />, tabBarLabel: "Поиск" }} />
      <Tabs.Screen name="bookmarks" options={{ title: "Закладки", tabBarIcon: ({ focused }) => <TabIcon label="Закладки" focused={focused} />, tabBarLabel: "Закладки" }} />
      <Tabs.Screen name="profile" options={{ title: "Профиль", tabBarIcon: ({ focused }) => <TabIcon label="Профиль" focused={focused} />, tabBarLabel: "Профиль" }} />
    </Tabs>
  );
}
