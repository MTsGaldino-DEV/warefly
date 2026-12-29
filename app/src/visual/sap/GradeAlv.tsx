/** Tabela densa da visão SAP: cabeçalho ordena e filtra, um clique marca, duplo clique ou Enter exibe. */
import type { KeyboardEvent } from 'react'
import { FiltroColuna } from './FiltroColuna'
import { textoDe, type Coluna, type Filtros, type Ordem } from './grade'
import type { Linha } from './telas'

type Props = {
  rotulo: string
  colunas: Coluna[]
  linhas: Linha[]
  ordem: Ordem
  onOrdenar: (coluna: string) => void
  filtros: Filtros
  valores: (coluna: Coluna) => string[]
  onFiltrar: (coluna: string, marcados: string[]) => void
  marcada: string | null
  onMarcar: (id: string) => void
  onExibir: (linha: Linha) => void
}

const classeDe = (c: Coluna) => [c.num && 'num', c.mono && 'mono'].filter(Boolean).join(' ') || undefined

export function GradeAlv({ rotulo, colunas, linhas, ordem, onOrdenar, filtros, valores, onFiltrar, marcada, onMarcar, onExibir }: Props) {
  const tecla = (e: KeyboardEvent<HTMLTableRowElement>, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onMarcar(linhas[i].id)
      onExibir(linhas[i])
      return
    }
    const passo = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!passo) return
    e.preventDefault()
    const destino = linhas[i + passo]
    if (!destino) return
    onMarcar(destino.id)
    const vizinha = passo > 0 ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling
    ;(vizinha as HTMLElement | null)?.focus()
  }
  return (
    <table aria-label={rotulo}>
      <thead>
        <tr>
          {colunas.map((c) => {
            const sentido = ordem?.coluna === c.id ? ordem.sentido : 0
            return (
              <th key={c.id} scope="col" className={c.num ? 'num' : undefined} aria-sort={sentido === 1 ? 'ascending' : sentido === -1 ? 'descending' : 'none'}>
                <div className="sap-th">
                  <button type="button" onClick={() => onOrdenar(c.id)}>
                    {c.titulo}
                    <span aria-hidden="true">{sentido === 1 ? ' ▲' : sentido === -1 ? ' ▼' : ''}</span>
                  </button>
                  <FiltroColuna titulo={c.titulo} valores={() => valores(c)} marcados={filtros[c.id] ?? []} onMarcar={(m) => onFiltrar(c.id, m)} />
                </div>
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr
            key={l.id}
            tabIndex={0}
            aria-selected={marcada === l.id}
            className={l.tom ? `tom-${l.tom}` : undefined}
            onClick={() => onMarcar(l.id)}
            onDoubleClick={() => onExibir(l)}
            onKeyDown={(e) => tecla(e, i)}
          >
            {colunas.map((c) => (
              <td key={c.id} className={classeDe(c)}>
                {textoDe(l.celulas[c.id] ?? '')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
