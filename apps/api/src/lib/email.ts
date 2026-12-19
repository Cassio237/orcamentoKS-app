import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env';

/**
 * Envio de e-mail independente de provedor: qualquer SMTP serve
 * (Amazon SES, Locaweb, Resend, Brevo, Gmail...). Em desenvolvimento, só mostra no log.
 */
let transporte: Transporter | null = null;
const obterTransporte = () =>
  (transporte ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SEGURO,
    auth: env.SMTP_USUARIO ? { user: env.SMTP_USUARIO, pass: env.SMTP_SENHA } : undefined,
  }));

export interface Email {
  para: string;
  assunto: string;
  texto: string;
  html: string;
}

/** Guarda os últimos e-mails enviados no modo console (usado nos testes). */
export const caixaDeSaida: Email[] = [];

export async function enviarEmail(email: Email) {
  if (env.EMAIL_DRIVER === 'console') {
    caixaDeSaida.push(email);
    if (caixaDeSaida.length > 50) caixaDeSaida.shift();
    if (env.NODE_ENV !== 'test') console.log(`\n📧 Para: ${email.para}\nAssunto: ${email.assunto}\n${email.texto}\n`);
    return;
  }
  await obterTransporte().sendMail({ from: env.EMAIL_REMETENTE, to: email.para, subject: email.assunto, text: email.texto, html: email.html });
}

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function modelo(titulo: string, paragrafo: string, botao: string, link: string, rodape: string): Pick<Email, 'texto' | 'html'> {
  return {
    texto: `${titulo}\n\n${paragrafo}\n\n${botao}: ${link}\n\n${rodape}`,
    html: `<!doctype html><html><body style="margin:0;background:#eceff3;font-family:Arial,sans-serif;color:#22262c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:8px" cellpadding="0" cellspacing="0"><tr><td style="padding:28px">
<p style="margin:0 0 20px;font-weight:bold">OrçamentoKS</p>
<h1 style="font-size:20px;margin:0 0 12px">${escapar(titulo)}</h1>
<p style="font-size:15px;line-height:1.5;margin:0 0 24px">${escapar(paragrafo)}</p>
<a href="${escapar(link)}" style="display:inline-block;background:#2340a0;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold">${escapar(botao)}</a>
<p style="font-size:13px;color:#5d6673;margin:24px 0 0">${escapar(rodape)}</p>
</td></tr></table></td></tr></table></body></html>`,
  };
}

export const emails = {
  redefinirSenha: (para: string, nome: string, link: string): Email => ({
    para,
    assunto: 'Redefinir sua senha do OrçamentoKS',
    ...modelo(
      `Olá, ${nome}`,
      'Recebemos um pedido para redefinir a senha da sua conta. O link vale por 1 hora e só pode ser usado uma vez.',
      'Criar nova senha',
      link,
      'Se não foi você, ignore este e-mail: sua senha continua a mesma.',
    ),
  }),
  confirmarEmail: (para: string, nome: string, link: string): Email => ({
    para,
    assunto: 'Confirme seu e-mail no OrçamentoKS',
    ...modelo(`Olá, ${nome}`, 'Confirme seu e-mail para garantir que você consiga recuperar o acesso à conta.', 'Confirmar e-mail', link, 'O link vale por 7 dias.'),
  }),
};
