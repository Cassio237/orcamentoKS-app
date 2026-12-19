import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { z } from 'zod';
import { esqueciSenhaSchema, senhaSchema } from '@orcamentoks/shared';
import { z as zod } from 'zod';
import { api } from '@/lib/api';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao } from '@/components/ui/botao';
import { Campo, Input } from '@/components/ui/campos';
import { AuthLayout } from './AuthLayout';

const voltar = (
  <Link to="/entrar" className="font-medium text-white underline underline-offset-2">
    Voltar para o login
  </Link>
);

export function EsqueciSenha() {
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
      <AuthLayout titulo="Confira seu e-mail" subtitulo={`Se existir uma conta com ${enviadoPara}, enviamos um link para criar uma nova senha.`} rodape={voltar}>
        <p className="text-sm text-suave">O link vale por 1 hora. Não chegou? Veja a caixa de spam ou tente de novo em alguns minutos.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titulo="Esqueci minha senha" subtitulo="Informe seu e-mail e enviaremos um link para criar uma nova senha." rodape={voltar}>
      <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="E-mail" erro={f.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" autoFocus {...f.register('email')} />}
        </Campo>
        <Botao type="submit" carregando={f.formState.isSubmitting} className="mt-2 justify-center">
          Enviar link
        </Botao>
      </form>
    </AuthLayout>
  );
}

const novaSenhaSchema = zod
  .object({ senha: senhaSchema, confirmacao: zod.string() })
  .refine((d) => d.senha === d.confirmacao, { path: ['confirmacao'], message: 'As senhas não conferem' });

export function RedefinirSenha() {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const token = params.get('token') ?? '';
  const f = useForm<z.input<typeof novaSenhaSchema>>({ resolver: zodResolver(novaSenhaSchema), defaultValues: { senha: '', confirmacao: '' } });
  const e = f.formState.errors;

  const enviar = f.handleSubmit(async ({ senha }) => {
    try {
      await api.post('/auth/redefinir-senha', { token, senha });
      navegar('/entrar', { replace: true, state: { aviso: 'Senha alterada. Entre com a nova senha.' } });
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });

  if (!token) {
    return (
      <AuthLayout titulo="Link incompleto" subtitulo="Abra o link exatamente como chegou no e-mail, ou peça um novo." rodape={voltar}>
        <Link to="/esqueci-senha" className="font-medium text-carbono underline">Pedir novo link</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titulo="Criar nova senha" subtitulo="Depois de salvar, todos os dispositivos conectados à sua conta serão desconectados." rodape={voltar}>
      <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="Nova senha" erro={e.senha?.message} dica="Pelo menos 8 caracteres.">
          {(p) => <Input {...p} type="password" autoComplete="new-password" autoFocus {...f.register('senha')} />}
        </Campo>
        <Campo rotulo="Repita a nova senha" erro={e.confirmacao?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...f.register('confirmacao')} />}
        </Campo>
        <Botao type="submit" carregando={f.formState.isSubmitting} className="mt-2 justify-center">
          Salvar nova senha
        </Botao>
        <Link to="/esqueci-senha" className="text-sm text-carbono hover:underline">O link expirou? Peça outro</Link>
      </form>
    </AuthLayout>
  );
}
