# OrçamentoKS — app (Android e iOS)

App em **React Native + Expo (SDK 58)** com Expo Router. Usa a mesma API e o mesmo pacote `@orcamentoks/shared` (validações, cálculos e tipos) do site, então um orçamento é calculado igual em todo lugar.

## O que o app faz

- Entrar, cadastrar empresa, recuperar senha
- Orçamentos: lista com filtro por status e busca, criar, editar, duplicar, excluir, mudar status
- **Enviar o orçamento em PDF** (WhatsApp, e-mail, Drive...) ou imprimir
- Clientes (com atalhos para ligar e abrir o WhatsApp), serviços e estoque (foto, ajustes e histórico)
- Relatório técnico do orçamento: texto e fotos da câmera ou da galeria, com envio em PDF
- Dados da empresa e logo (escolhida da galeria), dispositivos conectados, troca de senha

A sessão fica guardada no cofre do aparelho (Keychain no iPhone, Keystore no Android). O app aparece em "Dispositivos conectados" no site e pode ser desconectado de lá.

## Rodar no seu celular (desenvolvimento)

1. Instale o app **Expo Go** no celular (Play Store / App Store).
2. No computador, suba a API (`pnpm dev` na raiz do projeto).
3. Nesta pasta: `pnpm start` (ou, na raiz, `pnpm mobile`).
4. Escaneie o QR code com a câmera (iPhone) ou com o Expo Go (Android).

Celular e computador precisam estar **na mesma rede Wi-Fi**. O app descobre sozinho o IP do computador e usa a API na porta 3333. No Windows, permita o Node no firewall quando ele perguntar.

Se o Expo Go disser que a versão do SDK não é compatível, atualize o Expo Go. Se a loja ainda não tiver a versão para o SDK 58, gere um *development build* (`eas build --profile development --platform android`) e instale no celular: ele funciona como um Expo Go feito só para este app.

## Apontar para a API publicada

Crie um arquivo `.env` nesta pasta:

```
EXPO_PUBLIC_API_URL=https://api.seudominio.com.br/api/v1
```

e reinicie com `pnpm start --clear`. Nos builds para as lojas, o endereço fica no `eas.json` (troque `api.seudominio.com.br` pelo seu).

## Gerar o app para instalar / publicar

Os builds são feitos na nuvem pela **EAS** (do Expo), então **não precisa de Mac para gerar o app do iPhone**.

```bash
npm install -g eas-cli
eas login
eas build --profile preview --platform android   # APK para instalar direto no Android
eas build --profile production --platform all    # versões para Play Store e App Store
eas submit --platform android                    # envia para a loja
```

Para publicar: conta de desenvolvedor no Google Play e no Apple Developer Program (taxas cobradas pelas lojas). Antes, troque o identificador `com.orcamentoks.app` em `app.config.ts` pelo seu (ex.: `br.com.seudominio.orcamentoks`): ele não muda depois de publicado.

## Estrutura

```
app/                 telas (cada arquivo é uma rota)
  (auth)/            entrar, cadastro, esqueci a senha
  (app)/(tabs)/      abas: orçamentos, clientes, estoque, mais
  (app)/orcamento/   detalhe e editor
src/lib/             API, sessão, PDF, tema
src/components/      componentes de interface
```
