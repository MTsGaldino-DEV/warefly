import { AnimatePresence, motion } from 'motion/react'
import { createContext, useContext, type PointerEvent as EventoPonteiro, type ReactNode } from 'react'
import { Icone } from './Paineis'

/** Cabeçalho de qualquer janela: arrastar, voltar para a janela anterior e fechar. */
export type Moldura = { iniciarArraste: (e: EventoPonteiro) => void; centralizar: () => void; voltar?: { rotulo: string; acao: () => void } }
// eslint-disable-next-line react-refresh/only-export-components
export const MolduraContexto = createContext<Moldura>({ iniciarArraste: () => {}, centralizar: () => {} })

export function Cab({ icone, titulo, subtitulo, selo, onFechar }: { icone: Parameters<typeof Icone>[0]['nome']; titulo: ReactNode; subtitulo?: ReactNode; selo?: ReactNode; onFechar: () => void }) {
  const m = useContext(MolduraContexto)
  return (
    <header className="janela-cab" onPointerDown={m.iniciarArraste} onDoubleClick={m.centralizar} title="Arraste para mover. Dois cliques voltam ao centro.">
      {m.voltar ? (
        <button type="button" className="botao-quadrado" aria-label={`Voltar para ${m.voltar.rotulo}`} title={`Voltar para ${m.voltar.rotulo}`} onClick={m.voltar.acao}>
          <Icone nome="voltar" />
        </button>
      ) : (
        <span className="quadro-icone grande">
          <Icone nome={icone} />
        </span>
      )}
      <div className="janela-titulo">
        <h2>
          {titulo} {selo}
        </h2>
        {(subtitulo || m.voltar) && (
          <span className="sec">
            {m.voltar && <span className="trilha-voltar">Voltar para {m.voltar.rotulo} · </span>}
            {subtitulo}
          </span>
        )}
      </div>
      <span className="alca-arraste" aria-hidden="true">
        <Icone nome="arrastar" />
      </span>
      <button type="button" className="botao-quadrado" aria-label="Fechar" onClick={onFechar} autoFocus>
        <Icone nome="fechar" />
      </button>
    </header>
  )
}

export function Bloco({ rotulo, children, tom }: { rotulo: string; children: ReactNode; tom?: string }) {
  return (
    <div className="bloco-numero">
      <span className={`numero-medio${tom ? ` ${tom}` : ''}`}>{children}</span>
      <span className="sec">{rotulo}</span>
    </div>
  )
}

export function MensagemErro({ erro }: { erro: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {erro && (
        <motion.p key="erro" className="erro-v2" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
          {erro}
        </motion.p>
      )}
    </AnimatePresence>
  )
}
