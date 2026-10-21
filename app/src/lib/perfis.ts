import type { Almox, Atribuicao, Enum } from './supabase'

/** Regionais em que o usuário é responsável: é isso que faz dele gestor(a) do almoxarifado. */
export function regionaisGeridos(almoxarifados: Almox[], atribuicoes: Atribuicao[]): Set<string> {
  const regionais = new Set(almoxarifados.filter((a) => a.tipo === 'regional').map((a) => a.id))
  return new Set(atribuicoes.filter((a) => a.funcao === 'responsavel' && regionais.has(a.almox_id)).map((a) => a.almox_id))
}

/** Locais cujo estoque o usuário ajusta: o admin, todos; a gestora, o regional dela e as bases dele. */
export function locaisGeridos(almoxarifados: Almox[], atribuicoes: Atribuicao[], ehAdmin: boolean): Almox[] {
  const ativos = almoxarifados.filter((a) => a.tipo !== 'externo' && a.ativo)
  if (ehAdmin) return ativos
  const regionais = regionaisGeridos(almoxarifados, atribuicoes)
  return ativos.filter((a) => regionais.has(a.id) || (a.pai_id !== null && regionais.has(a.pai_id)))
}

/** Rótulo do perfil no rodapé do menu. */
export function rotuloDoPerfil(p: {
  papel: Enum<'papel_usuario'> | null | undefined
  ehGestora: boolean
  ehSupervisor: boolean
}): string {
  if (p.papel === 'admin') return 'Administrador'
  if (p.papel === 'gestao') return 'Gerência'
  if (p.ehGestora) return 'Gestor(a) do almoxarifado'
  if (p.ehSupervisor) return 'Supervisor'
  return 'Operador'
}

/** Cargos do Warefly. Um usuário pode somar mais de um (ex.: supervisor de um grupo e operador de base de outro). */
export type Cargo = 'admin' | 'gestora' | 'operador211' | 'supervisor' | 'operadorBase' | 'equipe'

export const CARGOS: { id: Cargo; rotulo: string; descricao: string }[] = [
  { id: 'admin', rotulo: 'Administrador', descricao: 'Tudo, inclusive a Administração e os usuários.' },
  { id: 'gestora', rotulo: 'Gestora do almoxarifado', descricao: 'Aprova solicitações, conta inventário, arquiva reservas, lança o aplicado.' },
  { id: 'operador211', rotulo: 'Operador do 211', descricao: 'Separa e despacha o aprovado, atende o balcão. Consulta estoque, reservas e divergências.' },
  { id: 'supervisor', rotulo: 'Supervisor', descricao: 'Solicita para as bases dele e acompanha as equipes do grupo.' },
  { id: 'operadorBase', rotulo: 'Operador de base', descricao: 'Braço direito do supervisor: opera as bases do grupo com o mesmo acesso.' },
  { id: 'equipe', rotulo: 'Equipe', descricao: 'Consulta só o estoque das bases liberadas para a equipe dele.' },
]

export type ContextoCargos = {
  almoxarifados: Pick<Almox, 'id' | 'tipo'>[]
  atribuicoes: Pick<Atribuicao, 'usuario_id' | 'almox_id' | 'funcao'>[]
  grupos: { ativo: boolean; supervisor_id: string | null; operador_base_id: string | null }[]
  /** Vínculos vigentes de equipe (fim nulo). */
  membros: { colaborador_id: string }[]
}

/** Cargos que o usuário tem hoje, na ordem de CARGOS. */
export function cargosDoUsuario(u: { id: string; papel: Enum<'papel_usuario'> }, ctx: ContextoCargos): Cargo[] {
  const tipo = new Map(ctx.almoxarifados.map((a) => [a.id, a.tipo]))
  const minhas = ctx.atribuicoes.filter((a) => a.usuario_id === u.id)
  const noRegional = (f: Enum<'funcao_atribuicao'>) => minhas.some((a) => a.funcao === f && tipo.get(a.almox_id) === 'regional')
  const tem: Record<Cargo, boolean> = {
    admin: u.papel === 'admin',
    gestora: noRegional('responsavel'),
    operador211: noRegional('operador'),
    supervisor:
      minhas.some((a) => a.funcao === 'supervisor' && tipo.get(a.almox_id) === 'base') ||
      ctx.grupos.some((g) => g.ativo && g.supervisor_id === u.id),
    operadorBase: ctx.grupos.some((g) => g.ativo && g.operador_base_id === u.id),
    equipe: ctx.membros.some((m) => m.colaborador_id === u.id),
  }
  return CARGOS.map((c) => c.id).filter((c) => tem[c])
}
