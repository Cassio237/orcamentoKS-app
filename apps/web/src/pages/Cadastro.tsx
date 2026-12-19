import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router';
import { cadastroSchema, type CadastroInput, type Sessao } from '@orcamentoks/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { aplicarErrosApi } from '@/lib/formulario';
import { Botao } from '@/components/ui/botao';
import { Campo, Input } from '@/components/ui/campos';
import { AuthLayout } from './AuthLayout';

export function Cadastro() {
  const { entrar } = useAuth();
  const navegar = useNavigate();
  const f = useForm<CadastroInput>({
    resolver: zodResolver(cadastroSchema),
    defaultValues: { empresaNome: '', nome: '', email: '', senha: '' },
  });
  const e = f.formState.errors;

  const enviar = f.handleSubmit(async (dados) => {
    try {
      entrar(await api.post<Sessao>('/auth/cadastro', dados));
      navegar('/configuracoes?boasVindas=1', { replace: true });
    } catch (err) {
      aplicarErrosApi(err, f.setError);
    }
  });

  return (
    <AuthLayout
      titulo="Cadastrar empresa"
      subtitulo="Você será o administrador e poderá convidar sua equipe depois."
      rodape={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" className="font-medium text-white underline underline-offset-2">
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        <Campo rotulo="Nome da empresa" erro={e.empresaNome?.message}>
          {(p) => <Input {...p} autoComplete="organization" autoFocus {...f.register('empresaNome')} />}
        </Campo>
        <Campo rotulo="Seu nome" erro={e.nome?.message}>
          {(p) => <Input {...p} autoComplete="name" {...f.register('nome')} />}
        </Campo>
        <Campo rotulo="E-mail" erro={e.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" {...f.register('email')} />}
        </Campo>
        <Campo rotulo="Senha" erro={e.senha?.message} dica="Pelo menos 8 caracteres.">
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...f.register('senha')} />}
        </Campo>
        <Botao type="submit" carregando={f.formState.isSubmitting} className="mt-2 justify-center">
          Criar conta
        </Botao>
      </form>
    </AuthLayout>
  );
}
