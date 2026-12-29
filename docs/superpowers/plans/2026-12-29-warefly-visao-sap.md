# Visão SAP alternável — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alternar o Início entre a visão panorâmica e uma visão estilo SAP GUI clássico por um botão em pílula.

**Architecture:** Funções puras (`sap/telas.ts`) transformam os dados do `useDados()` em colunas, linhas e ações por transação; `sap/VisaoSap.tsx` é o único componente que as desenha. `Armazem.tsx` continua dono de janela, gaveta e guia, e só troca o conteúdo do palco.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Vitest 5 + Testing Library, CSS com tokens. Nenhuma dependência nova.

**Spec:** [docs/superpowers/specs/2026-12-29-warefly-visao-sap-design.md](../specs/2026-12-29-warefly-visao-sap-design.md)

## Global Constraints

- Sem mudança de banco, RPC, permissão ou regra. Janelas de documento e formulários não mudam.
- Cada ação mantém a condição de cargo de hoje; nenhum cargo vê o que não vê hoje.
- A panorâmica é a padrão e não muda de comportamento. Escolha salva em `localStorage['warefly:visao']`.
- Textos em PT-BR; datas dd/mm/aaaa; números `toLocaleString('pt-BR')`; códigos em IBM Plex Mono.
- Cores, fontes e medidas pelos tokens de `design-system/tokens/`; nada de hex ou px em `.tsx`/`.ts`.
- Tabelas em `<table>`, sem animação por linha.
- Comandos rodam em `app/`. E2E **não** roda sem autorização (zera o banco local).
- Há arquivos não versionados de outras tarefas: `git add` só dos arquivos da tarefa.
- Commit só com autorização de Matheus, sempre com a mensagem exata, sem nada antes ou depois:
  `printf '%s' 'Corrigimos alguns erros e melhoramos a experiência geral. Até breve, Matheus' > ../.git/MSG_WAREFLY && git commit -F ../.git/MSG_WAREFLY`

## Review Focus

1. Busca sem acento (`aluminio`) acha `alumínio`. (Task 2)
2. Texto começando com `=`, `+`, `-` ou `@` não vira fórmula no CSV aberto no Excel. (Task 2)
3. Alternar a visão com um formulário aberto mantém o que foi digitado. (Task 7)
4. F2, Enter ou duplo clique com janela, gaveta ou guia aberta não trocam o que está aberto. (Task 6)
5. Linha marcada que some pela busca ou recarga não pode ser exibida nem impressa. (Task 6)

## Arquivos

| Arquivo (em `app/src/`) | Papel |
|---|---|
| `visual/menu.ts` | Menu por cargo (sai de `Armazem.tsx`) |
| `visual/visao.ts`, `visual/PilulaVisao.tsx` | Escolha da visão e a pílula |
| `visual/sap/transacoes.ts` | Códigos ZWF e campo de comando |
| `visual/sap/grade.ts` | Busca, ordenação, CSV |
| `visual/sap/telas.ts` | Colunas, linhas e ações de cada transação |
| `visual/sap/GradeAlv.tsx`, `VisaoSap.tsx`, `sap.css` | Desenho |
| `visual/sap/dadosDeTeste.ts` | Dados fixos dos testes |
| `lib/baixar.ts` | Download de CSV (sai de `Logs.tsx`) |

---

### Task 1: Menu por cargo e transações

**Files:**
- Create: `app/src/visual/menu.ts`, `app/src/visual/sap/transacoes.ts`, `app/src/visual/sap/dadosDeTeste.ts`
- Modify: `app/src/visual/Armazem.tsx:15-24,52-60`
- Test: `app/src/visual/sap/transacoes.test.ts`

**Interfaces:**
- Consumes: `Poderes` (`../DadosArmazem`), `RECURSOS` (`../modelo`).
- Produces:
  - `type AbaMenu` (os 7 valores de hoje), `menuDoCargo(p: Poderes): { tipo: AbaMenu; rotulo: string }[]`
  - `type CodigoTransacao = 'ZWF01' | … | 'ZWF07'`; `type Transacao = { codigo: CodigoTransacao; aba: AbaMenu; nome: string }`
  - `transacoesDoCargo(p: Poderes): Transacao[]` (ordem do código)
  - `resolverComando(texto: string, p: Poderes): { ok: true; transacao: Transacao } | { ok: false; aviso: string }`
  - `dadosDeTeste.ts`: `poderes(p?)`, `ADMIN`, `OPERADOR_211`, `OPERADOR_BASE`, `EQUIPE`

Mapa fixo: ZWF01 estoque, ZWF02 solicitacoes, ZWF03 despachos, ZWF04 separacao, ZWF05 reservas, ZWF06 equipes, ZWF07 divergencias; `nome` = rótulo do menu atual.

- [ ] **Step 1: Criar `dadosDeTeste.ts`**

