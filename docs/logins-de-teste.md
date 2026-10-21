# Logins de teste por cargo

Atualizado em 21/10/2026, junto com a migration `20261021100000_cargos_acesso.sql`.

## Banco local (operação fictícia)

Carregue com `supabase db reset --local` e depois rode
`supabase/snippets/2026-10-20_operacao_ficticia.sql` como postgres.
Para entrar, digite o e-mail inteiro (ex.: `carlos@warefly.test`).
A senha de todos é `Senha123!`.

| Cargo | Login | O que faz | O que não faz |
|---|---|---|---|
| Administrador | `admin@warefly.test` | Tudo, inclusive a Administração completa | — |
| Gestora do almoxarifado | `carlos@warefly.test` | Aprova as solicitações e define as quantidades. Faz a contagem de inventário e aprova. Importa, arquiva e reativa reservas. Lança o aplicado das equipes. Exporta a planilha do TraceOne | — |
| Operador do 211 | `gestao@warefly.test`, `rosana@warefly.test` | Vê só as solicitações aprovadas pela gestora. Separa e despacha exatamente o aprovado, ou devolve para a gestora se faltar material. Atende retirada no balcão, com seriais de medidor. Exporta a planilha do TraceOne. Consulta o estoque de todas as bases, as reservas e as divergências | Não aprova nem cancela solicitação. Não conta inventário. Não arquiva reserva |
| Supervisor | `vinicius@warefly.test` (RSP, AIM, CPN), `victor@warefly.test`, `pedro@warefly.test`, `elton@warefly.test` | Faz a solicitação da base dele. Consulta o estoque das bases dele. Lança o aplicado das equipes do grupo | Não aprova. Não conta inventário |
| Supervisora das motos | `kesia@warefly.test` | Supervisiona o grupo das motos | Não tem base atribuída: não consulta estoque |
| Operador de base | `juliano@warefly.test` (grupo do Vinícius), `fabiana@warefly.test` (grupo do Elton) | Faz a solicitação das bases do grupo. Consulta o estoque dessas bases. Atende retirada nessas bases | Não vê Reservas nem Divergências. Não conta inventário |
| Equipe (colaborador) | `samuel.vieira@warefly.test` (MULT MNT 02: MNT e ITB), `joao.batista@warefly.test` (MOTO GV 01: só o 211) e os demais integrantes, de `52101` a `52134` | Consulta só o estoque das bases liberadas para a equipe | Não vê o estoque do 211 Geral nem outro menu |

Para um teste rápido do fluxo completo:

1. `vinicius` pede.
2. `carlos` aprova.
3. `gestao` despacha, ou devolve em "Faltou material".
4. `carlos` vê a solicitação marcada como "Devolvida pelo 211".

## Supabase online

`supabase/snippets/2026-10-21_logins_teste_online.sql` cria um login por cargo, todos com o prefixo `teste.`:

- `teste.admin`
- `teste.gestora`
- `teste.op211`
- `teste.supervisor`
- `teste.opbase`
- `teste.equipe`

Os logins de supervisor, operador de base e equipe ficam ligados a um grupo e a uma equipe de teste à parte. Nenhum grupo real é alterado.

A senha não fica no arquivo. Troque a linha marcada antes de rodar.

Esses logins agem sobre os dados reais. Desligue-os no fim com a seção 3 do próprio script.
