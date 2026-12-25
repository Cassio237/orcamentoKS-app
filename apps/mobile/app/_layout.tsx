import { Fragment, useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold } from '@expo-google-fonts/archivo';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ApiError } from '@/lib/api';
import { Avisos, Botao, T } from '@/components/ui';
import { View } from 'react-native';
import { cor } from '@/lib/tema';
import { TemaProvider, useTema } from '@/lib/temaApp';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2,
    },
  },
});

function Navegacao() {
  const { usuario, carregando, semConexao, tentarDeNovo } = useAuth();

  useEffect(() => {
    if (!carregando) SplashScreen.hideAsync().catch(() => {});
  }, [carregando]);

  if (carregando) return null;

  if (semConexao) {
    return (
      <View style={{ flex: 1, backgroundColor: cor.barra, justifyContent: 'center', padding: 24, gap: 12 }}>
        <T v="titulo" style={{ color: cor.branco }}>Sem conexão</T>
        <T style={{ color: 'rgba(255,255,255,.75)' }}>Não foi possível falar com o servidor. Confira sua internet e tente de novo.</T>
        <Botao titulo="Tentar de novo" onPress={tentarDeNovo} style={{ marginTop: 8 }} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.fundo } }}>
      <Stack.Protected guard={!!usuario}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!usuario}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

/** Ao trocar de tema, as telas são montadas de novo para pegar as cores novas. */
function Telas() {
  const { esquema } = useTema();
  return (
    <Fragment key={esquema}>
      <Navegacao />
      <Avisos />
    </Fragment>
  );
}

export default function RootLayout() {
  const [fontes] = useFonts({ Archivo_400Regular, Archivo_500Medium, Archivo_600SemiBold });
  if (!fontes) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TemaProvider>
            <StatusBar style="light" />
            <Telas />
          </TemaProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
