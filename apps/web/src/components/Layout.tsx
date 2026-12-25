import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Boxes, FileText, LogOut, Menu, Settings, Users, Wrench, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { api, mensagemErro } from '@/lib/api';
import { toast } from 'sonner';
import { Carregando } from './ui/diversos';

const itens = [
  { para: '/orcamentos', rotulo: 'Orçamentos', icone: FileText },
  { para: '/clientes', rotulo: 'Clientes', icone: Users },
  { para: '/estoque', rotulo: 'Estoque', icone: Boxes },
  { para: '/servicos', rotulo: 'Serviços', icone: Wrench },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings },
];

function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="6" fill="#343A42" />
        <path d="M9 8h14v16l-2.33-1.5L18.33 24 16 22.5 13.67 24l-2.34-1.5L9 24z" fill="#fff" />
        <path d="M12 13h8M12 17h5" stroke="#2340A0" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="text-destaque font-semibold tracking-tight [font-stretch:88%]">OrçamentoKS</span>
    </div>
  );
}

function AvisoEmail({ email }: { email: string }) {
  const [estado, setEstado] = useState<'pronto' | 'enviando' | 'enviado'>('pronto');
  return (
    <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-marca bg-marca/15 px-4 py-3 text-corpo">
      <p>
        Confirme seu e-mail <span className="font-medium">{email}</span> para conseguir recuperar a senha se precisar.
      </p>
      {estado === 'enviado' ? (
        <span className="text-sm text-suave">Link enviado. Confira sua caixa de entrada.</span>
      ) : (
        <button
          className="text-sm font-medium text-carbono hover:underline disabled:opacity-60"
          disabled={estado === 'enviando'}
          onClick={async () => {
            setEstado('enviando');
            try {
              await api.post('/auth/reenviar-confirmacao');
              setEstado('enviado');
            } catch (e) {
              toast.error(mensagemErro(e));
              setEstado('pronto');
            }
          }}
        >
          Reenviar link de confirmação
        </button>
      )}
    </div>
  );
}

export function Layout() {
  const { usuario, empresa, sair } = useAuth();
  const [menuAberto, setMenuAberto] = useState(false);
  const { pathname } = useLocation();
  const [ultimo, setUltimo] = useState(pathname);
  if (pathname !== ultimo) {
    setUltimo(pathname);
    setMenuAberto(false);
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-superficie focus:px-3 focus:py-2">
        Pular para o conteúdo
      </a>

      {/* Barra superior no celular */}
      <div className="no-print sticky top-0 z-30 flex h-14 items-center justify-between bg-barra px-4 text-white lg:hidden">
        <Marca />
        <button className="rounded p-2 hover:bg-superficie/10" onClick={() => setMenuAberto((v) => !v)} aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuAberto}>
          {menuAberto ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      <aside
        className={cn(
          'no-print fixed inset-x-0 top-14 bottom-0 z-20 flex-col bg-barra text-white/85 lg:sticky lg:top-0 lg:flex lg:h-dvh',
          menuAberto ? 'flex' : 'hidden',
        )}
      >
        <div className="hidden px-5 pt-6 pb-8 lg:block">
          <Marca />
        </div>
        <nav className="flex flex-col gap-0.5 px-3 pt-4 lg:pt-0" aria-label="Principal">
          {itens.map(({ para, rotulo, icone: Icone }) => (
            <NavLink
              key={para}
              to={para}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 rounded-md px-3 py-2.5 text-corpo transition-colors hover:bg-superficie/8 hover:text-white',
                  isActive && 'bg-superficie/10 font-medium text-white before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-1 before:rounded-r before:bg-marca',
                )
              }
            >
              <Icone className="size-[18px] opacity-80" aria-hidden />
              {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 px-5 py-4">
          <p className="truncate text-sm font-medium text-white">{empresa?.nome}</p>
          <p className="truncate text-pequeno text-white/60">{usuario?.nome}</p>
          <button onClick={sair} className="mt-3 inline-flex items-center gap-2 rounded text-pequeno text-white/70 hover:text-white">
            <LogOut className="size-4" aria-hidden /> Sair
          </button>
        </div>
      </aside>

      <main id="conteudo" className="min-w-0 px-4 py-6 sm:px-8 lg:py-10 print:p-0">
        <div className="mx-auto max-w-[1200px]">
          {usuario && !usuario.emailVerificado && <AvisoEmail email={usuario.email} />}
          <Suspense fallback={<Carregando />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
