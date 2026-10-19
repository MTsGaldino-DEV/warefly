import { useEffect, useState, type FormEvent } from 'react'
import { useSessao } from '../../auth/SessaoContext'
import { Aviso, Campo, PaginaTopo, Vazio } from '../../components/ui'
import { mensagemErro } from '../../lib/erros'
import { hojeISO } from '../../lib/formato'
import { supabase } from '../../lib/supabase'
import { COLUNAS_EVENTO, montarEventos, type EventoLinha } from '../../visual/dados'
import { LinhaEvento } from '../../visual/Historico'
import { eventosEmCsv, type Evento } from '../../visual/modelo'
import '../../visual/armazem.css'

/** O log devolve no máximo isto por pesquisa; o período e os filtros afinam. */
const LIMITE = 500

const TIPOS = [
  { valor: '', rotulo: 'Tudo' },
  { valor: 'retirada', rotulo: 'Retiradas das equipes' },
  { valor: 'solicitacao', rotulo: 'Solicitações' },
  { valor: 'despacho', rotulo: 'Despachos e entradas' },
  { valor: 'inventario', rotulo: 'Inventários' },
  { valor: 'saida', rotulo: 'Saídas (perda e avaria)' },
  { valor: 'reserva', rotulo: 'Reservas CEMIG' },
  { valor: 'equipe', rotulo: 'Equipes' },
  { valor: 'usuario', rotulo: 'Usuários' },
  { valor: 'material', rotulo: 'Materiais' },
] as const

type Filtros = { de: string; ate: string; tipo: string; local: string; busca: string }

function diasAtras(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

/** Dia seguinte (o "até" inclui o dia inteiro). */
function diaSeguinte(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + 1)
  return d.toISOString().slice(0, 10)
}

function baixar(nome: string, texto: string) {
  // BOM: o Excel abre o CSV em UTF-8 com os acentos certos.
  const url = URL.createObjectURL(new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Administração › Logs: tudo o que mudou de estado, com quem, quando e os
 * itens. Pesquisa por período, tipo, local e texto (material, matrícula,
 * equipe, número do documento) e baixa a planilha.
 */
export function Logs() {
  const { almoxarifados } = useSessao()
  const codigoDe = new Map(almoxarifados.map((a) => [a.id, a.codigo]))
  const [filtros, setFiltros] = useState<Filtros>({ de: diasAtras(30), ate: hojeISO(), tipo: '', local: '', busca: '' })
  const [pesquisa, setPesquisa] = useState<Filtros>(filtros)
  const [resultado, setResultado] = useState<{ chave: Filtros; linhas: EventoLinha[]; erro: string | null } | null>(null)

  useEffect(() => {
    let ativo = true
    let q = supabase
      .from('eventos')
      .select(COLUNAS_EVENTO)
      .gte('ocorrido_em', `${pesquisa.de}T00:00:00`)
      .lt('ocorrido_em', `${diaSeguinte(pesquisa.ate)}T00:00:00`)
      .order('ocorrido_em', { ascending: false })
      .order('id', { ascending: false })
      .limit(LIMITE)
    if (pesquisa.tipo) q = q.eq('entidade', pesquisa.tipo)
    if (pesquisa.local) q = q.or(`almox_id.eq.${pesquisa.local},destino_id.eq.${pesquisa.local}`)
    const termo = pesquisa.busca.trim().toLowerCase()
    if (termo) q = q.ilike('busca', `%${termo}%`)
    q.then(
      ({ data, error }) => ativo && setResultado({ chave: pesquisa, linhas: (data ?? []) as unknown as EventoLinha[], erro: error ? mensagemErro(error) : null }),
      (e: unknown) => ativo && setResultado({ chave: pesquisa, linhas: [], erro: mensagemErro(e) }),
    )
    return () => {
      ativo = false
    }
  }, [pesquisa])

  const carregando = resultado?.chave !== pesquisa
  const eventos: Evento[] = resultado ? montarEventos(resultado.linhas, codigoDe) : []
  const mudar = (k: keyof Filtros, v: string) => setFiltros((f) => ({ ...f, [k]: v }))
  const pesquisar = (e: FormEvent) => {
    e.preventDefault()
    if (filtros.ate < filtros.de) return
    setPesquisa({ ...filtros })
  }
  const atalho = (tipo: string) => {
    const novo = { ...filtros, tipo }
    setFiltros(novo)
    setPesquisa(novo)
  }

  return (
    <div className="pilha">
      <PaginaTopo
        titulo="Logs"
        sub="Tudo o que muda de estado fica registrado: quem fez, quando, em qual documento e com quais itens. O registro começa em 19/10/2026 e não pode ser alterado."
      />
      <div className="linha">
        <button type="button" className="botao secundario" onClick={() => atalho('retirada')}>
          Tudo o que foi retirado
        </button>
        <button type="button" className="botao secundario" onClick={() => atalho('inventario')}>
          Inventários
        </button>
        <button type="button" className="botao secundario" onClick={() => atalho('')}>
          Tudo
        </button>
      </div>
      <form className="cartao linha-fim" onSubmit={pesquisar} aria-label="Filtros do log">
        <Campo rotulo="De">
          <input type="date" value={filtros.de} max={filtros.ate} onChange={(e) => mudar('de', e.target.value)} />
        </Campo>
        <Campo rotulo="Até">
          <input type="date" value={filtros.ate} min={filtros.de} onChange={(e) => mudar('ate', e.target.value)} />
        </Campo>
        <Campo rotulo="Tipo">
          <select value={filtros.tipo} onChange={(e) => mudar('tipo', e.target.value)}>
            {TIPOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Local">
          <select value={filtros.local} onChange={(e) => mudar('local', e.target.value)}>
            <option value="">Todos</option>
            {almoxarifados.map((a) => (
              <option key={a.id} value={a.id}>
                {a.codigo} · {a.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Buscar" style={{ flex: 1, minWidth: 220 }} ajuda="Material, código SAP, matrícula, equipe, nome ou número do documento">
          <input type="search" value={filtros.busca} onChange={(e) => mudar('busca', e.target.value)} placeholder="Ex.: conector, 52210, SOL-2026" />
        </Campo>
        <button className="botao primario" type="submit">
          Pesquisar
        </button>
      </form>
      <Aviso tipo="erro">{resultado?.erro}</Aviso>
      <div className="linha">
        <span className="sec">
          {carregando ? 'Pesquisando…' : `${eventos.length}${eventos.length === LIMITE ? '+' : ''} ${eventos.length === 1 ? 'registro' : 'registros'}${eventos.length === LIMITE ? ` (mostrando os ${LIMITE} mais recentes; afine o período)` : ''}`}
        </span>
        {eventos.length > 0 && (
          <button type="button" className="botao secundario" onClick={() => baixar(`warefly-log-${pesquisa.de}-a-${pesquisa.ate}.csv`, eventosEmCsv(eventos))}>
            Baixar planilha (CSV)
          </button>
        )}
      </div>
      {!carregando && eventos.length === 0 && !resultado?.erro && <Vazio>Nada registrado com esses filtros.</Vazio>}
      {eventos.length > 0 && (
        <ol className="lista-eventos log-admin" aria-label="Registros do log">
          {eventos.map((e) => (
            <LinhaEvento key={e.id} e={e} comDocumento />
          ))}
        </ol>
      )}
    </div>
  )
}
