import { Tabs } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { cor, fonte } from '@/lib/tema';

const icone = (nome: keyof typeof Feather.glyphMap) =>
  function Icone({ color }: { color: ColorValue }) {
    return <Feather name={nome} size={21} color={color as string} />;
  };

export default function AbasLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: cor.barra },
        headerTintColor: cor.branco,
        headerTitleStyle: { fontFamily: fonte.semi, fontSize: 17 },
        tabBarActiveTintColor: cor.carbono,
        tabBarInactiveTintColor: cor.suave,
        tabBarLabelStyle: { fontFamily: fonte.media, fontSize: 11.5, lineHeight: 16 },
        tabBarStyle: { borderTopColor: cor.linha, backgroundColor: cor.superficie },
        sceneStyle: { backgroundColor: cor.fundo },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Orçamentos', tabBarIcon: icone('file-text') }} />
      <Tabs.Screen name="clientes" options={{ title: 'Clientes', tabBarIcon: icone('users') }} />
      <Tabs.Screen name="estoque" options={{ title: 'Estoque', tabBarIcon: icone('package') }} />
      <Tabs.Screen name="servicos" options={{ title: 'Serviços', tabBarIcon: icone('tool') }} />
      <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: icone('menu') }} />
    </Tabs>
  );
}
