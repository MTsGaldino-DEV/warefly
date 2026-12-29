import { useId, useState } from 'react'
import type { Colaborador } from '../visual/modelo'
import { useLista } from './useLista'

function semAcento(s: string) {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/**
 * Lista de colaboradores de A a Z, filtrada por nome, matrícula CEMIG ou Engelmig.
 * O valor do campo continua sendo a matrícula Engelmig de quem foi escolhido.
 */
export function ColaboradorBusca({
  colaboradores,
  value,
  onChange,
  onEscolher,
  rotulo = 'Matrícula de quem está retirando',
  placeholder = 'Clique para escolher ou digite nome ou matrícula',
  autoFocus,
}: {
  colaboradores: Colaborador[]
  value: string
  onChange: (v: string) => void
  onEscolher?: (c: Colaborador) => void
  rotulo?: string
  placeholder?: string
  autoFocus?: boolean
}) {
  const id = useId()
  // Só filtra enquanto se digita: aberta com um clique, a lista mostra todos, mesmo já havendo alguém escolhido.
  const [filtrando, setFiltrando] = useState(false)
  const termo = filtrando ? semAcento(value.trim()) : ''
  const resultados = [...colaboradores]
    .filter((c) => !termo || [c.nome, c.matriculaCemig ?? '', c.matricula].some((t) => semAcento(t).includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const { aberto, ativo, raiz, abrir, escolher, teclas } = useLista(resultados, (c) => {
    onChange(c.matricula)
    onEscolher?.(c)
    setFiltrando(false)
  })
  const abrirTodos = () => {
    setFiltrando(false)
    const nomes = [...colaboradores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    abrir(nomes.findIndex((c) => c.matricula === value))
  }

  return (
    <div className="busca" ref={raiz}>
      <label className="campo-bloco">
        <span>{rotulo}</span>
        <input
          className="campo-texto grande"
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={id}
          autoComplete="off"
          autoFocus={autoFocus}
          onClick={() => {
            if (!aberto) abrirTodos()
          }}
          onChange={(e) => {
            onChange(e.target.value)
            setFiltrando(true)
            abrir()
          }}
          onKeyDown={(e) => {
            if (!aberto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
              e.preventDefault()
              abrirTodos()
            } else teclas(e)
          }}
        />
      </label>
      {aberto && (
        <div className="busca-resultados lista-escolha colaboradores" id={id} role="listbox" aria-label="Colaboradores" onMouseDown={(e) => e.preventDefault()}>
          <div className="lista-cab" aria-hidden="true">
            <span>CEMIG</span>
            <span>Nome</span>
            <span>Engelmig</span>
          </div>
          {resultados.map((c, i) => (
            <button type="button" key={c.matricula} role="option" tabIndex={-1} aria-selected={i === ativo} onClick={() => escolher(c)}>
              <span className="mono">{c.matriculaCemig ?? '—'}</span>
              <span className="nome">{c.nome}</span>
              <span className="mono sec">{c.matricula}</span>
            </button>
          ))}
          {!resultados.length && <p className="lista-vazia">Nenhum colaborador encontrado.</p>}
        </div>
      )}
    </div>
  )
}
