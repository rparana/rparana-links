# PRD: Gerenciador de Redirecionamentos Pessoais (`rparana.me`)

**Status:** Aprovado para Implementação  
**Última Atualização:** 2026-11-26  
**Domínio:** `rparana.me`  
**Stack Alvo:** Vue 3 + Vite + Tailwind CSS + Cloudflare Pages Functions + Workers KV  

---

## 1. Visão Geral do Projeto

* **Objetivo:** Criar um sistema leve de encurtamento e gerenciamento de links pessoais hospedado no domínio `rparana.me`, permitindo criar, editar, listar e excluir redirecionamentos dinamicamente através de uma interface administrativa.
* **Premissas de Arquitetura:** Custo zero (100% dentro do *Free Tier* da Cloudflare), baixa latência na *Edge* e base de dados minimalista (Key-Value).
* **Comportamento Atual a Preservar:** Qualquer acesso à raiz (`rparana.me/`) ou a rotas inexistentes deve realizar um redirecionamento `301` para o portfólio principal (`https://rafaelparana.me`).

### Escopo

* **Dentro do Escopo (v1):**
  * Redirecionamento na Edge para slugs cadastrados (`302`) e fallback para `https://rafaelparana.me` (`301`) na raiz ou em slugs não encontrados.
  * API REST em Cloudflare Pages Functions (`GET`, `POST`, `DELETE`) integrada ao `LINKS_KV`.
  * Painel administrativo SPA em Vue 3 (`/admin`) para listar, buscar, criar, editar, copiar e excluir links.
  * Configuração local via `wrangler.toml` para desenvolvimento com Workers KV.
* **Fora do Escopo (v1):**
  * Autenticação manual no código da aplicação (delegada integralmente ao Cloudflare Zero Trust / Access).
  * Multi-tenancy, cadastro de usuários ou analytics avançado com banco relacional.

---

## 2. Stack Tecnológica & Infraestrutura

* **Frontend (Painel Admin):** Vue 3 (Composition API + `<script setup>`), Vite, Tailwind CSS (estilização rápida e responsiva).
* **Backend / Edge Routing:** Cloudflare Pages Functions (JavaScript/TypeScript puro, sem dependências externas pesadas).
* **Banco de Dados:** Cloudflare Workers KV (Binding: `LINKS_KV`).
* **Autenticação / Segurança:** Delegada ao **Cloudflare Zero Trust (Access)** protegendo as rotas `/admin/*` e `/api/*` (não implementar autenticação manual no código).

---

## 3. Estrutura de Diretórios Esperada

```text
/
├── functions/
│   ├── [[path]].js          # Middleware/Handler global de redirecionamento na Edge
│   └── api/
│       └── links.js         # Endpoints REST (GET, POST, DELETE) para manipular o KV
├── src/
│   ├── App.vue              # Interface única do painel administrativo
│   ├── main.js              # Entrypoint do Vue
│   └── style.css            # Importação do Tailwind CSS
├── index.html               # HTML base do Vite
├── package.json
├── vite.config.js           # Deve conter base: '/admin/'
└── wrangler.toml            # Configuração local para testes com Wrangler/KV
```

---

## 4. Requisitos Funcionais (RF)

### RF01: Motor de Redirecionamento (`functions/[[path]].js`)

* **RF01.1:** Interceptar todas as requisições recebidas no domínio `rparana.me`.
* **RF01.2:** Se o `pathname` começar com `/admin` ou `/api/`, chamar `context.next()` para permitir o carregamento do painel Vue ou a execução da API.
* **RF01.3:** Extrair o `slug` do `pathname` (removendo barras iniciais e finais, ex.: `/linkedin/` -> `linkedin`).
* **RF01.4:** Se o `slug` não for vazio, consultar `env.LINKS_KV.get(slug)`:
  * **Se encontrado:** Retornar `Response.redirect(destinationUrl, 302)` (usar `302` para evitar cache permanente no navegador caso o link seja editado posteriormente).
* **RF01.5:** Se o `slug` for vazio (raiz) ou não for encontrado no KV, retornar `Response.redirect('https://rafaelparana.me', 301)`.

### RF02: API de Gerenciamento (`functions/api/links.js`)

