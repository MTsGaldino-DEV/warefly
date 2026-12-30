import { Link, useOutletContext } from 'react-router-dom'
import { useSessao } from '../../auth/SessaoContext'
import { Aviso, Carregando, PaginaTopo, Regiao, Vazio } from '../../components/ui'
import type { Pendencia } from '../../lib/pendencias'
import { supabase } from '../../lib/supabase'
import { listaOuErro, useConsulta } from '../../lib/useConsulta'
import { COLUNAS_EVENTO, montarEventos, type EventoLinha } from '../../visual/dados'
import { LinhaEvento } from '../../visual/Historico'
import type { ContextoAdmin } from './Administracao'

const TEXTO: Record<Pendencia['id'], { titulo: (n: number) => string; detalhe: string; acao: string }> = {
  'sem-cargo': {
    titulo: (n) => (n === 1 ? 'usuário sem cargo' : 'usuários sem cargo'),
    detalhe: 'Entram no sistema, mas não têm o que fazer.',
    acao: 'Definir cargos',
  },
  'sem-supervisor': {
    titulo: (n) => (n === 1 ? 'base sem supervisor' : 'bases sem supervisor'),
    detalhe: 'Ninguém solicita material para elas como supervisor.',
    acao: 'Ver almoxarifados',
  },
  'sem-minimo': {
    titulo: (n) => (n === 1 ? 'local sem mínimo' : 'locais sem mínimo'),
    detalhe: 'O mapa não avisa quando o material estiver acabando.',
    acao: 'Definir mínimos',
  },
}

/** Entrada da administração: o que falta no cadastro e o que mudou por último. */
export function VisaoGeral() {
  const { pendencias } = useOutletContext<ContextoAdmin>()
  const { almoxarifados } = useSessao()
  const consulta = useConsulta(
    () =>
      listaOuErro(
        supabase.from('eventos').select(COLUNAS_EVENTO).order('ocorrido_em', { ascending: false }).order('id', { ascending: false }).limit(6),
      ),
    [],
  )
  const codigoDe = new Map(almoxarifados.map((a) => [a.id, a.codigo]))
  const eventos = montarEventos((consulta.dados ?? []) as unknown as EventoLinha[], codigoDe)

  return (
    <div className="pilha">
      <PaginaTopo titulo="Visão geral" sub="O que está pendente no cadastro e o que mudou por último." />
      {pendencias.length > 0 && (
        <div className="grade-cartoes">
          {pendencias.map((p) => (
            <Link key={p.id} className="cartao pendencia" to={p.para}>
              <span className="pendencia-numero">{p.quantidade}</span>
              <strong>{TEXTO[p.id].titulo(p.quantidade)}</strong>
              <span className="sec peq">{TEXTO[p.id].detalhe}</span>
              <span className="pendencia-acao">{TEXTO[p.id].acao} →</span>
            </Link>
          ))}
        </div>
      )}
      <Regiao
        titulo="Últimas mudanças"
        acoes={
          <Link className="botao secundario peq" to="/admin/logs">
            Ver histórico
          </Link>
        }
      >
        <Aviso tipo="erro">{consulta.erro}</Aviso>
        {consulta.carregando ? (
          <Carregando />
        ) : eventos.length === 0 ? (
          <Vazio>Nada registrado ainda.</Vazio>
        ) : (
          <ol className="lista-eventos log-admin" aria-label="Últimas mudanças">
            {eventos.map((e) => (
              <LinhaEvento key={e.id} e={e} comDocumento />
            ))}
          </ol>
        )}
      </Regiao>
    </div>
  )
}