```ts
import type { Poderes } from '../DadosArmazem'

export const poderes = (p: Partial<Poderes> = {}): Poderes => ({
  opera211: false, aprova: false, gestao: false, bases: [], locais: [], veReservas: false,
  importaReservas: false, veDivergencias: false, ehEquipe: false, supervisiona: [], ehAdmin: false, ...p,
})
export const ADMIN = poderes({ opera211: true, aprova: true, gestao: true, bases: ['ITN'], locais: ['211', 'ITN'], veReservas: true, importaReservas: true, veDivergencias: true, ehAdmin: true })
export const OPERADOR_211 = poderes({ opera211: true, locais: ['211'], veReservas: true, veDivergencias: true })
export const OPERADOR_BASE = poderes({ bases: ['ITN'], locais: ['ITN'] })
export const EQUIPE = poderes({ ehEquipe: true, locais: ['ITN'] })
```

- [ ] **Step 2: Escrever o teste que falha**

```ts
const codigos = (p: Poderes) => transacoesDoCargo(p).map((t) => t.codigo)

it('mostra a cada cargo o mesmo que o menu de hoje', () => {
  expect(codigos(ADMIN)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF04', 'ZWF05', 'ZWF06', 'ZWF07'])
  expect(codigos(OPERADOR_BASE)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF06'])
  expect(codigos(EQUIPE)).toEqual(['ZWF01'])
  expect(menuDoCargo(OPERADOR_BASE).map((m) => m.tipo)).toEqual(['solicitacoes', 'despachos', 'estoque', 'equipes'])
})

it('resolve o comando com ou sem /n, sem ligar para caixa e espaços', () => {
  for (const texto of ['ZWF03', ' zwf03 ', '/nzwf03', '/N ZWF03']) {
    expect(resolverComando(texto, ADMIN)).toMatchObject({ ok: true, transacao: { codigo: 'ZWF03' } })
  }
})

it('explica por que não abriu', () => {
  expect(resolverComando('zwf99', ADMIN)).toEqual({ ok: false, aviso: 'Transação ZWF99 não existe.' })
  expect(resolverComando('ZWF07', EQUIPE)).toEqual({ ok: false, aviso: 'Sem acesso à transação ZWF07.' })
})
```

- [ ] **Step 3:** `npx vitest run src/visual/sap/transacoes.test.ts` — Expected: FAIL (módulos não existem).
- [ ] **Step 4: Implementar** `menu.ts` movendo `MENU` e o filtro de `Armazem.tsx` sem mudar a regra, depois `transacoes.ts`. Em `Armazem.tsx`, `const menu = menuDoCargo(poderes)` e `AbaMenu` importado.
- [ ] **Step 5:** `npx vitest run src/visual/sap/transacoes.test.ts && npm run typecheck` — Expected: PASS, sem erros.
- [ ] **Step 6: Commit** (se autorizado) `menu.ts`, `sap/`, `Armazem.tsx`.

---

### Task 2: Busca, ordenação e CSV

**Files:**
- Create: `app/src/visual/sap/grade.ts`, `app/src/lib/baixar.ts`
- Modify: `app/src/pages/admin/Logs.tsx:43-52`
- Test: `app/src/visual/sap/grade.test.ts`

**Interfaces:**
- Consumes: `dataOrdenavel` (`../modelo`).
- Produces:

```ts
export type Valor = string | number
export type Coluna = { id: string; titulo: string; num?: boolean; data?: boolean; mono?: boolean }
export type LinhaBase = { id: string; celulas: Record<string, Valor>; busca?: string }
export type Ordem = { coluna: string; sentido: 1 | -1 } | null
export function textoDe(v: Valor): string                       // número em pt-BR
export function filtrar<L extends LinhaBase>(linhas: L[], busca: string): L[]
export function ordenar<L extends LinhaBase>(linhas: L[], colunas: Coluna[], ordem: Ordem): L[]
export function proximaOrdem(atual: Ordem, coluna: string): Ordem // crescente → decrescente → nenhuma
export function paraCsv(colunas: Coluna[], linhas: LinhaBase[]): string // ';' e '\r\n'
```
`lib/baixar.ts`: `export function baixar(nome: string, texto: string): void` — a função de `Logs.tsx`, movida sem mudança.

- [ ] **Step 1: Teste que falha**

