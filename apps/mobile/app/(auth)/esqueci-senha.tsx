import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import type { z } from 'zod';
import { esqueciSenhaSchema } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao, Campo, T } from '@/components/ui';
import { FolhaAuth } from '@/components/FolhaAuth';

export default function EsqueciSenha() {
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const f = useForm<z.input<typeof esqueciSenhaSchema>>({ resolver: zodResolver(esqueciSenhaSchema), defaultValues: { email: '' } });

  const enviar = f.handleSubmit(async (d) => {
    try {
      await api.post('/auth/esqueci-senha', d);
      setEnviadoPara(d.email);
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  if (enviadoPara) {
    return (
      <FolhaAuth titulo="Confira seu e-mail" subtitulo={`Se existir uma conta com ${enviadoPara}, enviamos um link para criar uma nova senha.`}>
        <T v="pequeno">O link vale por 1 hora e abre no navegador. Depois de criar a senha, volte aqui e entre.</T>
        <Botao titulo="Voltar para o login" variante="secundario" onPress={() => router.back()} />
      </FolhaAuth>
    );
  }

  return (
    <FolhaAuth titulo="Esqueci minha senha" subtitulo="Informe seu e-mail e enviaremos um link para criar uma nova senha.">
      <Controller
        control={f.control}
        name="email"
        render={({ field, fieldState }) => (
          <Campo rotulo="E-mail" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoFocus />
        )}
      />
      <Botao titulo="Enviar link" onPress={enviar} carregando={f.formState.isSubmitting} />
      <Botao titulo="Voltar" variante="fantasma" onPress={() => router.back()} />
    </FolhaAuth>
  );
}
