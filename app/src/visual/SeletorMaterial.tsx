/** Campo "Adicionar material": clicar abre a lista de A a Z, digitar filtra por nome ou código. */
import { useId, useState } from 'react'
import { useLista } from '../components/useLista'
import { Busca } from './Filtros'

export type OpcaoMaterial = { codigo: string; material: string; unidade: string; detalhe?: string }

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function SeletorMaterial({ opcoes, onEscolher, rotulo }: { opcoes: OpcaoMaterial[]; onEscolher: (codigo: string) => void; rotulo: string }) {
  const id = useId()
  const [termo, setTermo] = useState('')
  const partes = semAcento(termo).split(/\s+/).filter(Boolean)
  const achados = opcoes
    .filter((m) => {
      const texto = semAcento(`${m.codigo} ${m.material}`)
      return partes.every((p) => texto.includes(p))
    })
    .sort((a, b) => a.material.localeCompare(b.material, 'pt-BR', { numeric: true }))
  const { aberto, ativo, raiz, abrir, escolher, teclas } = useLista(achados, (m) => {
    onEscolher(m.codigo)
    setTermo('')
  })

  return (
    <div className="seletor-material" ref={raiz}>
      <Busca
        valor={termo}
        onMudar={(v) => {
          setTermo(v)
          abrir()
        }}
        placeholder="Adicionar material: digite nome ou código"
        rotulo={rotulo}
        campo={{
          role: 'combobox',
          'aria-expanded': aberto,
          'aria-controls': id,
          autoComplete: 'off',
          onClick: () => {
            if (!aberto) abrir()
          },
          onKeyDown: teclas,
        }}
      />
      {aberto && (
        <ul className="sugestoes lista-escolha" id={id} role="listbox" aria-label="Materiais" onMouseDown={(e) => e.preventDefault()}>
          {achados.map((m, i) => (
            <li key={m.codigo}>
              <button type="button" role="option" tabIndex={-1} aria-selected={i === ativo} onClick={() => escolher(m)}>
                <span className="corta">{m.material}</span>
                <span className="mono sec">{m.codigo}</span>
                <span className="sec">{m.detalhe ?? m.unidade}</span>
              </button>
            </li>
          ))}
          {!achados.length && <li className="lista-vazia">Nenhum material encontrado.</li>}
        </ul>
      )}
    </div>
  )
}
