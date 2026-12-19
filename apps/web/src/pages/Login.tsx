import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { loginSchema, type LoginInput, type Sessao } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao } from '@/components/ui/botao';
import { Campo, Input } from '@/components/ui/campos';
import { AuthLayout } from './AuthLayout';

export function Login() {
  const { entrar } = useAuth();
  const navegar = useNavigate();
  const local = useLocation();
  // Mensagem vinda de outra tela (ex.: senha redefinida), mostrada uma única vez
  const aviso = (local.state as { aviso?: string } | null)?.aviso;
  useEffect(() => {
    if (!aviso) return;
    toast.success(aviso);
    navegar(local.pathname, { replace: true, state: { de: (local.state as { de?: string } | null)?.de } });
  }, [aviso, navegar, local.pathname, local.state]);
  const config = useQuery({ queryKey: ['config'], queryFn: () => api.get<{ permitirCadastro: boolean }>('/auth/config') });
  const f = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', senha: '' } });

  const enviar = f.handleSubmit(async (dados) => {
    try {
      entrar(await api.post<Sessao>('/auth/login', dados));
      navegar((local.state as { de?: string } | null)?.de ?? '/orcamentos', { replace: true });
    } catch (e) {
      aplicarErrosApi(e, f.setError);
    }
  });

  return (
    <AuthLayout
      titulo="Entrar"
      subtitulo="Acesse os orçamentos da sua empresa."
      rodape={
        config.data?.permitirCadastro !== false && (
          <>
            Ainda não usa?{' '}
            <Link to="/cadastro" className="font-medium text-white underline underline-offset-2">
              Cadastre sua empresa
            </Link>
          </>
        )
      }
    >
      <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="E-mail" erro={f.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" autoFocus {...f.register('email')} />}
        </Campo>
        <Campo rotulo="Senha" erro={f.formState.errors.senha?.message}>
          {(p) => <Input {...p} type="password" autoComplete="current-password" {...f.register('senha')} />}
        </Campo>
        <Link to="/esqueci-senha" className="-mt-2 self-start text-sm text-carbono hover:underline">
          Esqueci minha senha
        </Link>
        <Botao type="submit" carregando={f.formState.isSubmitting} className="mt-1 justify-center">
          Entrar
        </Botao>
      </form>
    </AuthLayout>
  );
}