```ts
const colunas: Coluna[] = [{ id: 'm', titulo: 'Material' }, { id: 's', titulo: 'Saldo', num: true }, { id: 'd', titulo: 'Data', data: true }]
const linhas = [
  { id: 'a', celulas: { m: 'Cabo de alumínio', s: 4200, d: '01/12/2026 08:00' } },
  { id: 'b', celulas: { m: 'Alça', s: 38, d: '02/01/2026 08:00' } },
  { id: 'c', celulas: { m: 'Elo', s: '—', d: '' }, busca: '123456' },
]
const ids = (l: LinhaBase[]) => l.map((x) => x.id)

it('busca sem ligar para acento, caixa, e acha pelo texto extra', () => {
  expect(ids(filtrar(linhas, 'ALUMINIO'))).toEqual(['a'])
  expect(ids(filtrar(linhas, '4.200'))).toEqual(['a'])
  expect(ids(filtrar(linhas, '123456'))).toEqual(['c'])
  expect(ids(filtrar(linhas, '  '))).toEqual(['a', 'b', 'c'])
})

it('ordena número, data e texto; sem número fica no fim nos dois sentidos', () => {
  expect(ids(ordenar(linhas, colunas, { coluna: 's', sentido: 1 }))).toEqual(['b', 'a', 'c'])
  expect(ids(ordenar(linhas, colunas, { coluna: 's', sentido: -1 }))).toEqual(['a', 'b', 'c'])
  expect(ids(ordenar(linhas.slice(0, 2), colunas, { coluna: 'd', sentido: 1 }))).toEqual(['b', 'a'])
  expect(ids(ordenar(linhas, colunas, { coluna: 'm', sentido: 1 }))).toEqual(['b', 'a', 'c'])
  expect(ids(ordenar(linhas, colunas, null))).toEqual(['a', 'b', 'c'])
})

it('o clique no cabeçalho alterna os três estados', () => {
  const um = proximaOrdem(null, 's')
  expect(um).toEqual({ coluna: 's', sentido: 1 })
  expect(proximaOrdem(um, 's')).toEqual({ coluna: 's', sentido: -1 })
  expect(proximaOrdem({ coluna: 's', sentido: -1 }, 's')).toBeNull()
  expect(proximaOrdem(um, 'm')).toEqual({ coluna: 'm', sentido: 1 })
})

it('gera CSV que o Excel abre sem executar fórmula', () => {
  const csv = paraCsv(colunas.slice(0, 2), [
    { id: 'x', celulas: { m: '=1+1', s: -5 } },
    { id: 'y', celulas: { m: 'Cabo; "16"', s: 1000 } },
  ])
  expect(csv).toBe("Material;Saldo\r\n'=1+1;-5\r\n\"Cabo; \"\"16\"\"\";1.000")
})
```

- [ ] **Step 2:** `npx vitest run src/visual/sap/grade.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar.** Busca: `normalize('NFD')` sem `\p{Diacritic}`. Texto: `localeCompare(…, 'pt-BR', { numeric: true })`. CSV: apóstrofo só em `string` que começa com `= + - @`; aspas quando há `;`, `"` ou quebra de linha. Mover `baixar` e importar em `Logs.tsx`.
- [ ] **Step 4:** `npx vitest run src/visual/sap/grade.test.ts && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** (se autorizado).

---

### Task 3: Telas ZWF01 Estoque e ZWF02 Solicitações

**Files:**
- Create: `app/src/visual/sap/telas.ts`
- Modify: `app/src/visual/sap/dadosDeTeste.ts`
- Test: `app/src/visual/sap/telas.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 2; `nivelDoItem`, `aCaminho`, `nomeLocal`, `capacidade`, `filaDoCargo` (`../modelo`); `TEXTO_NIVEL`, `TEXTO_CAPACIDADE`, `ROTULO_SITUACAO` (`../rotulos`); tipos `ConteudoJanela`, `ConteudoGaveta` (`import type` de `../Paineis`) e `DocumentoGuia` (`import type` de `../Guia`).
- Produces:

```ts
export type Alvo = { janela: ConteudoJanela } | { gaveta: ConteudoGaveta } | { rota: string }
export type Linha = LinhaBase & { tom?: 'ok' | 'atencao' | 'alerta'; exibir?: Alvo; guia?: DocumentoGuia }
export type Tela = {
  titulo: string; colunas: Coluna[]; linhas: Linha[]; acoes: { rotulo: string; alvo: Alvo }[]
  rotuloOpcao: string; opcoes: { id: string; rotulo: string }[]; opcao: string; vazio: string
}
export type ContextoTela = Pick<DadosArmazem, 'estoques' | 'solicitacoes' | 'despachos' | 'retiradas' | 'equipes' | 'colaboradores' | 'divergencias' | 'reservas' | 'reservasArquivadas' | 'contagens'> & { poderes: Poderes }
export function montarTela(codigo: CodigoTransacao, opcao: string | null, ctx: ContextoTela): Tela
// dadosDeTeste.ts
export function ctxDeTeste(p?: Partial<ContextoTela>): ContextoTela   // poderes padrão: ADMIN
```
`opcao` nula ou não permitida = primeira de `opcoes`; sem opções, `opcao === ''`. Códigos ainda não feitos lançam `Error` até as Tasks 4 e 5.

**ZWF01** — título `Estoque por material`; `rotuloOpcao` `Local`; `opcoes` = `poderes.locais` (`id` código, `rotulo` `nomeLocal`). Nunca ler `estoques[x]` fora dessa lista. Colunas: `codigo` Material (mono), `descricao` Descrição, `un` UN, `saldo` Saldo (num), `minimo` Mínimo (num; `'—'` se ≤ 0), `caminho` A caminho (num), `situacao` Situação (`TEXTO_NIVEL`). Linha: `id` = código; `tom` abaixo→`alerta`, proximo→`atencao`, ok→`ok`; `exibir` janela `local`. Ordem inicial: abaixo, próximo, ok. Ações, nesta ordem: contagem (se existe contagem do local ou `poderes.gestao`; rótulo `Contagem <codigo>` ou `Contagem de inventário`; janela `contagem`), `Histórico de inventários` (janela `inventarios`), `Todos os locais` (janela `estoqueLocais`, só se `locais` tem `'211'`). Vazio: `Sem inventário lançado neste local. Lance a contagem de inventário.`; sem locais: `Nenhum estoque liberado para você. Peça à gestão do almoxarifado.`

