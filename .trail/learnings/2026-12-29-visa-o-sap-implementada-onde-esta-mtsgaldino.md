---
title: "Visão SAP implementada: onde está e armadilhas"
author: MTsGaldino-DEV
date: 2026-12-29
branch: feat/perfis-permissoes
cost: { minutes: 21, tokens: 333449 }
touches:
  - app/src/visual/Armazem.test.tsx
  - app/src/visual/Armazem.tsx
  - app/src/visual/PilulaVisao.tsx
  - app/src/visual/armazem.css
  - app/src/visual/sap/sap.css
  - app/src/visual/visao.test.ts
  - app/src/visual/visao.ts
  - app/src/visual/sap/GradeAlv.tsx
  - app/src/visual/sap/VisaoSap.test.tsx
  - app/src/visual/sap/VisaoSap.tsx
---

## Decided
- Visão SAP (ZWF01–ZWF07) implementada: telas são funções puras em app/src/visual/sap/telas.ts; VisaoSap só desenha; Armazem.tsx continua dono de gaveta, janela e guia, por isso alternar não perde o formulário.
- Conferência na tela sem banco: Vite temporário com um plugin que troca DadosArmazem, SessaoContext, CatalogoContext e lib/supabase por falsos, e Playwright com channel msedge. O app/.env aponta para o banco online.

## Tried and ruled out
- npx playwright: o navegador da versão do projeto não está baixado; o Edge instalado resolve.

## Watch out
- Vitest roda zero testes ("Cannot read properties of undefined (reading config)") se o terminal está em c:\ minúsculo. Entrar com cd /c/APPWEB && cd warefly/app.
- index.css dá width:100% e altura mínima a todo input e select: tela densa precisa anular.
- .pilula span vence .pilula-fundo: o fundo da pílula ativa fica com largura zero. Na pílula de visão foi corrigido; no menu da panorâmica continua assim.
