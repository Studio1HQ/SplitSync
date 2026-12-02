import { BottomSheetModalProvider } from '@gorhom/bottom-sheet'
import { StoreRegistry } from '@livestore/livestore'
import { StoreRegistryProvider } from '@livestore/react'
import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Suspense, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { initMeasure, trackScreen } from '../instrumentation'
import { useAppStore } from '../livestore/store'
import { useSyncMonitor } from '../livestore/sync'
import { colors, type } from '../ui/theme'

// Start Measure's JS layer as early as possible (native SDK is started by the config plugin).
void initMeasure()

export default function RootLayout() {
  const [storeRegistry] = useState(() => new StoreRegistry())

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <StoreRegistryProvider storeRegistry={storeRegistry}>
          {/* useAppStore() suspends while LiveStore opens SQLite and boots the store. */}
          <Suspense fallback={<BootScreen />}>
            <AppShell />
          </Suspense>
        </StoreRegistryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

const AppShell = () => {
  const store = useAppStore()
  useSyncMonitor(store)
  useScreenTracking()

  return (
    <BottomSheetModalProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_bottom',
        }}
      />
    </BottomSheetModalProvider>
  )
}

/** Expo Router has no built-in Measure integration, so screen views are tracked from the pathname. */
const useScreenTracking = () => {
  const pathname = usePathname()
  useEffect(() => {
    trackScreen(pathname === '/' ? 'expense_dashboard' : pathname.replace(/^\//, '').replace(/-/g, '_'))
  }, [pathname])
}

const BootScreen = () => (
  <View style={styles.boot}>
    <Text style={[type.title, { color: colors.lime }]}>SplitSync</Text>
    <ActivityIndicator color={colors.lime} />
    <Text style={type.caption}>Opening local event store…</Text>
  </View>
)

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: colors.bg },
})