**ZWF02** — título `Solicitações de material`; linhas de `filaDoCargo(solicitacoes, poderes)`. Colunas: `numero` Documento (mono), `base` Base (`nomeLocal`), `aberta` Aberta (data), `materiais` Materiais (num), `atendimento` Atendimento (`TEXTO_CAPACIDADE[capacidade(s)]`), `situacao` Situação (`Devolvida pelo 211` se `devolucao`, senão `ROTULO_SITUACAO`). `tom`: devolvida→`alerta`; aprovada→`ok`; senão completo→`ok`, parcial→`atencao`, nenhum→`alerta`. `exibir` janela `analise`. Ações: `Nova solicitação` (só se `poderes.bases.length > 0`; janela `novaSolicitacao`), `Histórico de solicitações` (janela `historico`). Vazio: `Nenhuma solicitação na fila.`

- [ ] **Step 1: Acrescentar `ctxDeTeste` a `dadosDeTeste.ts`** com exatamente estes dados (completar os campos obrigatórios dos tipos com texto `Teste`, `0` ou lista vazia):
  - `estoques['211']`: `100234` Cabo de alumínio, M, saldo 4200, mínimo 1000; `100981` Conector perfurante, UN, saldo 38, mínimo 50. `estoques.ITN`: `103310` Elo fusível, UN, saldo 5, mínimo 0.
  - `solicitacoes`, base ITN, um item de `100234` (`materialId: 'm1'`, `solicitado: 10`, `disponivel: 10`, `decisao: 'Aprovado'`): `s1` `PED-000001` `aguardando`, `aprovado: 10`; `s2` `PED-000002` `aprovada`, `aprovado: 4`; `s3` `PED-000003` `enviada`. `aberta: '28/12/2026 09:00'`.
  - `despachos`: `d1` `REM-000001`, ITN, `saida: '28/12/2026 09:00'`, `veiculo: 'ABC1D23'`, item `100234` qtd 6, `ativo: true`, `conferido: 0`.
  - `retiradas`: `r1` `SAI-000001`, `equipe: 'e1'`, `local: '211'`, `retiradoPor: '123'`, `data: '29/12/2026 10:00'`, um item qtd 2, sem guia.
  - `equipes`: `e1` código `GV-01`, `tipo: 'Moto'`, `integrantes: ['123']`, `bases: ['ITN']`, `placa: ''`, `origem: 'ITN'`. `colaboradores`: `123` `Pessoa Teste`.
  - `divergencias`: `v1`, `despacho: 'REM-000001'`, ITN, Cabo de alumínio, motivo `Falta`, `qtd: '2 M'`, `dias: 1`.
  - `reservas`: `900001`, `aberta: '01/12/2026'`, `dias: 28`, um item autorizado 100, retirado 25. `reservasArquivadas` e `contagens`: vazias.

- [ ] **Step 2: Teste que falha**

```ts
const rotulos = (t: Tela) => t.acoes.map((a) => a.rotulo)

it('estoque: pior nível primeiro, com mínimo, a caminho e situação', () => {
  const t = montarTela('ZWF01', null, ctxDeTeste())
  expect(t.opcao).toBe('211')
  expect(t.linhas.map((l) => l.id)).toEqual(['100981', '100234'])
  expect(t.linhas[0].tom).toBe('alerta')
  expect(montarTela('ZWF01', 'ITN', ctxDeTeste()).linhas[0].celulas).toMatchObject({ minimo: '—', caminho: 0 })
  expect(rotulos(t)).toEqual(['Contagem de inventário', 'Histórico de inventários', 'Todos os locais'])
})

it('estoque: local sem permissão não vaza', () => {
  const t = montarTela('ZWF01', '211', ctxDeTeste({ poderes: OPERADOR_BASE }))
  expect(t.opcao).toBe('ITN')
  expect(t.linhas.map((l) => l.id)).toEqual(['103310'])
  expect(rotulos(t)).toEqual(['Histórico de inventários'])
  const nenhum = montarTela('ZWF01', null, ctxDeTeste({ poderes: poderes() }))
  expect(nenhum.linhas).toEqual([])
  expect(nenhum.vazio).toContain('Nenhum estoque liberado')
})

it('solicitações: fila do cargo e nova só para quem opera base', () => {
  const admin = montarTela('ZWF02', null, ctxDeTeste())
  expect(admin.linhas.map((l) => l.id)).toEqual(['s1', 's2'])
  expect(admin.linhas[0].exibir).toEqual({ janela: { tipo: 'analise', id: 's1' } })
  const op = montarTela('ZWF02', null, ctxDeTeste({ poderes: OPERADOR_211 }))
  expect(op.linhas.map((l) => l.id)).toEqual(['s2'])
  expect(rotulos(op)).toEqual(['Histórico de solicitações'])
})
```

