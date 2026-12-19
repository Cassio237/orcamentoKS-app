import { Stack } from 'expo-router';
import { cor } from '@/lib/tema';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.grafite } }} />;
}
