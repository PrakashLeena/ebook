import type { PropsWithChildren, ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function Screen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading}>{children}</Text>;
}

export function AppButton({ label, onPress, disabled = false, secondary = false }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondary, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

export function Body({ children }: { children: ReactNode }) {
  return <Text style={styles.body}>{children}</Text>;
}

export const mobileStyles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  title: { color: "#1B2A4A", fontSize: 18, fontWeight: "700" },
  body: { color: "#26364F", fontSize: 16, lineHeight: 23 },
  muted: { color: "#52617A", fontSize: 14 },
  field: { borderWidth: 1, borderColor: "#C9D0DA", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: "#1B2A4A", backgroundColor: "#FFFFFF", fontSize: 16 },
  centered: { alignItems: "center", justifyContent: "center" },
  error: { color: "#A32924", fontSize: 14 },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAF7F0" },
  content: { flexGrow: 1, gap: 14, padding: 18, paddingBottom: 36 },
  heading: { color: "#1B2A4A", fontSize: 24, fontWeight: "800", marginBottom: 4 },
  body: { color: "#26364F", fontSize: 16, lineHeight: 23 },
  card: { backgroundColor: "#FFFFFF", borderColor: "#D8DDE5", borderRadius: 14, borderWidth: 1, gap: 8, padding: 14 },
  button: { alignItems: "center", backgroundColor: "#1B2A4A", borderRadius: 10, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  secondary: { backgroundColor: "#FFFFFF", borderColor: "#1B2A4A", borderWidth: 1 },
  buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  secondaryText: { color: "#1B2A4A" },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
});