- [ ] **Step 3:** `npx vitest run src/visual/sap/telas.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implementar** `montarTela` com uma função por transação num mapa por código.
- [ ] **Step 5:** `npx vitest run src/visual/sap/telas.test.ts && npm run typecheck` — Expected: PASS.
- [ ] **Step 6: Commit** (se autorizado).

---

### Task 4: Telas ZWF03 Despachos e ZWF04 Separação

**Files:**
- Modify: `app/src/visual/sap/telas.ts`
- Test: `app/src/visual/sap/telas.test.ts`

**Interfaces:**
- Consumes: Task 3; `colaborador`, `consolidarSeparacao`, `RECURSOS` (`../modelo`).
- Produces: os códigos `ZWF03` e `ZWF04` em `montarTela`.

**ZWF03** — título `Despachos`; `rotuloOpcao` `Lista`; `opcoes` `local` `Retirada no local` (primeira), `bases` `Para bases`.
- `local`: `numero` Documento, `equipe` Equipe (código ou `—`), `retirado` Retirado por (nome do colaborador ?? `retiradoPorNome` ?? matrícula), `local` Local, `data` Data (data), `materiais` Materiais (num), `guia` Guia: `Estornada` se `canceladoEm`, `Anexada`, ou `Falta` (`tom: 'atencao'`). `exibir` janela `retirada`; `guia` `{ tipo: 'retirada', retirada }`. Ações: `Nova retirada` (se `opera211 || bases.length > 0`; janela `novaRetirada`), `Histórico de retiradas`.
- `bases`: `numero`, `destino` Destino, `saida` Saída (data), `veiculo` Veículo, `materiais` (num), `guia` `Anexada`/`Falta`, `status` Status: `Divergência` (`alerta`), `Recebido` (`ok`), `Em trânsito` (`atencao`). `exibir` janela `despacho`; `guia` `{ tipo: 'despacho', despacho }`. Ações: `Novo despacho para base` (se `opera211 && RECURSOS.despachoAvulso`; janela `novoDespacho`).
- Vazios: `Nenhuma retirada no local.` / `Nenhum despacho para base nos últimos 90 dias.`

**ZWF04** — título `Separação no 211`; `rotuloOpcao` `Ver`; `opcoes` `solicitacao` `Por solicitação`, `material` `Por material`. Fonte: `filaDoCargo`.
- `solicitacao`: aprovadas primeiro, depois aguardando. `numero`, `base`, `aberta` (data), `materiais` (itens com `aprovado > 0`, num), `situacao` `Separar` (`ok`) / `Aguardando aprovação` (`atencao`). `exibir` janela `analise`.
- `material`: de `consolidarSeparacao`. `codigo` Material, `descricao`, `un`, `total` Total (num), `bases` Bases (`ITN 4 · GVS 2`). Sem `exibir`.
- Ação nas duas: `Estoque por local` (janela `estoqueLocais`). Vazio: `Nada aprovado esperando despacho.`

- [ ] **Step 1: Teste que falha**

```ts
it('despachos: começa na retirada, com as mesmas ações do painel de saída', () => {
  const t = montarTela('ZWF03', null, ctxDeTeste())
  expect(t.opcao).toBe('local')
  expect(t.linhas[0].celulas).toMatchObject({ numero: 'SAI-000001', equipe: 'GV-01', retirado: 'Pessoa Teste', local: '211 Geral', guia: 'Falta' })
  expect(t.linhas[0].guia).toMatchObject({ tipo: 'retirada' })
  expect(rotulos(t)).toEqual(['Nova retirada', 'Histórico de retiradas'])
  const b = montarTela('ZWF03', 'bases', ctxDeTeste())
  expect(b.linhas[0].celulas).toMatchObject({ numero: 'REM-000001', status: 'Em trânsito' })
  expect(rotulos(b)).toEqual(['Novo despacho para base'])
  expect(rotulos(montarTela('ZWF03', 'bases', ctxDeTeste({ poderes: OPERADOR_BASE })))).toEqual([])
})

it('separação: por solicitação e por material', () => {
  const s = montarTela('ZWF04', null, ctxDeTeste())
  expect(s.linhas.map((l) => [l.id, l.celulas.situacao])).toEqual([['s2', 'Separar'], ['s1', 'Aguardando aprovação']])
  const m = montarTela('ZWF04', 'material', ctxDeTeste())
  expect(m.linhas[0].celulas).toMatchObject({ codigo: '100234', total: 4, bases: 'ITN 4' })
  expect(m.linhas[0].exibir).toBeUndefined()
})
```

- [ ] **Step 2:** `npx vitest run src/visual/sap/telas.test.ts` — Expected: FAIL nos dois novos.
- [ ] **Step 3: Implementar** as duas telas.
- [ ] **Step 4:** `npx vitest run src/visual/sap/telas.test.ts && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** (se autorizado).

---

### Task 5: Telas ZWF05 Reservas, ZWF06 Equipes e ZWF07 Divergências

**Files:**
- Modify: `app/src/visual/sap/telas.ts`
- Test: `app/src/visual/sap/telas.test.ts`

**Interfaces:**
- Consumes: Task 3; `saldoReserva`, `RECURSOS` (`../modelo`).
- Produces: `montarTela` cobre os sete códigos, sem `Error`.

**ZWF05** — título `Reservas CEMIG`; `rotuloOpcao` `Reservas`; `opcoes` `ativas`, `arquivadas`. Colunas: `numero` Reserva, `aberta` (data), `dias` (num), `comSaldo` Com saldo (num), `materiais` (num), `retirado` % retirado (num, arredondado), `status`: `Arquivada`, `Aberta há N dias` (`alerta`) ou `Ativa`. `exibir` `{ gaveta: { tipo: 'reserva', numero } }` (a gaveta tem arquivar, reativar e histórico). Ações: `Importar planilha do SAP` (se `importaReservas`; janela `importarReservas`), `Comparar reservas` (janela `reservas`). Vazios: `Nenhuma reserva CEMIG ativa.` / `Nenhuma reserva arquivada.`

