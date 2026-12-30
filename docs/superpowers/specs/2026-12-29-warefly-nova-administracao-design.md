# Nova Administração — desenho

Aprovado por Matheus em 29/12/2026 sobre o protótipo
https://claude.ai/artifact/BdgLdBe7iQUQEd5TrYzdqZ

## Por quê
O painel era um conjunto de 7 abas soltas, misturando rotina, cadastro,
auditoria e "Sobre", e seis telas não tinham link nenhum.

## O que muda
- Menu lateral: Visão geral; Pessoas (Usuários, Equipes, Grupos); Estoque
  (Materiais, Mínimos, Unidades, Almoxarifados); Rotina (Inventário,
  Automações); Controle (Histórico, Motivos). "Sobre" é uma linha no rodapé.
- `/admin` abre a Visão geral: pendências do cadastro e as últimas mudanças.
- Criar e editar em painel lateral, sem empurrar a tabela.
- Saldo inicial vira botão dentro de Materiais. "Logs" passa a se chamar "Histórico".

## O que não muda
Endereços, permissões, banco, RPCs e o visual v2 (sem estilo SAP). A gestora vê
Visão geral, Mínimos, Inventário, Histórico e Motivos.

## Abordagens consideradas
A. Central com menu lateral (escolhida: tudo aparece, agrupado).
B. Abas no topo em dois níveis (menos trabalho, continua pesado).
C. Tirar a rotina da Administração (mais limpo, mexe nas visões do Início).
