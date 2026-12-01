# SECURITY_AND_PRIVACY — Segurança Local, Integridade de Dados e Limites com o Jogo

---

## 1. Segurança do Servidor Local

Mesmo rodando apenas na máquina do usuário, um servidor HTTP local pode ser alvo de páginas maliciosas abertas em outras abas do navegador (CSRF, DNS Rebinding, XSS via conteúdo externo). Por isso aplicamos endurecimento desde a Fase 1:

1. **Bind restrito em loopback:** o servidor `Axum` escuta exclusivamente em `127.0.0.1:8080` (nunca `0.0.0.0` por padrão, evitando exposição na rede local Wi-Fi/LAN).
2. **Proteção contra DNS Rebinding e origens externas:**
   - Validar header `Host` aceitando apenas `localhost:<port>` e `127.0.0.1:<port>`;
   - Configurar **CORS restritivo** permitindo apenas a própria origem local (`http://localhost:8080` / `http://127.0.0.1:8080`) e bloquear requisições `POST/PUT/DELETE` vindas de origens externas suspeitas (verificação de `Origin`/`Sec-Fetch-Site`).
3. **Validação estrita de entradas e proteção contra JSON malicioso:**
   - Limite de tamanho de payload em importações e editor;
   - Rejeição explícita de chaves perigosas em objetos JSON importados (`__proto__`, `constructor`, `prototype`);
   - Validação de tipos, faixas numéricas (`0 <= qty <= 9999`) e parâmetros SQL 100% preparados (*parameterized queries* — zero interpolação de SQL).
4. **Sanitização de conteúdo externo (XSS):**
   - Textos e resumos trazidos da Wiki (`wiki.warframe.com`), Drop Tables ou Market jamais são inseridos via `innerHTML` cru: passam por **escapamento HTML estrito** / textContent ou allowlist mínima segura antes de ir para o DOM.
5. **Proteção contra Path Traversal:** rotas que servem ou gravam backups/ativos resolvem caminhos canônicos e validam que permanecem dentro do diretório autorizado.

---

## 2. Privacidade e Proteção dos Dados do Usuário

1. **100% Local-first e Zero Telemetria:**
   - O Arquivo Prime não coleta analytics, não envia dados do seu inventário, histórico ou preferências para nenhum servidor de terceiros;
   - As únicas comunicações externas são consultas de leitura às fontes públicas do jogo (`PublicExport`, Drop Tables, Wiki, `warframe.market` v2 e WorldState), desativáveis via **Modo Estritamente Offline**.
2. **Isolamento físico e Backups Automáticos:**
   - `usuario.db` isolado de `catalogo.db` e `cache.db`;
   - Rotina automática de backup (usando SQLite `VACUUM INTO` ou snapshot consistente em arquivo com verificação de integridade) salva em `backups/` com retenção rotacionada (ex.: últimos 10 backups) antes de migrações, upgrades de schema e importações que substituam dados;
   - **Confirmação explícita:** nenhuma operação destrutiva (substituir inventário na importação, restaurar padrão do Mapa Estelar ou limpar o `localStorage` legado após migração) acontece sem resumo prévio dos itens afetados e confirmação do usuário.

---

## 3. Posição Transparente Sobre os Termos de Uso da Digital Extremes

Seguindo a política oficial da Digital Extremes (Warframe Support / EULA / Terms of Use):

- **Sem garantias absolutas:** não afirmamos que nenhuma ferramenta é *"100% segura"*. A própria Digital Extremes deixa claro que o uso de aplicativos e ferramentas externas em paralelo com o Warframe ocorre **por conta e risco do jogador**.
- **Arquitetura estritamente externa (Zero interferência com o cliente do jogo):**
  Para minimizar riscos técnicos ao máximo e respeitar o jogo:
  - **Não lê nem escreve** na memória RAM do processo do Warframe;
  - **Não injeta** DLLs, hooks gráficos, overlays dentro do processo ou camadas de DX/Vulkan;
  - **Não intercepta** tráfego de rede / pacotes TLS nem lê tokens de sessão/autenticação da sua conta;
  - **Não automatiza** cliques, teclas, macros ou ações dentro do jogo;
  - Funciona inteiramente com o jogo fechado ou aberto em uma janela/tela separada, consumindo apenas fontes públicas oficiais e entradas manuais/JSON do próprio jogador.
- **Sobre OCR futuro (Fase 8 / Pós-1.0):**
  Qualquer eventual experimento com captura de tela e OCR local em telas de recompensa de Fissura permanecerá **adiado para a Fase 8**, condicionado a: (a) não usar hooks no cliente do jogo (apenas APIs de captura do próprio SO), (b) confirmação técnica em Linux Wayland/X11 e Windows, e (c) reavaliação específica das regras vigentes da Digital Extremes na ocasião.
