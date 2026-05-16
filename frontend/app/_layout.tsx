import React, { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Ionicons, Feather } from "@expo/vector-icons";
import * as SplashScreen from "expo-splash-screen";
import { View, ActivityIndicator } from "react-native";
import { AuthProvider } from "@/src/auth";
import { colors } from "@/src/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
    ...Feather.font,
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="pin" />
          <Stack.Screen name="login" />
          <Stack.Screen name="signature" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="invoice/new" />
          <Stack.Screen name="invoice/[id]" />
          <Stack.Screen name="client/new" />
          <Stack.Screen name="client/[id]" />
          <Stack.Screen name="service/new" />
          <Stack.Screen name="service/[id]" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="settings/company" />
          <Stack.Screen name="settings/signature" />
          <Stack.Screen name="settings/whatsapp" />
          <Stack.Screen name="settings/security" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
