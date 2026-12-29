import { useId, useMemo, useState } from 'react'
import { useCatalogo } from '../auth/CatalogoContext'
import type { Material } from '../lib/supabase'
import { useLista } from './useLista'

/** Lista de materiais ativos de A a Z, filtrada por código SAP ou descrição. */
export function MaterialBusca({
  onEscolher,
  excluir,
  rotulo = 'Adicionar material',
  placeholder = 'Clique para escolher ou digite código ou descrição',
}: {
  onEscolher: (m: Material) => void
  excluir?: Set<string>
  rotulo?: string
  placeholder?: string
}) {
  const { materiais, buscar, carregando } = useCatalogo()
  const [termo, setTermo] = useState('')
  const id = useId()

  const resultados = useMemo(
    () =>
      (termo.trim() ? buscar(termo, materiais.length) : materiais.filter((m) => m.ativo))
        .filter((m) => !excluir?.has(m.id))
        .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR', { numeric: true })),
    [materiais, buscar, termo, excluir],
  )

  const { aberto, ativo, raiz, abrir, escolher, teclas } = useLista(resultados, (m) => {
    onEscolher(m)
    setTermo('')
  })

  return (
    <div className="busca" ref={raiz}>
      <label className="campo">
        <span>{rotulo}</span>
        <input
          type="search"
          value={termo}
          placeholder={carregando ? 'Carregando catálogo…' : placeholder}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={id}
          autoComplete="off"
          onClick={() => {
            if (!aberto) abrir()
          }}
          onChange={(e) => {
            setTermo(e.target.value)
            abrir()
          }}
          onKeyDown={teclas}
        />
      </label>
      {aberto && (
        <div className="busca-resultados" id={id} role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {resultados.length === 0 ? (
            <div className="carregando peq">Nenhum material encontrado.</div>
          ) : (
            resultados.map((m, i) => (
              <button
                type="button"
                key={m.id}
                role="option"
                aria-selected={i === ativo}
                tabIndex={-1}
                onClick={() => escolher(m)}
              >
                <span className="mono">{m.codigo_sap}</span> · {m.descricao} <span className="sec">({m.unidade})</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/** Código + descrição de um material do catálogo. */
export function MaterialRotulo({ id, compacto = false }: { id: string; compacto?: boolean }) {
  const { material } = useCatalogo()
  const m = material(id)
  if (!m) return <span className="sec">Material não encontrado</span>
  return (
    <span>
      <span className="mono">{m.codigo_sap}</span>
      {compacto ? ' ' : <br />}
      <span className={compacto ? '' : 'peq'}>{m.descricao}</span>
    </span>
  )
}
