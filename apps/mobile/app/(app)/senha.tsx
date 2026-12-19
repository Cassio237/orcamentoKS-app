import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import type { z } from 'zod';
import { trocarSenhaSchema } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { avisar } from '@/lib/avisos';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao, Campo, Secao, T } from '@/components/ui';
import { Tela } from '@/components/Tela';

export default function TrocarSenha() {
  const f = useForm<z.input<typeof trocarSenhaSchema>>({ resolver: zodResolver(trocarSenhaSchema), defaultValues: { senhaAtual: '', novaSenha: '' } });
  const enviar = f.handleSubmit(async (d) => {
    try {
      await api.post('/auth/me/senha', d);
      avisar.ok('Senha alterada');
      router.back();
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });
  return (
    <Tela rodape={<Botao titulo="Alterar senha" onPress={enviar} carregando={f.formState.isSubmitting} />}>
      <Secao>
        <Controller control={f.control} name="senhaAtual" render={({ field, fieldState }) => <Campo rotulo="Senha atual" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} secureTextEntry autoComplete="current-password" />} />
        <Controller control={f.control} name="novaSenha" render={({ field, fieldState }) => <Campo rotulo="Nova senha" value={field.value} onChangeText={field.onChange} erro={fieldState.error?.message} secureTextEntry autoComplete="new-password" dica="Pelo menos 8 caracteres." />} />
      </Secao>
      <T v="pequeno">Ao alterar, os outros aparelhos e navegadores conectados à sua conta serão desconectados.</T>
    </Tela>
  );
}
