---
title: "Nova Administração do Warefly aplicada: moldura, gavetas e como capturar sem banco"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 30, tokens: 283362 }
touches:
  - app/src/visual/Paineis.tsx
  - app/src/visual/armazem.css
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/menu.ts
  - app/src/visual/sap/VisaoSap.tsx
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/sap.css
  - MEMORIA_COMPARTILHADA.md
  - app/src/App.tsx
---

## Decided
- Rota-moldura pages/admin/Administracao.tsx envolve /admin/* e /cadastros/*; o menu vem de GRUPOS_ADMIN em lib/admin.ts. Criar e editar usam components/Gaveta.tsx.
- Para ver telas sem tocar no banco: subir o vite com VITE_SUPABASE_URL=http://fake.supabase.test, gravar a sessão falsa em localStorage['sb-fake-auth-token'] e responder as chamadas com context.route do Playwright (channel msedge).

## Tried and ruled out
- Scripts em Python: esta máquina não tem Python; usar node.

## Watch out
- .adm tem flex-wrap: wrap; em coluna (celular) precisa de nowrap, senão a página ganha rolagem lateral.
- Os E2E 01, 05, 07 e 10 foram ajustados e ainda não rodaram (o globalSetup zera o banco local).
