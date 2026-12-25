import type { ExpoConfig } from 'expo/config';

/**
 * Configuração do app. Para apontar para outra API, defina EXPO_PUBLIC_API_URL
 * (no arquivo .env desta pasta ou no build da EAS). Em desenvolvimento, se não definir,
 * o app usa o mesmo IP do computador que roda o Expo, na porta 3333.
 */
const config: ExpoConfig = {
  name: 'OrçamentoKS',
  slug: 'orcamentoks',
  scheme: 'orcamentoks',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#ECEFF3',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.orcamentoks.app',
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: 'com.orcamentoks.app',
    adaptiveIcon: {
      backgroundColor: '#22262C',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: './assets/favicon.png', bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-font',
    ['expo-splash-screen', { backgroundColor: '#22262C', image: './assets/splash-icon.png', imageWidth: 120 }],
    ['expo-image-picker', { photosPermission: 'O OrçamentoKS usa suas fotos na logo da empresa, nos produtos e nos relatórios.', cameraPermission: 'O OrçamentoKS usa a câmera para fotografar produtos e serviços.', microphonePermission: false }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