**ZWF06** — título `Equipes`. `equipe`, `tipo`, `supervisor`, `integrantes` (nomes com vírgula, ou `Sem integrantes vinculados`), `placa` (ou `sem placa`), `origem` (`nomeLocal` ou `—`), `bases` (`todas as bases` se ≥ 11, lista, ou `nenhuma base`). `busca` = matrículas dos integrantes. `exibir` janela `resumoEquipe`. Ação, só com `gestao`: `Nova equipe` (janela `equipe`) se `RECURSOS.cadastroEquipe`, senão `Cadastro de equipes` (`{ rota: '/cadastros/equipes' }`). Vazio: `Nenhuma equipe encontrada.`

**ZWF07** — título `Divergências abertas`. `material`, `motivo`, `documento` (mono), `base`, `qtd` Quantidade, `dias` (num). `tom: 'alerta'`. `exibir` janela `despacho` do despacho cujo `numero === documento`, se existir. Sem ações. Vazio: `Nenhuma divergência aberta.`

- [ ] **Step 1: Teste que falha**

```ts
it('reservas: percentual, status e detalhe na gaveta', () => {
  const t = montarTela('ZWF05', null, ctxDeTeste())
  expect(t.linhas[0].celulas).toMatchObject({ numero: '900001', comSaldo: 1, materiais: 1, retirado: 25, status: 'Ativa' })
  expect(t.linhas[0].exibir).toEqual({ gaveta: { tipo: 'reserva', numero: '900001' } })
  expect(rotulos(t)).toEqual(['Importar planilha do SAP', 'Comparar reservas'])
  expect(rotulos(montarTela('ZWF05', null, ctxDeTeste({ poderes: OPERADOR_211 })))).toEqual(['Comparar reservas'])
})

it('equipes: busca por matrícula e nova só para a gestão', () => {
  const t = montarTela('ZWF06', null, ctxDeTeste())
  expect(t.linhas[0].celulas).toMatchObject({ equipe: 'GV-01', integrantes: 'Pessoa Teste', placa: 'sem placa' })
  expect(t.linhas[0].busca).toContain('123')
  expect(rotulos(t)).toEqual(['Nova equipe'])
  expect(rotulos(montarTela('ZWF06', null, ctxDeTeste({ poderes: OPERADOR_BASE })))).toEqual([])
})

it('divergências: abre o despacho do documento', () => {
  const t = montarTela('ZWF07', null, ctxDeTeste())
  expect(t.linhas[0].exibir).toMatchObject({ janela: { tipo: 'despacho', despacho: { numero: 'REM-000001' } } })
  expect(montarTela('ZWF07', null, ctxDeTeste({ despachos: [] })).linhas[0].exibir).toBeUndefined()
})
```

- [ ] **Step 2:** `npx vitest run src/visual/sap/telas.test.ts` — Expected: FAIL nos três novos.
- [ ] **Step 3: Implementar** as três telas.
- [ ] **Step 4:** `npx vitest run src/visual/sap/telas.test.ts && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** (se autorizado).

---

### Task 6: A visão SAP

**Files:**
- Create: `app/src/visual/sap/GradeAlv.tsx`, `app/src/visual/sap/VisaoSap.tsx`, `app/src/visual/sap/sap.css`
- Test: `app/src/visual/sap/VisaoSap.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–5; `useDados()` (`dados`, `erro`, `carregando`, `recarregar`); `baixar`.
- Produces:

```ts
export function VisaoSap(p: {
  transacao: CodigoTransacao; onTransacao: (c: CodigoTransacao) => void
  onExibir: (a: Alvo) => void; onGuia: (d: DocumentoGuia) => void
  bloqueado: boolean; rotuloPerfil: string
}): JSX.Element
```

Desenho (raiz `div.sap`, como no protótipo A):
- `form` de comando: campo com label `Transação`, botão `Enter`; botões `Atualizar`, `Exibir`, `Imprimir`, `Excel`.
- `nav aria-label="Menu de transações"`: um botão por `transacoesDoCargo`, nome acessível `ZWF01 Estoque`; o atual com `aria-current="page"`.
- `main`: `h1` = `tela.titulo`; campo `Buscar`; `select` com label `rotuloOpcao` quando há opções; contagem `N registros`; botões de `tela.acoes`; `GradeAlv`; `tela.vazio` sem linhas.
- Barra `role="status"`: aviso, `rotuloPerfil`, data de hoje.

Comportamento:
- Transação fora do cargo → a primeira permitida.
- Abrir outra transação zera busca, opção, ordem e marcação.
- A linha marcada é procurada nas linhas **visíveis**; `Imprimir` fica desativado sem `guia`.
- F2 = Exibir; F8 = `recarregar()` e aviso `Lista atualizada.`; ambos com `preventDefault`.
- `bloqueado` ignora F2, Enter, duplo clique, `Exibir`, `Imprimir` e ações da tela.
- Excel: `baixar('warefly-<código>-<aaaa-mm-dd>.csv', paraCsv(colunas, linhasVisiveis))`.
- Avisos exatos: `Pronto.`, `Transação ZWF02 aberta.`, `Marque uma linha primeiro.`, `Este registro não tem documento para exibir.`; com `erro`: `Falha ao atualizar: <erro>`; `carregando` sem linhas: `Carregando o almoxarifado…`.

