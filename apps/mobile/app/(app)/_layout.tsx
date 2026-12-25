import { Stack } from 'expo-router';
import { cor, fonte } from '@/lib/tema';

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: cor.barra },
        headerTintColor: cor.branco,
        headerTitleStyle: { fontFamily: fonte.semi, fontSize: 17 },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: cor.fundo },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="orcamento/[id]" options={{ title: 'Orçamento' }} />
      <Stack.Screen name="orcamento/editar" options={{ title: 'Orçamento' }} />
      <Stack.Screen name="orcamento/relatorio" options={{ title: 'Relatório técnico' }} />
      <Stack.Screen name="orcamento/cores" options={{ title: 'Cores do documento' }} />
      <Stack.Screen name="cliente/editar" options={{ title: 'Cliente', presentation: 'modal' }} />
      <Stack.Screen name="estoque/[id]" options={{ title: 'Item do estoque' }} />
      <Stack.Screen name="estoque/editar" options={{ title: 'Item do estoque', presentation: 'modal' }} />
      <Stack.Screen name="servico/editar" options={{ title: 'Serviço', presentation: 'modal' }} />
      <Stack.Screen name="selecionar-servico" options={{ title: 'Escolher serviço', presentation: 'modal' }} />
      <Stack.Screen name="selecionar-cliente" options={{ title: 'Carregar cliente', presentation: 'modal' }} />
      <Stack.Screen name="selecionar-estoque" options={{ title: 'Peça do estoque', presentation: 'modal' }} />
      <Stack.Screen name="empresa" options={{ title: 'Dados da empresa' }} />
      <Stack.Screen name="dispositivos" options={{ title: 'Dispositivos conectados' }} />
      <Stack.Screen name="senha" options={{ title: 'Alterar senha' }} />
    </Stack>
  );
}
