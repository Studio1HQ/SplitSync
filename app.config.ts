import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * Measure credentials are read from the environment (see .env.example) so they
 * never get committed. When they are missing the Measure config plugin still
 * links the native SDK but skips native initialisation, so the app keeps working.
 */
const measurePluginOptions = {
  androidApiKey: process.env.MEASURE_ANDROID_API_KEY,
  androidApiUrl: process.env.MEASURE_ANDROID_API_URL,
  iosApiKey: process.env.MEASURE_IOS_API_KEY,
  iosApiUrl: process.env.MEASURE_IOS_API_URL,
  enableLogging: process.env.MEASURE_ENABLE_LOGGING === 'true',
}

const BACKGROUND = '#0B1F17'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'SplitSync',
  slug: 'splitsync',
  scheme: 'splitsync',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  // LiveStore requires the New Architecture for transactional state updates.
  newArchEnabled: true,
  backgroundColor: BACKGROUND,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: BACKGROUND,
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'dev.splitsync.demo',
  },
  android: {
    package: 'dev.splitsync.demo',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: BACKGROUND,
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    // Cleartext HTTP is only needed for a local (ws://) LiveStore sync server during development.
    ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
    ['@measuresh/react-native', measurePluginOptions],
  ],
})
