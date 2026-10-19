import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { mensagemErro } from '../lib/erros'
import { useDados } from './DadosArmazem'
import { Cab, MensagemErro } from './Moldura'
import { nomeLocal, rotuloAcao, tomDoEvento, validarFoto, type CodigoLocal, type Despacho, type Evento, type ItemEvento } from './modelo'
import { Icone } from './Paineis'

const fmt = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString('pt-BR'))

/** Tabela dos itens de um evento: as colunas dependem do que o evento guarda (pedido, envio, retirada, contagem). */
export function ItensDoEvento({ itens }: { itens: ItemEvento[] }) {
  if (!itens.length) return null
  const tem = (k: keyof ItemEvento) => itens.some((i) => i[k] !== undefined)
  const colunas: { titulo: string; valor: (i: ItemEvento) => string; alerta?: (i: ItemEvento) => boolean }[] = []
  if (tem('solicitado')) colunas.push({ titulo: 'Solicitado', valor: (i) => fmt(i.solicitado) })
  if (tem('aprovado')) colunas.push({ titulo: 'Aprovado', valor: (i) => fmt(i.aprovado), alerta: (i) => (i.aprovado ?? 0) < (i.solicitado ?? 0) })
  if (tem('enviado')) colunas.push({ titulo: 'Enviado', valor: (i) => fmt(i.enviado) })
  if (tem('recebido')) colunas.push({ titulo: 'Recebido', valor: (i) => fmt(i.recebido), alerta: (i) => i.recebido !== undefined && i.recebido !== i.enviado })
  if (tem('qtd')) colunas.push({ titulo: 'Quantidade', valor: (i) => fmt(i.qtd) })
  if (tem('sistema')) colunas.push({ titulo: 'No sistema', valor: (i) => fmt(i.sistema) })
  if (tem('contado')) colunas.push({ titulo: 'Contado', valor: (i) => fmt(i.contado) })
  if (tem('diferenca'))
    colunas.push({ titulo: 'Diferença', valor: (i) => (i.diferenca === undefined ? '—' : i.diferenca === 0 ? 'Confere' : `${i.diferenca > 0 ? '+' : '−'}${Math.abs(i.diferenca).toLocaleString('pt-BR')}`), alerta: (i) => !!i.diferenca })
  const motivo = tem('motivo')
  return (
    <div className="tabela-detalhe itens-evento" role="table" aria-label="Itens do evento" style={{ ['--colunas' as string]: colunas.length + (motivo ? 1 : 0) }}>
      <div className="linha-detalhe cab" role="row">
        <span role="columnheader">Material</span>
        {colunas.map((c) => (
          <span key={c.titulo} role="columnheader" className="num">
            {c.titulo}
          </span>
        ))}
        {motivo && <span role="columnheader">Motivo</span>}
      </div>
      {itens.map((i) => (
        <div key={i.codigo} className="linha-detalhe" role="row">
          <span role="cell" className="celula-material">
            <span>{i.descricao}</span>
            <span className="mono sec">
              {i.codigo} · {i.unidade}
            </span>
          </span>
          {colunas.map((c) => (
            <span key={c.titulo} role="cell" className={`num${c.alerta?.(i) ? ' texto-alerta' : ''}`}>
              {c.valor(i)}
            </span>
          ))}
          {motivo && (
            <span role="cell" className="sec">
              {i.motivo ?? '—'}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

/** Um evento do log: quando, quem, o que; os itens abrem no clique. */
export function LinhaEvento({ e, comDocumento = false }: { e: Evento; comDocumento?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const temItens = e.itens.length > 0
  return (
    <li className={`evento ${tomDoEvento(e.acao)}`}>
      <span className="evento-marco" aria-hidden="true" />
      <div className="evento-corpo">
        <div className="evento-topo">
          <span className={`selo ${tomDoEvento(e.acao)}`}>{rotuloAcao(e.acao)}</span>
          {comDocumento && e.codigo && <span className="mono sec">{e.codigo}</span>}
          <span className="sec peq">
            {e.quando} · {e.ator}
          </span>
        </div>
        <span className="evento-resumo">{e.resumo}</span>
        {temItens && (
          <button type="button" className="mini-botao" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
            {aberto ? 'Esconder itens' : `Ver ${e.itens.length} ${e.itens.length === 1 ? 'item' : 'itens'}`}
          </button>
        )}
        <AnimatePresence initial={false}>
          {aberto && (
            <motion.div key="itens" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
              <ItensDoEvento itens={e.itens} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  )
}

/** Lê eventos de novo sempre que o Início termina de recarregar (depois de cada ação). */
function useEventos<K extends string>(carregar: (chave: K) => Promise<Evento[]>, chave: K) {
  const { carregando } = useDados()
  const [estado, setEstado] = useState<{ chave: string; eventos: Evento[] | null; erro: string | null }>({ chave, eventos: null, erro: null })
  useEffect(() => {
    if (carregando) return
    let ativo = true
    carregar(chave).then(
      (eventos) => ativo && setEstado({ chave, eventos, erro: null }),
      (e: unknown) => ativo && setEstado({ chave, eventos: [], erro: mensagemErro(e) }),
    )
    return () => {
      ativo = false
    }
  }, [carregar, chave, carregando])
  return estado.chave === chave ? estado : { chave, eventos: null, erro: null }
}

/** Histórico de um documento (solicitação, despacho, retirada, contagem, reserva): tudo o que aconteceu com ele. */
export function HistoricoDocumento({ id, titulo = 'Histórico' }: { id: string; titulo?: string }) {
  const { historicoDe } = useDados()
  const { eventos, erro } = useEventos(historicoDe, id)
  return (
    <section className="secao-janela historico-doc" aria-label={titulo}>
      <h3>
        <Icone nome="relogio" /> {titulo}
      </h3>
      <MensagemErro erro={erro} />
      {eventos === null ? (
        <p className="nota-v2">Carregando o histórico…</p>
      ) : eventos.length === 0 ? (
        <p className="nota-v2">Nada registrado ainda. O histórico começa a contar a partir de 19/10/2026.</p>
      ) : (
        <ol className="lista-eventos">
          {eventos.map((e) => (
            <LinhaEvento key={e.id} e={e} comDocumento={e.entidade !== eventos[0].entidade} />
          ))}
        </ol>
      )}
    </section>
  )
}

/** Inventários de um local: cada contagem com o que foi encontrado no dia (sistema, contado, diferença). */
export function JanelaInventarios({ codigo, onFechar }: { codigo: CodigoLocal; onFechar: () => void }) {
  const { inventariosDe } = useDados()
  const { eventos, erro } = useEventos(inventariosDe, codigo)
  const [so, setSo] = useState<'fechados' | 'todos'>('fechados')
  const fechados = ['inventario.aprovado', 'inventario.lancado', 'inventario.cancelado']
  const lista = (eventos ?? []).filter((e) => so === 'todos' || fechados.includes(e.acao))
  return (
    <>
      <Cab icone="relogio" titulo={`Inventários · ${codigo === '211' ? '211 Geral' : nomeLocal(codigo)}`} subtitulo="Quando foi feito, por quem e o que foi encontrado em cada contagem" onFechar={onFechar} />
      <div className="janela-corpo">
        <div className="chips-v2" role="group" aria-label="O que mostrar">
          <button type="button" className="chip-v2" aria-pressed={so === 'fechados'} onClick={() => setSo('fechados')}>
            Inventários fechados
          </button>
          <button type="button" className="chip-v2" aria-pressed={so === 'todos'} onClick={() => setSo('todos')}>
            Todos os passos
          </button>
        </div>
        <MensagemErro erro={erro} />
        {eventos === null ? (
          <p className="nota-v2">Carregando…</p>
        ) : lista.length === 0 ? (
          <p className="vazio-v2">Nenhum inventário registrado neste local desde 19/10/2026.</p>
        ) : (
          <ol className="lista-eventos">
            {lista.map((e) => (
              <LinhaEvento key={e.id} e={e} comDocumento />
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

/** Fotos do material despachado: quem despacha fotografa o que está saindo. */
export function FotosDespacho({ d }: { d: Despacho }) {
  const { anexarFotoDespacho, linksDasFotos, poderes } = useDados()
  const entrada = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [links, setLinks] = useState<{ chave: string; urls: string[] }>({ chave: '', urls: [] })
  const fotos = d.fotos ?? []
  const chave = fotos.map((f) => f.caminho).join('|')

  useEffect(() => {
    if (!chave) return
    let ativo = true
    linksDasFotos(chave.split('|')).then(
      (urls) => ativo && setLinks({ chave, urls }),
      (e: unknown) => ativo && setErro(mensagemErro(e)),
    )
    return () => {
      ativo = false
    }
  }, [chave, linksDasFotos])

  const escolher = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivos = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!arquivos.length) return
    const ruim = arquivos.map(validarFoto).find((v) => 'erro' in v)
    if (ruim && 'erro' in ruim) return setErro(ruim.erro)
    setErro(null)
    setEnviando(true)
    try {
      for (const a of arquivos) await anexarFotoDespacho(d.id, a)
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setEnviando(false)
    }
  }

  const urls = links.chave === chave ? links.urls : []
  return (
    <section className="secao-janela fotos-despacho" aria-label="Fotos do material despachado">
      <h3>
        <Icone nome="caixa" /> Fotos do material
      </h3>
      {fotos.length === 0 && <p className="nota-v2">Nenhuma foto ainda. Fotografe o material na caminhonete antes de sair: ajuda a conferir na base.</p>}
      {fotos.length > 0 && (
        <div className="grade-fotos">
          {fotos.map((f, i) => (
            <a key={f.caminho} className="foto-despacho" href={urls[i] || undefined} target="_blank" rel="noopener noreferrer" title={`Foto de ${f.enviadaPor} em ${f.enviadaEm}`}>
              {urls[i] ? <img src={urls[i]} alt={`Foto ${i + 1} do material do despacho ${d.numero}`} loading="lazy" /> : <span className="sec peq">carregando…</span>}
              <span className="sec peq">
                {f.enviadaEm} · {f.enviadaPor}
              </span>
            </a>
          ))}
        </div>
      )}
      {poderes.opera211 && (
        <>
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden onChange={(e) => void escolher(e)} aria-label={`Fotos do material do despacho ${d.numero}`} />
          <button type="button" className="botao-v2 claro baixo largura-auto" onClick={() => entrada.current?.click()} disabled={enviando}>
            <span className="botao-v2-texto">
              <Icone nome="mais" /> {enviando ? 'Enviando a foto…' : fotos.length ? 'Mais uma foto' : 'Fotografar o material'}
            </span>
          </button>
        </>
      )}
      <MensagemErro erro={erro} />
    </section>
  )
}
