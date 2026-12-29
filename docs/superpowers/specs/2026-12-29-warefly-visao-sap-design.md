# Visão SAP alternável — desenho

29/12/2026 · Aguardando aprovação de Matheus
Protótipo (opção A): https://claude.ai/artifact/AmyjiTGY8sbx36NLgwuoVi

## Intenção

Oferecer, ao lado da visão panorâmica, uma visão no estilo SAP GUI clássico para
trabalhar rápido: menu de transações, filtros de seleção e tabela densa. Um botão
em pílula no topo alterna entre as duas. O foco é o uso, não a aparência.

## Objetivos

- Fazer na visão SAP tudo o que a operação faz hoje nos menus e painéis.
- Ver muitas linhas de uma vez, ordenar, buscar e abrir pelo teclado.
- Alternar sem recarregar e sem perder a janela aberta.

## Fora do escopo

- Banco, RPCs, permissões e regras.
- Redesenho das janelas de documento e formulários: abrem como são hoje.
- Telas de Administração e Cadastros.
- Indicadores e gráficos do início: continuam só na panorâmica.

Seria um fracasso: uma ação sumir na visão SAP, um cargo ver o que não vê hoje,
ou a panorâmica mudar de comportamento.

## Abordagens consideradas

| Abordagem | Troca |
|---|---|
| **Casca nova sobre os mesmos dados e janelas (escolhida)** | Exige escrever as tabelas; regras e gravações ficam intactas. |
| Rota separada `/sap` | Isola o código, mas alternar recarrega os dados e perde o que estava aberto. |
| Só trocar o CSS da gaveta | Barato, mas continuaria sendo gaveta com cartões, sem a densidade pedida. |

A escolha do como foi do Claude. A escolha do estilo (SAP GUI clássico, e não
Fiori) foi de Matheus.

## Tela

```
Warefly                [ Panorâmica | ●SAP ]                    🔔 👤
Transação [ZWF01] Enter │ Atualizar  Exibir  Imprimir  Excel
┌ Menu ──────────────┬ Estoque por material ─────────────────────────┐
│ ZWF01 Estoque      │ Buscar [______]  Local [211 ▾]     14 registros│
│ ZWF02 Solicitações │ Material  Descrição   UN  Saldo  Mín  Situação │
│ ZWF03 Despachos    │ 100234    Cabo 16mm   M   4.200 1.000 OK       │
│ …                  │                                                │
└────────────────────┴────────────────────────────────────────────────┘
Pronto.                                                  cargo · data
```

## Comportamento

- A visão padrão é a panorâmica. A escolha fica salva no navegador.
- O menu segue a mesma regra de cargo de hoje (a equipe vê só Estoque).
- Campo de transação aceita o código com ou sem `/n`; código inexistente ou sem
  acesso mostra aviso na barra de status.
- Um clique marca a linha; duplo clique ou F2 exibe. F8 atualiza. Esc fecha a janela.
- Clique no cabeçalho ordena a coluna. A busca ignora maiúsculas.
- Imprimir abre a guia ou o termo da linha marcada; fica desativado sem documento.
- Excel baixa em CSV as linhas filtradas.

## Transações

| Código | Tela | Colunas | Ações |
|---|---|---|---|
| ZWF01 | Estoque (por local permitido) | Material, descrição, UN, saldo, mínimo, a caminho, situação | Exibir (janela do local), contagem, histórico de inventários, todos os locais lado a lado |
| ZWF02 | Solicitações | Documento, base, aberta, materiais, atendimento, situação | Exibir (análise), nova solicitação, histórico |
| ZWF03 | Despachos, em duas listas: para bases e retirada no local | Documento, destino ou equipe, data, itens, guia, status | Exibir, imprimir, novo despacho, nova retirada, histórico de retiradas |
| ZWF04 | Separação, por solicitação ou por material | Documento, base, materiais; ou material, total, bases | Exibir (gerar despacho), estoque por local |
| ZWF05 | Reservas, ativas ou arquivadas | Reserva, aberta, dias, materiais com saldo, retirado, status | Exibir, importar planilha |
| ZWF06 | Equipes | Equipe, tipo, supervisor, integrantes, placa, origem, bases | Exibir (resumo), nova equipe ou cadastro |
| ZWF07 | Divergências | Material, motivo, documento, base, quantidade, dias | Exibir o despacho |

Cada ação mantém a condição de cargo que tem hoje, incluindo as que só existem no
painel "Saída de material" (novo despacho, nova retirada, histórico de retiradas).
Os códigos `ZWF` são nomes internos do Warefly, sem relação com o SAP.

Exibir uma reserva abre a gaveta atual da reserva, porque só ela tem arquivar,
reativar e o histórico.

## Restrições técnicas

- `app/src/visual/Armazem.tsx` guarda a visão e continua dono de janela e guia,
  usadas pelas duas. A visão SAP fica dentro de `.armazem` e fornece o `palco`
  que a `JanelaDetalhe` usa como limite de arraste.
- A regra de visibilidade do menu sai de `Armazem.tsx` para uma função única.
- Código novo em `app/src/visual/sap/`. Linhas, filtros e ordenação em funções
  puras, separadas do desenho. Tabelas em `<table>`, sem animação por linha.
- Cores, fontes e medidas dos tokens de `design-system/tokens/`.
- Em tela estreita o menu sobe e a tabela rola na horizontal.

## Verificação

- Vitest: montagem das linhas, filtros, ordenação, código de transação, menu por
  cargo, alternância e escolha salva.
- `typecheck`, `lint`, `test`, `build` e conferência no navegador.
- E2E só com autorização: zera o banco local.

## Fica a cargo de quem implementa

Nomes de arquivos e componentes, larguras de coluna e a ordem de entrega
(primeiro a casca e ZWF01, depois ZWF02 a ZWF04, depois ZWF05 a ZWF07).
