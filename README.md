# Home Page

Uma página inicial (New Tab) personalizada e minimalista para o navegador Brave, desenvolvida como uma extensão **Manifest V3**.

## Objetivo

Substituir a página padrão de nova aba (`brave://newtab`) por uma alternativa leve, rápida e eficiente em recursos, eliminando a necessidade de manter servidores locais rodando ou portas abertas em segundo plano.

## Como funciona

O projeto é construído como uma **SPA (Single Page Application)** estática usando SvelteKit (`adapter-static`), TypeScript e Tailwind CSS.

1. **Build estático:** Ao compilar o projeto, todos os arquivos HTML, CSS e JavaScript são gerados localmente na pasta `build/`, sem dependência de backend.
2. **Arquitetura de extensão (Manifest V3):** A pasta `build/` contém o `manifest.json` que instrui o navegador a substituir a nova aba pelo `index.html` gerado.
3. **Execução segura (CSP):** Um script de pós-build ajusta os scripts de inicialização para atender à Content Security Policy (CSP) exigida pelo Manifest V3, garantindo que tudo rode apenas como módulos locais.

## Como usar

1. Compile o projeto:
   ```bash
   npm run build
   ```
2. No Brave, acesse `brave://extensions`.
3. Ative o **Developer mode** (Modo do desenvolvedor) no canto superior direito.
4. Clique em **Load unpacked** (Carregar sem compactação) e selecione a pasta `build/`.
5. Abra uma nova aba (`Ctrl+T`) para visualizar a página.

Sempre que atualizar o código, basta rodar `npm run build` novamente e clicar em **Reload** no card da extensão em `brave://extensions`.
