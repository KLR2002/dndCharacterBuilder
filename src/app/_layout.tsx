import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { DiceOverlay } from "../components/dice/DiceOverlay";
import { CharacterProvider } from "../context/CharacterContext";
import { ConcentrationSaveProvider } from "../context/ConcentrationSaveContext";
import { RollLogProvider } from "../context/RollLogContext";
import { ThemeProvider } from "../context/ThemeContext";
import { SerifFontProvider } from "../hooks/useSerifFont";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <SerifFontProvider>
          <CharacterProvider>
            <RollLogProvider>
              <ConcentrationSaveProvider>
                <StatusBar style="light" />
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#0a0a0c" } }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="character/[id]" />
                  <Stack.Screen name="build/[id]" />
                  <Stack.Screen name="levelup/[id]" />
                  <Stack.Screen name="options" />
                </Stack>
                <DiceOverlay />
              </ConcentrationSaveProvider>
            </RollLogProvider>
          </CharacterProvider>
        </SerifFontProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
