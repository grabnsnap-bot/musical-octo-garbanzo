import React from "react";
import { Tabs, Redirect } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import { useAuth } from "@/src/auth";
import { colors } from "@/src/theme";
import { View, ActivityIndicator } from "react-native";

export default function TabsLayout() {
  const { ready, user, pinVerified } = useAuth();

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!pinVerified) return <Redirect href="/pin" />;
  if (!user) return <Redirect href="/login" />;
  if (!user.has_signature) return <Redirect href="/signature" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: colors.borderLight,
          borderTopWidth: 1,
          paddingTop: 6,
          paddingBottom: 8,
          height: 64,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarButtonTestID: "tab-dashboard",
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size ?? 22} color={color} />,
        }}
      />
      <Tabs.Screen
        name="invoices"
        options={{
          title: "Invoices",
          tabBarButtonTestID: "tab-invoices",
          tabBarIcon: ({ color, size }) => <Feather name="file-text" size={size ?? 22} color={color} />,
        }}
      />
      <Tabs.Screen
        name="clients"
        options={{
          title: "Clients",
          tabBarButtonTestID: "tab-clients",
          tabBarIcon: ({ color, size }) => <Feather name="users" size={size ?? 22} color={color} />,
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: "Services",
          tabBarButtonTestID: "tab-services",
          tabBarIcon: ({ color, size }) => <Feather name="layers" size={size ?? 22} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarButtonTestID: "tab-settings",
          tabBarIcon: ({ color, size }) => <Feather name="settings" size={size ?? 22} color={color} />,
        }}
      />
    </Tabs>
  );
}