`GradeAlv` props: `{ rotulo: string; colunas; linhas; ordem; onOrdenar(coluna: string); marcada: string | null; onMarcar(id); onExibir(linha) }`. `<table aria-label={rotulo}>`; cabeçalho com `button` e `aria-sort`; `tr` com `tabIndex={0}`, `aria-selected`, clique marca, duplo clique ou Enter exibe, ↑/↓ movem a marcação e o foco.

`sap.css`: tudo sob `.sap`; `position: absolute; inset: 0` em coluna; menu à esquerda (15rem) e grade com `overflow: auto`, cabeçalho fixo (`position: sticky`); zebra e marcação com `color-mix` de tokens; `tom` pelas cores `--st-*-texto`; até 800px, `position: static` e menu acima. Cantos retos e controles compactos (`--tam-tabela`).

- [ ] **Step 1: Teste que falha**

```tsx
const { recarregar } = vi.hoisted(() => ({ recarregar: vi.fn(async () => null) }))
vi.mock('../DadosArmazem', () => ({ useDados: () => ({ ...ctxDeTeste(), erro: null, carregando: false, recarregar }) }))
afterEach(() => { cleanup(); vi.clearAllMocks() })

const onExibir = vi.fn()
const onGuia = vi.fn()
function Casca({ inicial = 'ZWF01', bloqueado = false }: { inicial?: CodigoTransacao; bloqueado?: boolean }) {
  const [t, setT] = useState<CodigoTransacao>(inicial)
  return <VisaoSap transacao={t} onTransacao={setT} onExibir={onExibir} onGuia={onGuia} bloqueado={bloqueado} rotuloPerfil="Administrador" />
}
const comando = (texto: string) => {
  const campo = screen.getByLabelText('Transação')
  fireEvent.change(campo, { target: { value: texto } })
  fireEvent.submit(campo.closest('form')!)
}
const linha = (re: RegExp) => screen.getByRole('row', { name: re })
const imprimir = () => screen.getByRole('button', { name: 'Imprimir' }) as HTMLButtonElement

it('troca de transação pelo comando e avisa o código errado', () => {
  render(<Casca />)
  comando('/nzwf03')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Despachos')
  comando('zwf99')
  expect(screen.getByRole('status').textContent).toContain('Transação ZWF99 não existe.')
})

it('F2 pede uma linha e depois exibe a marcada', () => {
  render(<Casca />)
  fireEvent.keyDown(window, { key: 'F2' })
  expect(screen.getByRole('status').textContent).toContain('Marque uma linha primeiro.')
  fireEvent.click(linha(/100981/))
  fireEvent.keyDown(window, { key: 'F2' })
  expect(onExibir).toHaveBeenCalledWith({ janela: { tipo: 'local', codigo: '211' } })
})

it('com algo aberto, nada troca o que está aberto', () => {
  render(<Casca bloqueado />)
  fireEvent.click(linha(/100981/))
  fireEvent.keyDown(window, { key: 'F2' })
  fireEvent.keyDown(linha(/100981/), { key: 'Enter' })
  fireEvent.doubleClick(linha(/100981/))
  fireEvent.click(screen.getByRole('button', { name: 'Todos os locais' }))
  expect(onExibir).not.toHaveBeenCalled()
})

it('linha escondida pela busca não é exibida nem impressa', () => {
  render(<Casca inicial="ZWF03" />)
  fireEvent.click(linha(/SAI-000001/))
  expect(imprimir().disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'zzz' } })
  expect(imprimir().disabled).toBe(true)
  fireEvent.keyDown(window, { key: 'F2' })
  expect(onExibir).not.toHaveBeenCalled()
})

it('F8 recarrega', () => {
  render(<Casca />)
  fireEvent.keyDown(window, { key: 'F8' })
  expect(recarregar).toHaveBeenCalledOnce()
})
```