* **RF02.1 — Listar Links (`GET /api/links`):**
  * Listar todas as chaves armazenadas no `LINKS_KV` usando `env.LINKS_KV.list()`.
  * Para cada chave, obter o valor correspondente (`env.LINKS_KV.get(key.name)`).
  * Retornar JSON no formato:
    ```json
    [
      { "slug": "github", "url": "https://github.com/rparana" }
    ]
    ```
    com status HTTP `200`.

* **RF02.2 — Criar ou Atualizar Link (`POST /api/links`):**
  * Receber payload JSON: `{ "slug": "string", "url": "string" }`.
  * **Validações obrigatórias:**
    * Sanitizar `slug` (`lowercase`, apenas letras, números, hífens e underscores `[a-z0-9-_]`; remover barras).
    * Rejeitar com HTTP `400` se o `slug` resultante for vazio ou inválido.
    * Bloquear slugs reservados (`admin`, `api`), retornando HTTP `400`.
    * Validar se `url` é uma URL HTTP/HTTPS válida usando `new URL(url)` (garantindo protocolo `http:` ou `https:`); caso contrário, retornar HTTP `400`.
  * Salvar no KV via `await env.LINKS_KV.put(slug, url)`.
  * Retornar status HTTP `201` com o objeto salvo: `{ "slug": "<slug>", "url": "<url>" }`.

* **RF02.3 — Excluir Link (`DELETE /api/links?slug=<slug>`):**
  * Validar a presença do query param `slug` (retornar HTTP `400` se ausente).
  * Remover do KV via `await env.LINKS_KV.delete(slug)`.
  * Retornar status HTTP `200` com `{ "deleted": true }`.

### RF03: Interface Administrativa em Vue 3 (`src/App.vue`)

* **RF03.1:** Configurar `vite.config.js` com `base: '/admin/'` para que os assets do build não colidam com slugs na raiz.
* **RF03.2 — Formulário de Criação/Edição:**
  * Campo de texto para o **Slug** (exibindo prefixo visual `rparana.me/`).
  * Campo de URL para o **Destino** (`https://...`).
  * Botão de submit com estado de *loading* e feedback visual (toast ou alerta) de sucesso/erro.
* **RF03.3 — Listagem de Links Ativos:**
  * Tabela ou lista de cards exibindo: Slug, URL de destino (truncada se muito longa) e ações rápidas.
  * **Ações por item:**
    * **Copiar Link:** Copia `https://rparana.me/<slug>` para a área de transferência com feedback visual (`"Copiado!"`).
    * **Editar:** Preenche o formulário superior com os dados do item selecionado para sobrescrita rápida.
    * **Excluir:** Solicita confirmação simples (`confirm()`) e dispara `DELETE /api/links?slug=<slug>`.
* **RF03.4:** Incluir campo de busca/filtro local instantâneo por `slug` ou `url` de destino.

---

## 5. Requisitos Não-Funcionais (RNF)

* **RNF01 (Performance):** Nenhuma dependência externa pesada no backend; apenas APIs Web Standard suportadas pelo Cloudflare Workers Runtime.
* **RNF02 (Ambiente Local):** Configurar `wrangler.toml` com um namespace KV de preview/desenvolvimento (`LINKS_KV`) para que seja possível rodar o projeto localmente via `npx wrangler pages dev -- npm run dev`.
* **RNF03 (UI/UX):** Design limpo, minimalista, com suporte a Dark Mode (baseado na preferência do sistema ou toggle simples) e responsivo para uso via mobile.

---

## 6. Critérios de Aceite (Definition of Done)

1. O comando `npm run build` gera o bundle do Vue na pasta `dist/` sem erros, com referências de assets apontando para `/admin/assets/...`.
2. Acessar `rparana.me/` ou `rparana.me/rota-inexistente` redireciona com HTTP `301` para `https://rafaelparana.me`.
3. Acessar `rparana.me/github` (após cadastrado) redireciona com HTTP `302` para a URL configurada.
4. Acessar `rparana.me/admin` carrega a SPA em Vue 3 e permite listar, criar, editar, copiar e excluir links persistidos no Workers KV.
5. Tentativas de criar slugs chamados `admin` ou `api` são rejeitadas pela API com HTTP `400`.
