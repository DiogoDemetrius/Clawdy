# 🦀 Clawdy

Clawdy é um mascote animado que fica flutuando na tela e faz duas coisas:

1. **Avisa quando chega e-mail novo** na Caixa de Entrada do Gmail (categoria Principal). Essa parte não usa o Claude.
2. **Dá dicas de como usar o Claude** no app que você está usando, **só quando você clica nele**.

Ele **não usa a API da Anthropic** e **não pede chave de API**: o Modo A usa o Claude Code instalado no seu computador, logado com a sua assinatura Pro/Max, e o Modo B só monta o prompt para você colar no claude.ai.

Funciona no **Windows 10/11** e no **Linux com X11**.

---

## Sumário

1. [Requisitos](#1-requisitos)
2. [Criar as credenciais OAuth no Google Cloud](#2-criar-as-credenciais-oauth-no-google-cloud)
3. [Instalar e logar o Claude Code](#3-instalar-e-logar-o-claude-code)
4. [Instalar e rodar o Clawdy](#4-instalar-e-rodar-o-clawdy)
5. [Gerar o instalador](#5-gerar-o-instalador)
6. [Como usar](#6-como-usar)
7. [Privacidade: onde ficam os dados](#7-privacidade-onde-ficam-os-dados)
8. [Solução de problemas](#8-solução-de-problemas)
9. [Estrutura do código](#9-estrutura-do-código)

---

## 1. Requisitos

| O quê | Para quê |
|---|---|
| **Node.js 22 ou mais novo** ([nodejs.org](https://nodejs.org)) | Rodar e empacotar o projeto (não é necessário para quem só usa o instalador pronto) |
| Uma **conta Google** | Avisos de e-mail |
| **Claude Code** + assinatura **Pro ou Max** | Modo A (dica no balão). O Modo B funciona sem isso |
| Linux: sessão **X11**, um compositor ativo e o pacote `x11-utils` (traz o `xprop`) | Detectar a janela ativa e ter transparência |

---

## 2. Criar as credenciais OAuth no Google Cloud

O Clawdy entra no Gmail pelo login oficial do Google (OAuth2). Ele **nunca vê a sua senha**. Para isso, você precisa criar um "cliente OAuth" próprio, que é de graça.

> O Google mudou os nomes no console: o que antes era "Tela de consentimento OAuth" agora fica em **Google Auth Platform** (seções *Branding*, *Público-alvo*, *Acesso a dados* e *Clientes*). Os passos abaixo citam os dois nomes.

### 2.1 Criar o projeto e ativar a Gmail API

1. Abra o [Google Cloud Console](https://console.cloud.google.com/) e entre com a sua conta.
2. No seletor de projetos (topo da página), clique em **Novo projeto**. Dê o nome `Clawdy` e clique em **Criar**. Depois, selecione esse projeto.
3. No menu, vá em **APIs e serviços → Biblioteca**, procure **Gmail API** e clique em **Ativar**.

### 2.2 Configurar a tela de consentimento

1. Vá em **APIs e serviços → Tela de consentimento OAuth** (ou **Google Auth Platform → Branding**) e clique em **Começar**.
2. Preencha **Nome do app** (`Clawdy`) e o seu e-mail como **e-mail de suporte**. Avance.
3. Em **Público-alvo**, escolha **Externo**. Avance, informe o seu e-mail de contato e conclua.
4. Em **Acesso a dados → Adicionar ou remover escopos**, adicione `https://www.googleapis.com/auth/gmail.readonly` e salve.
5. Em **Público-alvo → Usuários de teste**, adicione o seu próprio endereço Gmail.

### 2.3 Publicar o app (para o login não expirar em 7 dias)

Enquanto o app estiver no status **"Em teste"**, o Google invalida o login **a cada 7 dias**, e o Clawdy vai pedir para reconectar.

Para evitar isso, vá em **Público-alvo** e clique em **Publicar app → Confirmar**. O status muda para **"Em produção"**.

- Você **não precisa** enviar o app para verificação: ele é só para uso pessoal.
- No primeiro login vai aparecer a tela **"O Google não verificou este app"**. Clique em **Avançado → Acessar Clawdy (não seguro)**. Isso é normal, porque o app é seu e não passou pela verificação do Google.

### 2.4 Criar o cliente OAuth e baixar o JSON

1. Vá em **APIs e serviços → Credenciais → + Criar credenciais → ID do cliente OAuth** (ou **Google Auth Platform → Clientes → Criar cliente**).
2. Em **Tipo de aplicativo**, escolha **App para computador** (*Desktop app*). ⚠️ Não escolha "Aplicativo da Web".
3. Dê o nome `Clawdy desktop` e clique em **Criar**.
4. Clique em **Fazer download do JSON**. Você vai receber um arquivo `client_secret_....json`.

Guarde esse arquivo: ele vai ser importado no Clawdy no [passo 6.1](#61-primeira-configuração). **Não compartilhe** esse arquivo nem o coloque no Git (o `.gitignore` já o ignora).

---

## 3. Instalar e logar o Claude Code

Esta parte só é necessária para o **Modo A** ("Dica no balão").

**Windows (PowerShell):**

```powershell
irm https://claude.ai/install.ps1 | iex
```

**Linux:**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Depois de instalar:

1. Abra um **terminal novo** e rode `claude`.
2. Escolha **login com a conta Claude** (assinatura Pro/Max) e conclua o login no navegador.
3. Saia com `/exit`.

Para conferir, rode `claude --version`. Na tela de configurações do Clawdy deve aparecer "✅ login encontrado".

> 🔒 O Clawdy remove a variável `ANTHROPIC_API_KEY` do ambiente antes de chamar o `claude`, para garantir que **a sua assinatura seja usada, nunca uma chave de API**.

Se o Claude Code estiver num lugar incomum, use **Configurações → Claude Code → Escolher manualmente…** e aponte para o `claude.exe` (ou `claude.cmd`, se ele foi instalado via npm).

---

## 4. Instalar e rodar o Clawdy

### Opção A: usar o instalador pronto

- **Windows:** rode `Clawdy-Setup-1.0.0.exe` e siga o assistente. O Clawdy abre ao final da instalação.
  - O Windows SmartScreen pode avisar "Editor desconhecido", porque o app não tem assinatura digital paga. Clique em **Mais informações → Executar assim mesmo**.
- **Windows (portátil, sem instalar):** descompacte `Clawdy-1.0.0-win-x64-portatil.zip` e rode `Clawdy.exe`.
- **Linux (.deb, Ubuntu/Debian/Mint):** `sudo apt install ./Clawdy-1.0.0.deb`
- **Linux (AppImage):** `chmod +x Clawdy-1.0.0.AppImage && ./Clawdy-1.0.0.AppImage`
  - Se aparecer o erro "AppImages require FUSE", instale com `sudo apt install libfuse2` ou rode com `--appimage-extract-and-run`.

### Opção B: rodar a partir do código

```bash
cd clawdy
npm install
npx install-electron   # baixa o Electron (necessário no npm 12+, que bloqueia scripts de instalação)
npm start              # ou: npm run dev  (mostra mensagens de depuração no terminal)
```

---

## 5. Gerar o instalador

| Comando | Gera | Onde rodar |
|---|---|---|
| `npm run dist:win` | `dist/Clawdy-Setup-1.0.0.exe` (instalador NSIS) | **No Windows** (ou no Linux com o Wine instalado) |
| `npm run dist:win:zip` | `dist/Clawdy-1.0.0-win-x64-portatil.zip` | Qualquer sistema (sem ícone personalizado no `.exe`) |
| `npm run dist:linux` | `dist/Clawdy-1.0.0.AppImage` e `dist/Clawdy-1.0.0.deb` | No Linux |

**Para gerar o `.exe` no Windows:**

```powershell
cd clawdy
npm install
npx install-electron
npm run dist:win
```

**Para gerar o `.exe` no Linux:** instale o Wine com `sudo apt install wine` e rode `npm run dist:win`.

**Sem Windows e sem Wine:** suba o projeto para um repositório no GitHub e vá em **Actions → Build Clawdy → Run workflow**. O arquivo `.github/workflows/build.yml` gera o `.exe` e os pacotes Linux na nuvem, prontos para baixar na própria página do workflow.

Se você mudar o desenho do mascote em `build/icon.svg`, rode `npm run icons` para regenerar os ícones PNG.

---

## 6. Como usar

### 6.1 Primeira configuração

Na primeira vez, o Clawdy aparece no canto inferior direito com um balão de boas-vindas. Clique em **Configurar**, ou use o ícone da bandeja e escolha **Configurações…**.

1. **Gmail → "1. Importar client_secret.json"** e escolha o arquivo baixado no passo 2.4.
2. **"2. Conectar com Google"**: o navegador abre. Faça o login e autorize. Pronto!
3. Escolha o **modo da dica** e as demais opções.

### 6.2 O mascote

| Ação | Resultado |
|---|---|
| **Clique** | Gera dicas do Claude para a janela que estava ativa |
| **Clique com o balão aberto** | Fecha o balão |
| **Arrastar** | Move o mascote (a posição fica salva) |
| **Botão direito** | Abre o mesmo menu da bandeja |
| **Ctrl+Alt+C** | Esconde ou mostra o mascote (dá para trocar nas configurações) |

**Animações:** parado ele respira e pisca. No alerta de e-mail ele pula, acena com as garras e mostra um "!". Enquanto gera a dica ele olha para cima e mostra um "…". Com as notificações pausadas aparece um "zz".

### 6.3 Avisos de e-mail

- O Clawdy verifica **a cada 1 minuto** (o intervalo é ajustável entre 1 e 60 min). Ele olha só a **Caixa de Entrada → Principal**, e só e-mails **não lidos** que chegaram **depois da última verificação**.
- O balão mostra o remetente, o assunto e o começo do texto. **Clique no balão** para abrir o e-mail no Gmail.
- Vários e-mails ao mesmo tempo viram um aviso só ("3 e-mails novos").
- Se chegar e-mail enquanto uma dica está aberta, o aviso espera a dica fechar.

### 6.4 Dicas do Claude: Modo A × Modo B

**Modo A, "Dica no balão" (padrão)**
- Roda `claude -p` em segundo plano, **só quando você clica**, com timeout de 60 s.
- Mostra 3 dicas curtas e o botão **"Copiar prompt sugerido"**.
- Se você clicar de novo na mesma janela em até **10 minutos**, aparece a dica salva (com o botão **"Gerar nova"**).
- Se o Claude Code não estiver instalado ou logado, o balão explica como resolver e oferece **trocar para o Modo B**.

**Modo B, "Só montar o prompt" (zero consumo)**
- Não chama o Claude: copia o prompt para a área de transferência e abre `https://claude.ai/new`. Aí é só colar com **Ctrl+V**.

**Captura da janela** (desligada por padrão)
- Tira um print **só da janela ativa**.
- No Modo A, o print fica numa pasta temporária, o Claude Code recebe permissão **só para ler essa pasta**, e o arquivo é apagado logo depois.
- No Modo B, o print é salvo em **Imagens/Clawdy** para você anexar no claude.ai. O balão tem o botão "Mostrar print".

O menu da bandeja também tem: **Pausar notificações**, **Verificar e-mails agora**, **Modo da dica**, **Configurações…** e **Sair**.

A tela de configurações mostra **quantas dicas você gerou no mês** em cada modo.

---

## 7. Privacidade: onde ficam os dados

- **Arquivo de configuração:**
  - Windows: `%APPDATA%\Clawdy\clawdy.json`
  - Linux: `~/.config/Clawdy/clawdy.json`
- O **token do Google** e o **client_secret** são gravados **criptografados** com o cofre do sistema: DPAPI no Windows e libsecret/KWallet no Linux. Eles só funcionam no seu usuário e no seu computador.
- **Desconectar** nas configurações apaga o token local e revoga o acesso no Google. Você também pode revogar em [myaccount.google.com/permissions](https://myaccount.google.com/permissions).
- O escopo pedido é só `gmail.readonly`: o Clawdy **não envia, apaga nem marca** e-mails como lidos.
- **Nada do Claude roda em segundo plano.** Só o clique aciona o Claude Code. O que vai no prompt é o nome do app, o título da janela e o print, se você ligou a captura.
- As dicas salvas ficam **só na memória** por 10 minutos.

---

## 8. Solução de problemas

| Problema | Solução |
|---|---|
| "Gmail desconectado" toda semana | O app OAuth está "Em teste". Publique-o ([passo 2.3](#23-publicar-o-app-para-o-login-não-expirar-em-7-dias)) e reconecte |
| "Este cliente é do tipo Aplicativo da Web" | Crie um cliente do tipo **App para computador** ([passo 2.4](#24-criar-o-cliente-oauth-e-baixar-o-json)) |
| "Acesso bloqueado: o app não concluiu a verificação" | Adicione o seu e-mail em **Usuários de teste** ou publique o app |
| "O Google não enviou refresh_token" | Remova o Clawdy em [myaccount.google.com/permissions](https://myaccount.google.com/permissions) e conecte de novo |
| Modo A: "Claude Code não encontrado" | Instale ([passo 3](#3-instalar-e-logar-o-claude-code)) ou indique o caminho em Configurações |
| Modo A: "Claude Code sem login" | Rode `claude` num terminal e use `/login` |
| Modo A: "Demorou demais…" | A internet ou o Claude está lento. Tente de novo ou use o Modo B |
| Linux: fundo preto em volta do mascote | Ative um compositor (no GNOME/KDE já vem ligado; no XFCE: *Ajustes do gerenciador de janelas → Compositor*) |
| Linux: a dica fala de "app desconhecido" | Instale `x11-utils` (`sudo apt install x11-utils`). No **Wayland** a detecção não funciona: entre numa sessão "Xorg/X11" |
| O atalho não funciona | Outro programa já usa a combinação. Troque nas configurações |
| O mascote sumiu da tela (troca de monitor) | Use o atalho ou o menu da bandeja. Se a posição salva ficou fora da tela, ele volta sozinho para o canto inferior direito |

---

## 9. Estrutura do código

```
clawdy/
├── package.json · electron-builder.yml · README.md
├── .github/workflows/build.yml   # gera .exe/.AppImage/.deb no GitHub Actions
├── build/                        # icon.svg (desenho do Clawdy) e icon.png
├── scripts/make-icons.cjs        # gera os PNGs a partir do SVG
└── src/
    ├── assets/                   # icon.png e tray.png
    ├── main/                     # processo principal (Node.js)
    │   ├── main.js               # entrada: ciclo de vida, instância única
    │   ├── controller.js         # lógica central (clique, e-mails, balão)
    │   ├── ipc.js                # canais entre as telas e o processo principal
    │   ├── store.js              # configurações, criptografia, contadores
    │   ├── tray.js · shortcuts.js · autostart.js · constants.js
    │   ├── windows/              # mascote, balão e configurações
    │   ├── gmail/                # auth.js (OAuth+PKCE), poller.js, parse.js
    │   ├── context/              # activeWindow.js (Win32/koffi e X11/xprop), capture.js
    │   └── tips/                 # claudeCli.js, promptBuilder.js, modeA.js, modeB.js, cache.js
    ├── preload/                  # pontes seguras (contextIsolation + sandbox)
    └── renderer/                 # telas em HTML/CSS/JS puro
        ├── mascot/               # o personagem em SVG + animações CSS
        ├── bubble/               # balão de fala
        └── settings/             # tela de configurações
```

**Bibliotecas:** `electron`, `electron-builder`, `@googleapis/gmail`, `google-auth-library`, `electron-store` e `koffi`. O `koffi` chama a API do Windows para ler a janela ativa sem precisar compilar nada.

O mascote é um personagem original, um caranguejinho de "argila" terracota. Ele não usa nem imita o logo oficial do Claude.