- [ ] **Step 2:** `npx vitest run src/visual/sap/VisaoSap.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implementar** `GradeAlv.tsx`, `VisaoSap.tsx` e `sap.css` (importado por `VisaoSap.tsx`).
- [ ] **Step 4:** `npx vitest run src/visual/sap && npm run typecheck && npm run lint` — Expected: PASS, sem avisos novos.
- [ ] **Step 5: Commit** (se autorizado).

---

### Task 7: A pílula e a ligação no Início

**Files:**
- Create: `app/src/visual/visao.ts`, `app/src/visual/PilulaVisao.tsx`
- Modify: `app/src/visual/Armazem.tsx`, `app/src/visual/armazem.css`
- Test: `app/src/visual/visao.test.ts`, `app/src/visual/Armazem.test.tsx`

**Interfaces:**
- Consumes: `VisaoSap` (Task 6), `Alvo` (Task 3).
- Produces: `type Visao = 'panoramica' | 'sap'`; `CHAVE_VISAO = 'warefly:visao'`; `lerVisao(): Visao`; `useVisao(): [Visao, (v: Visao) => void]`; `PilulaVisao({ visao, onTrocar })` — `div role="group" aria-label="Visão"`, botões `Panorâmica` e `SAP` com `aria-pressed`, fundo deslizante com `layoutId="visao-ativa"`.

Regras de `Armazem.tsx`:
- A pílula fica em `.armazem-acoes`, antes do sino, no mesmo lugar nas duas visões.
- Na SAP: `<nav>` vira `<div />` (mantém a grade do topo) e `.armazem-cabecalho` não é desenhado.
- `.armazem-palco` é **um só**: o ramo `visao === 'sap' ? <VisaoSap …/> : <>mapa e painéis</>` ocupa uma posição; `Gaveta` e `JanelaDetalhe` continuam irmãos depois dele. Sem isso o React recria a janela e perde o formulário.
- `transacao` é estado de `Inicio` (inicial `'ZWF01'`), para voltar à mesma tela.
- `onExibir`: `janela` → `setJanela`; `gaveta` → `setGaveta`; `rota` → `navegar`.
- `bloqueado={!!(janela || gaveta || guia)}`.
- Trocar de visão: fecha gaveta e popover, zera `baseAberta`; mantém janela e guia.
- Na SAP o sino abre `ZWF07` em vez da gaveta.
- `.armazem` ganha a classe `modo-sap`; no `@media (max-width: 800px)`, `.armazem.modo-sap .armazem-palco { height: auto; min-height: 80dvh; }`.

- [ ] **Step 1: Testes que falham**

```ts
// visao.test.ts
afterEach(() => { localStorage.clear(); vi.restoreAllMocks() })
it('começa na panorâmica e lembra a escolha', () => {
  expect(lerVisao()).toBe('panoramica')
  localStorage.setItem(CHAVE_VISAO, 'sap')
  expect(lerVisao()).toBe('sap')
  localStorage.setItem(CHAVE_VISAO, 'outra')
  expect(lerVisao()).toBe('panoramica')
})
it('sem armazenamento no navegador continua na panorâmica', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
  expect(lerVisao()).toBe('panoramica')
})
```

```tsx
// Armazem.test.tsx
vi.mock('./DadosArmazem', () => ({
  DadosArmazemProvider: ({ children }: { children: ReactNode }) => children,
  useDados: () => ({ ...ctxDeTeste(), grupos: [], erro: null, carregando: false, recarregar: vi.fn() }),
}))
vi.mock('./Mapa', () => ({ Mapa: () => null }))
vi.mock('./Paineis', () => ({ CartoesGraficos: () => null, CartoesSupervisor: () => null, Gaveta: () => null, Icone: () => null, Indicadores: () => null, PainelSaida: () => null, PopoverDespacho: () => null }))
vi.mock('./Detalhes', () => ({ JanelaDetalhe: ({ conteudo }: { conteudo: unknown }) => (conteudo ? <input aria-label="campo da janela" /> : null) }))
vi.mock('./Guia', () => ({ GuiaImpressao: () => null }))
vi.mock('../auth/SessaoContext', () => ({ useSessao: () => ({ perfil: { nome: 'Teste' }, rotuloPerfil: 'Administrador', sair: vi.fn(), ehAdmin: true, ehGestora: false }) }))
afterEach(() => { cleanup(); localStorage.clear() })

it('alterna sem perder o que foi digitado na janela e salva a escolha', () => {
  render(<MemoryRouter><Armazem /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }))
  expect(localStorage.getItem('warefly:visao')).toBe('sap')
  fireEvent.doubleClick(screen.getByRole('row', { name: /100981/ }))
  fireEvent.change(screen.getByLabelText('campo da janela'), { target: { value: '12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Panorâmica' }))
  expect((screen.getByLabelText('campo da janela') as HTMLInputElement).value).toBe('12')
  expect(localStorage.getItem('warefly:visao')).toBe('panoramica')
})
```

- [ ] **Step 2:** `npx vitest run src/visual/visao.test.ts src/visual/Armazem.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implementar** `visao.ts` (ler e gravar em `try/catch`), `PilulaVisao.tsx` (estilo em `armazem.css`, como `.armazem-menu .pilula`) e as regras acima.
- [ ] **Step 4:** `npm test && npm run typecheck && npm run lint && npm run build` — Expected: tudo passa.
- [ ] **Step 5: Commit** (se autorizado).

---

### Task 8: Conferência na tela e memória

**Files:**
- Modify: `MEMORIA_COMPARTILHADA.md`, `README.md` (uma linha sobre as duas visões, se ele descrever o Início)

- [ ] **Step 1:** Conferir o alvo do `.env` (local ou online) antes de abrir; a conferência é só leitura, sem gravar documento.
- [ ] **Step 2:** `npm run dev` e, no navegador, para cada transação: a lista bate com a gaveta equivalente; duplo clique abre a janela certa; a pílula volta à panorâmica intacta. Testar em largura de celular.
- [ ] **Step 3:** Registrar em `MEMORIA_COMPARTILHADA.md` o que foi entregue, o que foi conferido e o que ficou sem conferir (E2E; cargos além do usado no login).
- [ ] **Step 4:** `trail check` — Expected: saída 0.
- [ ] **Step 5: Commit** (se autorizado).
