import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { api, mensagemErro } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AuthLayout } from './AuthLayout';

export function ConfirmarEmail() {
  const [params] = useSearchParams();
  const { usuario, atualizarUsuario } = useAuth();
  const [estado, setEstado] = useState<'confirmando' | 'ok' | 'erro'>('confirmando');
  const [erro, setErro] = useState('');
  const enviado = useRef(false);

  useEffect(() => {
    if (enviado.current) return; // o token só vale uma vez (StrictMode roda o efeito duas vezes)
    enviado.current = true;
    api
      .post('/auth/confirmar-email', { token: params.get('token') ?? '' })
      .then(() => {
        setEstado('ok');
        atualizarUsuario({ emailVerificado: true });
      })
      .catch((e) => {
        setErro(mensagemErro(e));
        setEstado('erro');
      });
  }, [params, atualizarUsuario]);

  const destino = usuario ? '/orcamentos' : '/entrar';
  const rodape = (
    <Link to={destino} className="font-medium text-white underline underline-offset-2">
      {usuario ? 'Ir para os orçamentos' : 'Ir para o login'}
    </Link>
  );

  if (estado === 'confirmando') {
    return (
      <AuthLayout titulo="Confirmando seu e-mail" subtitulo="Só um instante." rodape={rodape}>
        <Loader2 className="size-6 animate-spin text-suave" aria-label="Carregando" />
      </AuthLayout>
    );
  }
  if (estado === 'erro') {
    return (
      <AuthLayout titulo="Não foi possível confirmar" subtitulo={erro} rodape={rodape}>
        <p className="text-sm text-suave">Entre na sua conta e use o aviso no topo da tela para receber um novo link.</p>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout titulo="E-mail confirmado" subtitulo="Pronto. Agora você consegue recuperar o acesso à conta pelo e-mail, se precisar." rodape={rodape}>
      <span />
    </AuthLayout>
  );
}
