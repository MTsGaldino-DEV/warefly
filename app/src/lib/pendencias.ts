/** O que está faltando no cadastro: aparece na Visão geral e como número no menu. */
import { useSessao } from '../auth/SessaoContext'
import { cargosDoUsuario, type ContextoCargos } from './perfis'
import { supabase, type Almox, type Enum } from './supabase'
import { listaOuErro, useConsulta } from './useConsulta'

export type Pendencia = { id: 'sem-cargo' | 'sem-supervisor' | 'sem-minimo'; quantidade: number; para: string }

export type DadosPendencias = {
  almoxarifados: Pick<Almox, 'id' | 'tipo' | 'ativo'>[]
  /** Só o admin lê usuários e atribuições; nulo = não calcula o que depende deles. */
  pessoas: (Omit<ContextoCargos, 'almoxarifados'> & { perfis: { id: string; papel: Enum<'papel_usuario'>; ativo: boolean }[] }) | null
  comMinimo: string[]
}

export function calcularPendencias({ almoxarifados, pessoas, comMinimo }: DadosPendencias): Pendencia[] {
  const locais = almoxarifados.filter((a) => a.ativo && a.tipo !== 'externo')
  const lista: Pendencia[] = []
  if (pessoas) {
    const ctx = { ...pessoas, almoxarifados }
    lista.push({
      id: 'sem-cargo',
      quantidade: pessoas.perfis.filter((p) => p.ativo && cargosDoUsuario(p, ctx).length === 0).length,
      para: '/admin/usuarios?cargo=sem',
    })
    const supervisionados = new Set(pessoas.atribuicoes.filter((a) => a.funcao === 'supervisor').map((a) => a.almox_id))
    lista.push({
      id: 'sem-supervisor',
      quantidade: locais.filter((a) => a.tipo === 'base' && !supervisionados.has(a.id)).length,
      para: '/admin/almoxarifados',
    })
  }
  const definidos = new Set(comMinimo)
  lista.push({ id: 'sem-minimo', quantidade: locais.filter((a) => !definidos.has(a.id)).length, para: '/admin/minimos' })
  return lista.filter((p) => p.quantidade > 0)
}

/** Número por item do menu (sem os parâmetros do endereço). */
export function contagemPorRota(pendencias: Pendencia[]): Record<string, number> {
  return Object.fromEntries(pendencias.map((p) => [p.para.split('?')[0], p.quantidade]))
}

/** Recarrega a cada troca de tela, para o número cair assim que a pendência é resolvida. */
export function usePendencias({ ehAdmin, ativo, rota }: { ehAdmin: boolean; ativo: boolean; rota: string }): Pendencia[] {
  const { almoxarifados } = useSessao()
  const consulta = useConsulta(async () => {
    if (!ativo) return []
    const minimos = listaOuErro(supabase.from('minimos_local').select('almox_id'))
    const pessoas = ehAdmin
      ? Promise.all([
          listaOuErro(supabase.from('perfis').select('id, papel, ativo')),
          listaOuErro(supabase.from('atribuicoes').select('usuario_id, almox_id, funcao')),
          listaOuErro(supabase.from('grupos').select('ativo, supervisor_id, operador_base_id')),
          listaOuErro(supabase.from('equipe_membros').select('colaborador_id').is('fim', null)),
        ]).then(([perfis, atribuicoes, grupos, membros]) => ({ perfis, atribuicoes, grupos, membros }))
      : Promise.resolve(null)
    const [linhas, dados] = await Promise.all([minimos, pessoas])
    return calcularPendencias({ almoxarifados, pessoas: dados, comMinimo: linhas.map((l) => l.almox_id) })
  }, [ativo, ehAdmin, rota, almoxarifados])
  // Se a consulta falhar, o menu fica sem números: a administração continua funcionando.
  return consulta.dados ?? []
}
