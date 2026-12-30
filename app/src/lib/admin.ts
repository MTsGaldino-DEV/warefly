/**
 * Área de administração: abre pelo menu da conta (ícone de perfil), com menu
 * lateral. O admin vê tudo; a gestora do almoxarifado, só os itens `gestora`.
 */

export const ROTA_ADMIN = '/admin'

export type ItemAdmin = { para: string; rotulo: string; gestora: boolean }
export type GrupoAdmin = { nome: string; itens: ItemAdmin[] }

/** Menu lateral, por assunto. O primeiro grupo não tem título. */
export const GRUPOS_ADMIN: GrupoAdmin[] = [
  { nome: '', itens: [{ para: ROTA_ADMIN, rotulo: 'Visão geral', gestora: true }] },
  {
    nome: 'Pessoas',
    itens: [
      { para: '/admin/usuarios', rotulo: 'Usuários', gestora: false },
      { para: '/cadastros/equipes', rotulo: 'Equipes', gestora: false },
      { para: '/cadastros/grupos', rotulo: 'Grupos', gestora: false },
    ],
  },
  {
    nome: 'Estoque',
    itens: [
      { para: '/admin/materiais', rotulo: 'Materiais', gestora: false },
      { para: '/admin/minimos', rotulo: 'Mínimos', gestora: true },
      { para: '/admin/unidades', rotulo: 'Unidades', gestora: false },
      { para: '/admin/almoxarifados', rotulo: 'Almoxarifados', gestora: false },
    ],
  },
  {
    nome: 'Rotina',
    itens: [
      { para: '/admin/inventario', rotulo: 'Inventário', gestora: true },
      { para: '/admin/automacoes', rotulo: 'Automações', gestora: false },
    ],
  },
  {
    nome: 'Controle',
    itens: [
      { para: '/admin/logs', rotulo: 'Histórico', gestora: true },
      { para: '/admin/motivos', rotulo: 'Motivos', gestora: true },
    ],
  },
]

type Quem = { ehAdmin: boolean; ehGestora: boolean }

/** Grupos com os itens que o usuário vê; vazio = sem acesso à administração. */
export function gruposVisiveis(p: Quem): GrupoAdmin[] {
  return GRUPOS_ADMIN.map((g) => ({ ...g, itens: g.itens.filter((i) => p.ehAdmin || (p.ehGestora && i.gestora)) })).filter((g) => g.itens.length > 0)
}

export type Automacao = {
  id: string
  titulo: string
  descricao: string
  /** Rota da tela da automação; sem rota, aparece como "em definição". */
  para: string | null
  /** Conector local que a automação usa. */
  conector: string
}

export const AUTOMACOES: Automacao[] = [
  {
    id: 'requisicao-material',
    titulo: 'Solicitar material no GDIS',
    descricao: 'Monta a nota corretiva de requisição de material. O robô para antes de salvar: você revisa e salva no GDIS.',
    para: '/admin/automacoes/requisicao-material',
    conector: 'Conector Warefly · porta 3335',
  },
  {
    id: 'servicos-equipes',
    titulo: 'Serviços executados das equipes',
    descricao: 'Busca no Histórico do GDIS os serviços executados por equipe e dia.',
    para: null,
    conector: 'Conector de serviços · porta 3336',
  },
]
