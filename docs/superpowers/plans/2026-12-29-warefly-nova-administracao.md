# Nova Administração — plano

**Goal:** central de administração com menu lateral, Visão geral e edição em painel.
**Architecture:** uma rota-moldura (`Administracao`) envolve `/admin/*` e `/cadastros/*`.
**Spec:** ../specs/2026-12-29-warefly-nova-administracao-design.md

## Global Constraints
- Mesmos endereços, permissões e RPCs. Só tokens existentes. Textos em PT-BR.
- Não tocar em `visual/Armazem*`, `visual/menu.ts` e `armazem.css` (alterações alheias em aberto).
- Sem commit sem pedido. E2E não roda (zera o banco local).

## Review Focus
- Quem não tem Administração e abre `/cadastros/*` continua vendo só a própria tela.
- `/admin/materiais` por não-admin continua recusado.
- Esc com `<select>` aberto no painel não fecha o painel.
- Erro ao salvar aparece dentro do painel, que continua aberto.
- Falha ao carregar pendências não derruba a Administração.

## Tarefas
- [ ] 1. `lib/admin.ts`: `GRUPOS_ADMIN`, `gruposVisiveis`, `abasVisiveis` (teste em `admin.test.ts`).
- [ ] 2. `pages/admin/Administracao.tsx`, `App.tsx`, `Layout.tsx`, `index.css` (teste da moldura).
- [ ] 3. `lib/pendencias.ts` e `pages/admin/VisaoGeral.tsx` (teste de `calcularPendencias`).
- [ ] 4. `components/Gaveta.tsx` (teste de Esc, foco e fechar).
- [ ] 5. Gaveta em Materiais, Unidades, Almoxarifados, Grupos, Equipes, Motivos, Usuários.
- [ ] 6. Ajustar e2e; typecheck, lint, testes, build e capturas com dados fictícios.
