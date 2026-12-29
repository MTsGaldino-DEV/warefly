import { AnimatePresence, motion, useDragControls, useMotionValue } from 'motion/react'
import { useContext, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { ColaboradorBusca } from '../components/ColaboradorBusca'
import { mensagemErro } from '../lib/erros'
import { useDados, type Analise, type NovaRetirada, type NovoDespacho, type Portador, type SeriaisDoItem } from './DadosArmazem'
import { decisaoDe } from './dados'
import {
  aCaminho,
  atendimento,
  BASES,
  capacidade,
  emCaixas,
  lerCodigo,
  materiaisDoLocal,
  naFila,
  nivelDaEquipe,
  nivelDoItem,
  nivelDoLocal,
  nomeLocal,
  basesPadrao,
  contaDoCarro,
  diasAtras,
  docDaRetirada,
  docDoDespacho,
  colaborador,
  dataOrdenavel,
  RECURSOS,
  retiradaPendente,
  retiradasDaMatricula,
  equipeDe,
  equipesDaOrigem,
  estoqueDaEquipe,
  estoqueDoCarro,
  normalizarPlaca,
  podeRetirar,
  RETIRAM_DO_211,
  saldoReserva,
  TIPOS_EQUIPE,
  validarEquipe,
  type CodigoBase,
  type CodigoLocal,
  type Decisao,
  type Despacho,
  type ItemRetirada,
  type LinhaEstoque,
  type MaterialDoLocal,
  type Nivel,
  type NivelItem,
  type Equipe,
  type Reserva,
  type Retirada,
  type Solicitacao,
  type Supervisor,
  type TipoEquipe,
} from './modelo'
import { Busca, Chave, MultiSelecao, Ordenar } from './Filtros'
import { Bloco, Cab, MensagemErro, MolduraContexto, type Moldura } from './Moldura'
import type { DocumentoGuia } from './Guia'
import { MOLA } from './movimento'
import { FotosDespacho, HistoricoDocumento, JanelaInventarios } from './Historico'
import { JanelaContagem, JanelaImportarReservas, JanelaNovaSolicitacao } from './Operacao'
import { JanelaEstoqueLocais } from './Separacao'
import { CampoGuiaAssinada, Contador, Icone, Trilho, type ConteudoJanela } from './Paineis'
import { CLASSE_DECISAO, ROTULO_SITUACAO, SELO_CAPACIDADE, SELO_NIVEL, subtituloLocal, TEXTO_CAPACIDADE, TEXTO_NIVEL, TEXTO_NIVEL_CARRO, TOM_NIVEL, TOM_SITUACAO } from './rotulos'

/** Rota do cadastro de equipes que já grava no banco, enquanto a tela nova não cadastra. */
const ROTA_EQUIPES = '/cadastros/equipes'

type Props = {
  conteudo: ConteudoJanela | null
  onFechar: () => void
  /** Abre uma janela no lugar da atual (sem voltar). As janelas internas usam a versão com voltar. */
  onAbrir: (j: ConteudoJanela) => void
  onGuia: (d: DocumentoGuia) => void
  palco: RefObject<HTMLDivElement | null>
  despachos: Despacho[]
  retiradas: Retirada[]
  /** Aprova a solicitação e gera o despacho. Falha volta como erro para a janela mostrar. */
  onGerar: (s: Solicitacao, a: Analise) => Promise<void>
  /** Despacho sem solicitação: só com RECURSOS.despachoAvulso. */
  onCriarDespacho?: (d: NovoDespacho) => Promise<void>
  onCriarRetirada: (r: NovaRetirada) => Promise<void>
  equipes: Equipe[]
  /** Cadastro pela tela nova: só com RECURSOS.cadastroEquipe. */
  onSalvarEquipe?: (e: Equipe) => Promise<void>
  /** Nome do usuário logado (responsável do almoxarifado). */
  responsavel: string
}
type Acoes = Omit<Props, 'conteudo' | 'palco'>


function rotuloJanela(c: ConteudoJanela, solicitacoes: Solicitacao[]): string {
  switch (c.tipo) {
    case 'analise':
      return solicitacoes.find((s) => s.id === c.id)?.numero ?? 'solicitação'
    case 'despacho':
      return c.despacho.numero
    case 'retirada':
      return c.retirada.numero
    case 'local':
      return c.codigo === '211' ? 'estoque central' : nomeLocal(c.codigo)
    case 'reservas':
      return 'reservas'
    case 'historico':
      return 'histórico'
    case 'novoDespacho':
      return 'novo despacho'
    case 'novaRetirada':
      return 'nova retirada'
    case 'equipe':
      return c.id ? 'editar equipe' : 'nova equipe'
    case 'resumoEquipe':
      return 'equipe'
    case 'historicoRetiradas':
      return c.matricula ? `retiradas da mat. ${c.matricula}` : 'histórico de retiradas'
    case 'novaSolicitacao':
      return 'nova solicitação'
    case 'contagem':
      return `contagem de ${nomeLocal(c.codigo)}`
    case 'importarReservas':
      return 'importar reservas'
    case 'estoqueLocais':
      return 'estoque por local'
    case 'inventarios':
      return `inventários de ${c.codigo === '211' ? '211 Geral' : nomeLocal(c.codigo)}`
  }
}

/** Janela grande no centro, por cima do mapa, arrastável pelo cabeçalho. Cada janela aberta de dentro de outra ganha "voltar". */
export function JanelaDetalhe({ conteudo, onFechar, palco, ...resto }: Props) {
  const { solicitacoes } = useDados()
  const controles = useDragControls()
  const x = useMotionValue(0)
  const y = useMotionValue(0)

  // Fechou: a próxima janela abre de novo no centro.
  useEffect(() => {
    if (conteudo) return
    x.set(0)
    y.set(0)
  }, [conteudo, x, y])

  useEffect(() => {
    if (!conteudo) return
    // Fase de captura: o Esc fecha só a janela, sem fechar a gaveta atrás. Com a guia aberta, o Esc é dela.
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.classList.contains('com-guia')) return
      // Com a lista suspensa aberta, o Esc fecha só ela.
      if (e.target instanceof HTMLOptionElement) return
      e.stopImmediatePropagation()
      onFechar()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [conteudo, onFechar])

  const moldura: Moldura = {
    iniciarArraste: (e) => {
      if ((e.target as Element).closest('button, input, select, textarea, a, label')) return
      controles.start(e)
    },
    centralizar: () => {
      x.set(0)
      y.set(0)
    },
    voltar: conteudo?.voltar ? { rotulo: rotuloJanela(conteudo.voltar, solicitacoes), acao: () => conteudo.voltar && resto.onAbrir(conteudo.voltar) } : undefined,
  }
  const abrirFilho = (j: ConteudoJanela) => conteudo && resto.onAbrir({ voltar: conteudo, ...j })
  const chave = conteudo ? `${conteudo.tipo}-${rotuloJanela(conteudo, solicitacoes)}-${'codigo' in conteudo ? conteudo.codigo : ''}` : ''

  return (
    <AnimatePresence>
      {conteudo && (
        <>
          <motion.div key="janela-veu" className="janela-veu" onClick={onFechar} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.section
            key="janela"
            className="vidro janela"
            role="dialog"
            aria-modal="true"
            aria-label={rotuloJanela(conteudo, solicitacoes)}
            drag
            dragControls={controles}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            dragConstraints={palco}
            style={{ x, y }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={MOLA}
          >
            <MolduraContexto.Provider value={moldura}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={chave} className="janela-miolo" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.16 }}>
                  <ConteudoDaJanela conteudo={conteudo} onFechar={onFechar} {...resto} onAbrir={abrirFilho} />
                </motion.div>
              </AnimatePresence>
            </MolduraContexto.Provider>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  )
}

function ConteudoDaJanela({ conteudo, ...p }: Acoes & { conteudo: ConteudoJanela }) {
  const { solicitacoes, reservas } = useDados()
  switch (conteudo.tipo) {
    case 'analise': {
      const s = solicitacoes.find((x) => x.id === conteudo.id)
      if (!s) return <Cab icone="caixa" titulo="Solicitação não encontrada" onFechar={p.onFechar} />
      return <JanelaAnalise s={s} {...p} />
    }
    case 'despacho':
      // A janela guarda uma cópia; a versão viva vem da lista.
      return <JanelaDespacho d={p.despachos.find((x) => x.id === conteudo.despacho.id) ?? conteudo.despacho} {...p} />
    case 'retirada':
      // A janela guarda uma cópia; a versão viva (com a guia anexada) vem da lista.
      return <JanelaRetirada r={p.retiradas.find((x) => x.id === conteudo.retirada.id) ?? conteudo.retirada} {...p} />
    case 'historicoRetiradas':
      return <JanelaHistoricoRetiradas key={conteudo.matricula ?? ''} inicialMatricula={conteudo.matricula} {...p} />
    case 'local':
      return <JanelaLocal codigo={conteudo.codigo} {...p} />
    case 'reservas':
      return <JanelaReservas reservas={reservas} inicial={conteudo.selecionadas} onFechar={p.onFechar} />
    case 'novaSolicitacao':
      return <JanelaNovaSolicitacao baseInicial={conteudo.base} onFechar={p.onFechar} onAbrir={p.onAbrir} />
    case 'contagem':
      return <JanelaContagem codigo={conteudo.codigo} onFechar={p.onFechar} />
    case 'importarReservas':
      return <JanelaImportarReservas onFechar={p.onFechar} />
    case 'estoqueLocais':
      return <JanelaEstoqueLocais onFechar={p.onFechar} onAbrir={p.onAbrir} />
    case 'inventarios':
      return <JanelaInventarios codigo={conteudo.codigo} onFechar={p.onFechar} />
    case 'historico':
      return <JanelaHistorico {...p} />
    case 'novoDespacho':
      return <JanelaNovoDespacho baseInicial={conteudo.base} solicitacaoInicial={conteudo.solicitacaoId} {...p} />
    case 'novaRetirada':
      return <JanelaNovaRetirada inicialMatricula={conteudo.matricula} inicialLocal={conteudo.local} {...p} />
    case 'equipe':
      return <JanelaEquipe id={conteudo.id} liberar={conteudo.liberar} matricula={conteudo.matricula} {...p} />
    case 'resumoEquipe':
      return <JanelaResumoEquipe id={conteudo.id} {...p} />
  }
}

function Seriais({ seriais }: { seriais?: string[] }) {
  if (!seriais?.length) return null
  return (
    <details className="seriais-v2">
      <summary>{seriais.length} seriais</summary>
      <span className="mono">{seriais.join(', ')}</span>
    </details>
  )
}

// ---------------------------------------------------------------------------
// Análise da solicitação

const despachoDe = (s: Solicitacao, despachos: Despacho[]): Despacho | undefined => (s.despacho ? despachos.find((d) => d.numero === s.despacho) : undefined)

function JanelaAnalise({ s, despachos, onGerar, onGuia, onAbrir, onFechar }: Acoes & { s: Solicitacao }) {
  const { estoques, motivos: todosMotivos, poderes, serializados, aprovarSolicitacao, cancelarSolicitacao, devolverSolicitacao } = useDados()
  const motivosReducao = todosMotivos.filter((m) => m.uso === 'reducao')
  const motivosCancelamento = todosMotivos.filter((m) => m.uso === 'cancelamento')
  const despacho = despachoDe(s, despachos)
  const gerado = !naFila(s) && despacho ? despacho : undefined
  // A gestão aprova e define as quantidades; o operador do 211 despacha exatamente o aprovado ou devolve. A base só acompanha.
  const aprovando = s.situacao === 'aguardando' && poderes.aprova
  const despachando = s.situacao === 'aprovada' && poderes.opera211
  const somenteLeitura = !aprovando
  const temSerializado = s.itens.some((i) => i.aprovado > 0 && serializados.has(i.codigo))
  const [veiculo, setVeiculo] = useState('')
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivoDevolucao, setMotivoDevolucao] = useState('')
  const [cancelando, setCancelando] = useState(false)
  const [motivoCancelamento, setMotivoCancelamento] = useState('')
  const [textoCancelamento, setTextoCancelamento] = useState('')
  const [qtds, setQtds] = useState<Record<string, number>>(() => Object.fromEntries(s.itens.map((i) => [i.codigo, i.aprovado])))
  const [motivos, setMotivos] = useState<Record<string, string>>({})
  const [obs, setObs] = useState<Record<string, string>>({})
  const [obsGeral, setObsGeral] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)

  const linhas = s.itens.map((i) => {
    // Já aprovada: sai no máximo o aprovado. Na fila: no máximo o disponível do 211.
    const limite = s.situacao === 'aprovada' ? i.aprovado : Math.min(i.solicitado, i.disponivel)
    const qtd = qtds[i.codigo] ?? 0
    return { i, limite, qtd, decisao: decisaoDe(i, qtd) }
  })
  const pct = atendimento(linhas.map((l) => ({ solicitado: l.i.solicitado, aprovado: l.qtd })))
  const conta = (d: Decisao[]) => linhas.filter((l) => d.includes(l.decisao)).length
  const nivelBase = nivelDoLocal(estoques[s.base] ?? [])
  const cap = capacidade(s)
  const exigeTexto = (m: string | undefined) => !!m && !!motivosReducao.find((x) => x.descricao === m)?.exigeTexto

  function definir(codigo: string, valor: number, limite: number) {
    setQtds((q) => ({ ...q, [codigo]: Math.max(0, Math.min(limite, Number.isFinite(valor) ? Math.round(valor) : 0)) }))
    setErro(null)
  }

  async function gerar(modo: 'separar' | 'despachar') {
    if (!linhas.some((l) => l.qtd > 0)) {
      setErro(`Nenhum material aprovado. Aprove ao menos um item${modo === 'despachar' ? ' para gerar o despacho' : ''}.`)
      return
    }
    // Redução só precisa de motivo na aprovação; a solicitação já aprovada só despacha.
    const reduzidos = s.situacao === 'aguardando' ? linhas.filter((l) => l.decisao !== 'Aprovado') : []
    const semMotivo = reduzidos.filter((l) => !motivos[l.i.codigo] && !(l.decisao === 'Sem saldo'))
    if (semMotivo.length) {
      setErro(`Falta o motivo da redução em: ${semMotivo.map((l) => l.i.material).join(', ')}. Escolha o motivo na coluna Motivo.`)
      return
    }
    const semTexto = reduzidos.filter((l) => exigeTexto(motivos[l.i.codigo]) && !obs[l.i.codigo]?.trim())
    if (semTexto.length) {
      setErro(`O motivo escolhido precisa de observação em: ${semTexto.map((l) => l.i.material).join(', ')}. Escreva no campo abaixo da escolha.`)
      return
    }
    // Item sem saldo no 211 vai com o motivo padrão.
    const comPadrao = Object.fromEntries(linhas.map((l) => [l.i.codigo, motivos[l.i.codigo] ?? (l.decisao === 'Sem saldo' ? 'Sem saldo no 211' : '')]))
    setGravando(true)
    setErro(null)
    try {
      const analise = { qtds, motivos: comPadrao, obs, obsGeral, veiculo }
      if (modo === 'separar') await aprovarSolicitacao(s, analise)
      else await onGerar(s, analise)
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  async function devolver() {
    if (!motivoDevolucao.trim()) return setErro('Escreva o que faltou, para a gestão reaprovar. Ex.: só 2 medidores no 211.')
    setGravando(true)
    setErro(null)
    try {
      await devolverSolicitacao(s, motivoDevolucao.trim())
      onFechar()
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  async function cancelar() {
    if (!motivoCancelamento) return setErro('Escolha o motivo do cancelamento.')
    const exige = motivosCancelamento.find((m) => m.descricao === motivoCancelamento)?.exigeTexto ?? !motivosCancelamento.length
    if (exige && !textoCancelamento.trim()) return setErro('O motivo escolhido precisa de explicação. Escreva no campo abaixo da escolha.')
    const motivo = [motivoCancelamento, textoCancelamento.trim()].filter(Boolean).join(' · ')
    setGravando(true)
    setErro(null)
    try {
      await cancelarSolicitacao(s, motivo)
      onFechar()
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  return (
    <>
      <Cab
        icone="caixa"
        titulo={
          <>
            {s.numero} · {nomeLocal(s.base)} <span className="sec mono">{s.base}</span>
          </>
        }
        subtitulo={`Aberta em ${s.aberta} · ${s.itens.length} ${s.itens.length === 1 ? 'material' : 'materiais'}`}
        selo={
          <>
            <span className={`selo ${gerado ? 'neutro' : TOM_SITUACAO[s.situacao]}`}>{gerado ? 'Despachada' : ROTULO_SITUACAO[s.situacao]}</span>
            {aprovando && <span className={`selo ${SELO_CAPACIDADE[cap]}`}>{TEXTO_CAPACIDADE[cap]}</span>}
          </>
        }
        onFechar={onFechar}
      />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          {s.devolucao && (
            <p className="erro-v2" role="status">
              Devolvida pelo 211 em {s.devolucao.em} por {s.devolucao.por}: {s.devolucao.motivo}. {poderes.aprova ? 'Reaprove com o disponível de hoje.' : 'Aguardando a gestão reaprovar.'}
            </p>
          )}
          <div className="tabela-detalhe analise" role="table" aria-label="Materiais da solicitação">
            <div className="linha-detalhe cab" role="row">
              <span role="columnheader">Material</span>
              <span role="columnheader" className="num">Solicitado</span>
              <span role="columnheader" className="num">Disp. no 211</span>
              <span role="columnheader" className="num">Saldo na base</span>
              <span role="columnheader" className="num">Consumo 90 d</span>
              <span role="columnheader">{aprovando ? 'Aprovar' : 'Aprovado'}</span>
              <span role="columnheader">Situação</span>
              <span role="columnheader">Motivo e observação</span>
            </div>
            {linhas.map(({ i, limite, qtd, decisao }, n) => (
              <motion.div key={i.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * n }}>
                <span role="cell" className="celula-material">
                  <strong>{i.material}</strong>
                  <span className="mono sec">{i.codigo}</span>
                </span>
                <span role="cell" className="num">
                  {i.solicitado.toLocaleString('pt-BR')} <span className="sec">{i.unidade}</span>
                </span>
                <span role="cell" className={`num celula-material${i.disponivel < i.solicitado && s.situacao === 'aguardando' ? ' texto-alerta' : ''}`}>
                  <span>{i.disponivel.toLocaleString('pt-BR')}</span>
                  {i.separadoPara.length > 0 && (
                    <span className="sec peq" title="Aprovado para outras bases e ainda não despachado">
                      separado: {i.separadoPara.map((x) => `${x.base} ${x.qtd.toLocaleString('pt-BR')}`).join(', ')}
                    </span>
                  )}
                </span>
                <span role="cell" className="num">
                  {i.saldoBase.toLocaleString('pt-BR')}
                </span>
                <span role="cell" className="num sec">
                  {i.consumo90.toLocaleString('pt-BR')}
                </span>
                <span role="cell" className="celula-qtd">
                  {somenteLeitura ? (
                    <strong>
                      {qtd.toLocaleString('pt-BR')} <span className="sec">{i.unidade}</span>
                    </strong>
                  ) : (
                    <>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={limite}
                        value={qtd}
                        aria-label={`Quantidade aprovada de ${i.material} (até ${limite})`}
                        onChange={(e) => definir(i.codigo, Number(e.target.value), limite)}
                      />
                      <button type="button" className="mini-botao" onClick={() => definir(i.codigo, limite, limite)} disabled={qtd === limite}>
                        Máx.
                      </button>
                      <button type="button" className="mini-botao" onClick={() => definir(i.codigo, 0, limite)} disabled={qtd === 0}>
                        Zerar
                      </button>
                    </>
                  )}
                </span>
                <span role="cell">
                  <span className={`selo ${CLASSE_DECISAO[decisao]}`}>{decisao}</span>
                </span>
                <span role="cell" className="celula-motivo">
                  {decisao === 'Aprovado' ? (
                    <span className="sec">—</span>
                  ) : somenteLeitura ? (
                    <span className="sec">{[motivos[i.codigo] ?? (decisao === 'Sem saldo' ? 'Sem saldo no 211' : '—'), obs[i.codigo]].filter(Boolean).join(' · ')}</span>
                  ) : (
                    <>
                      <select
                        className="seletor-v2"
                        value={motivos[i.codigo] ?? ''}
                        aria-label={`Motivo da redução de ${i.material}`}
                        onChange={(e) => {
                          setMotivos((m) => ({ ...m, [i.codigo]: e.target.value }))
                          setErro(null)
                        }}
                      >
                        <option value="">{decisao === 'Sem saldo' ? 'Sem saldo no 211' : 'Escolha o motivo'}</option>
                        {motivosReducao.map((m) => (
                          <option key={m.descricao}>{m.descricao}</option>
                        ))}
                      </select>
                      <input
                        className="campo-texto"
                        type="text"
                        placeholder={exigeTexto(motivos[i.codigo]) ? 'Escreva o motivo' : 'Observação (opcional)'}
                        value={obs[i.codigo] ?? ''}
                        aria-label={`Observação sobre ${i.material}`}
                        onChange={(e) => {
                          setObs((o) => ({ ...o, [i.codigo]: e.target.value }))
                          setErro(null)
                        }}
                      />
                    </>
                  )}
                </span>
              </motion.div>
            ))}
          </div>
          <p className="nota-v2">
            {s.situacao === 'aprovada'
              ? 'Aprovada pela gestão: o material está separado para a base e o despacho leva exatamente o aprovado. Faltou material? Devolva para a gestão.'
              : 'Disponível no 211 = físico menos o que está separado para outras bases. Aprove no máximo o disponível.'}
          </p>
          {s.observacao && <p className="nota-v2">Observação da base: {s.observacao}</p>}
          {despachando && (
            <label className="campo-bloco">
              <span>Observação do despacho</span>
              <textarea rows={2} value={obsGeral} onChange={(e) => setObsGeral(e.target.value)} placeholder="Ex.: combinar entrega com o supervisor, material chega na quinta" />
            </label>
          )}
          <HistoricoDocumento id={s.id} />
        </div>

        <aside className="janela-lateral">
          <div className="cartao-resumo">
            <div className="rotulo-trilho">
              <span>Atendimento</span>
              <span className="sec">{pct}%</span>
            </div>
            <div className="numero-grande">
              <Contador valor={pct} />
              <span className="unidade">% do pedido</span>
            </div>
            <Trilho pct={pct} tom={pct < 50 ? 'alerta' : 'ok'} />
            <div className="contagens">
              <span>
                <span className="ponto ok" /> {conta(['Aprovado'])} aprovados
              </span>
              <span>
                <span className="ponto transito" /> {conta(['Reduzido'])} reduzidos
              </span>
              <span>
                <span className="ponto alerta" /> {conta(['Sem saldo', 'Cancelado'])} sem atendimento
              </span>
            </div>
          </div>
          <button type="button" className="linha-simples" onClick={() => onAbrir({ tipo: 'local', codigo: s.base })}>
            <span className={`bloco-mini nivel-${nivelBase}`} aria-hidden="true" />
            <span className="corta">Estoque de {nomeLocal(s.base)}</span>
            <span className={`selo ${SELO_NIVEL[nivelBase]}`}>{TEXTO_NIVEL[nivelBase]}</span>
          </button>
          <div className="campo-v2">
            Despacho: <b className="mono">{despacho?.numero ?? s.despacho ?? 'o número sai ao gerar'}</b>
          </div>
          <div className="campo-v2">
            Entregar para:{' '}
            <b>
              {nomeLocal(s.base)} ({s.base})
            </b>
          </div>
          {despachando && (
            <label className="campo-bloco">
              <span>Veículo do despacho (placa)</span>
              <input className="campo-texto" value={veiculo} onChange={(e) => setVeiculo(e.target.value)} placeholder="Ex.: QXP4E21" />
            </label>
          )}
          <MensagemErro erro={erro} />
          {aprovando && (
            <>
              <motion.button type="button" className="botao-v2" onClick={() => void gerar('separar')} whileTap={{ scale: 0.97 }} disabled={gravando}>
                {gravando ? 'Gravando…' : 'Aprovar'}
              </motion.button>
              <p className="nota-v2">Aprovar reserva o material para esta base (sai do disponível das outras) e manda para a Separação do 211. O operador do 211 separa e despacha exatamente o aprovado.</p>
            </>
          )}
          {despachando && (
            <>
              <motion.button type="button" className="botao-v2" onClick={() => void gerar('despachar')} whileTap={{ scale: 0.97 }} disabled={gravando}>
                {gravando ? 'Gravando…' : 'Gerar despacho'}
              </motion.button>
              {temSerializado && <p className="nota-v2">Tem medidor: depois de gerar, registre os seriais na janela do despacho.</p>}
              {devolvendo ? (
                <div className="pilha">
                  <input
                    className="campo-texto"
                    value={motivoDevolucao}
                    onChange={(e) => setMotivoDevolucao(e.target.value)}
                    placeholder="O que faltou? Ex.: só 2 medidores no 211"
                    aria-label="Motivo da devolução para a gestão"
                  />
                  <button type="button" className="botao-v2 claro" onClick={() => void devolver()} disabled={gravando}>
                    Confirmar devolução para a gestão
                  </button>
                </div>
              ) : (
                <button type="button" className="link-concluidas" onClick={() => setDevolvendo(true)}>
                  Faltou material: devolver para a gestão
                </button>
              )}
            </>
          )}
          {naFila(s) && poderes.aprova && (
            <>
              {cancelando ? (
                <div className="pilha">
                  {motivosCancelamento.length > 0 && (
                    <select className="seletor-v2" value={motivoCancelamento} onChange={(e) => setMotivoCancelamento(e.target.value)} aria-label="Motivo do cancelamento">
                      <option value="">Escolha o motivo do cancelamento</option>
                      {motivosCancelamento.map((m) => (
                        <option key={m.descricao}>{m.descricao}</option>
                      ))}
                    </select>
                  )}
                  <input
                    className="campo-texto"
                    value={motivosCancelamento.length ? textoCancelamento : motivoCancelamento}
                    onChange={(e) => (motivosCancelamento.length ? setTextoCancelamento(e.target.value) : setMotivoCancelamento(e.target.value))}
                    placeholder={motivosCancelamento.length ? 'Explicação (obrigatória em "Outro")' : 'Motivo do cancelamento'}
                    aria-label={motivosCancelamento.length ? 'Explicação do cancelamento' : 'Motivo do cancelamento'}
                  />
                  <button type="button" className="botao-v2 claro" onClick={() => void cancelar()} disabled={gravando}>
                    Confirmar cancelamento
                  </button>
                </div>
              ) : (
                <button type="button" className="link-concluidas" onClick={() => setCancelando(true)}>
                  Cancelar solicitação
                </button>
              )}
            </>
          )}
          {naFila(s) && !aprovando && !despachando && (
            <p className="nota-v2">{s.situacao === 'aprovada' ? 'Aprovada pela gestão do almoxarifado, aguardando o despacho do 211.' : 'Aguardando a aprovação da gestão do almoxarifado.'}</p>
          )}
          {gerado && (
            <motion.div className="botao-v2 confirmado estatico" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={MOLA}>
              <span className="botao-v2-texto">
                <Icone nome="check" /> Despacho {gerado.numero} gerado
              </span>
            </motion.div>
          )}
          {despacho && (
            <div className="pilha">
              <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'despacho', despacho })}>
                <span className="botao-v2-texto">
                  <Icone nome="documento" /> Abrir despacho {despacho.numero}
                </span>
              </button>
              <button type="button" className="botao-v2 claro" onClick={() => onGuia({ tipo: 'despacho', despacho })}>
                <span className="botao-v2-texto">
                  <Icone nome="imprimir" /> Imprimir guia do despacho
                </span>
              </button>
              {gerado && <p className="nota-v2">A solicitação saiu da fila e está no histórico.</p>}
            </div>
          )}
        </aside>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Despacho para base: o que leva, por quem, para onde, quem recebeu

function JanelaDespacho({ d, onGuia, onAbrir, onFechar }: Acoes & { d: Despacho }) {
  const { solicitacoes, poderes, forcarRecebimentoDespacho } = useDados()
  const solicitacao = solicitacoes.find((s) => s.numero === d.solicitacao)
  const [forcando, setForcando] = useState(false)
  const [erroForcar, setErroForcar] = useState<string | null>(null)

  async function forcar() {
    setForcando(true)
    setErroForcar(null)
    try {
      await forcarRecebimentoDespacho(d)
    } catch (e) {
      setErroForcar(mensagemErro(e))
    } finally {
      setForcando(false)
    }
  }
  const etapas: { titulo: string; texto: string; estado: 'feito' | 'atual' | 'pendente' | 'alerta' }[] = d.portador
    ? [
        { titulo: 'Retirado no balcão', texto: `${d.saida} · ${d.portador} levou`, estado: 'feito' },
        { titulo: 'Lançado', texto: d.enviadoPor, estado: 'feito' },
        { titulo: 'Entrou na base', texto: `${nomeLocal(d.base)} · sem conferência na chegada`, estado: 'feito' },
        { titulo: 'Guia assinada', texto: d.guiaAssinada ? `${d.guiaAssinada.anexadoEm} · ${d.guiaAssinada.anexadoPor}` : 'Falta anexar', estado: d.guiaAssinada ? 'feito' : 'atual' },
      ]
    : [
        { titulo: 'Solicitação aprovada', texto: d.solicitacao || 'Despacho sem solicitação', estado: 'feito' },
        { titulo: 'Despachado', texto: `${d.saida} · ${d.enviadoPor}${d.veiculo ? ` · ${d.veiculo}` : ''}`, estado: 'feito' },
        { titulo: 'Recebido na base', texto: d.recebidoPor ? `${d.recebidoEm} · ${d.recebidoPor}` : 'Aguardando chegada', estado: d.recebidoPor ? 'feito' : 'atual' },
        {
          titulo: 'Conferência',
          texto: d.alerta ? `${d.conferido}% · com divergência` : d.recebidoPor ? `${d.conferido}% conferido` : 'Depois do recebimento',
          estado: d.alerta ? 'alerta' : d.conferido >= 100 ? 'feito' : d.recebidoPor ? 'atual' : 'pendente',
        },
      ]
  return (
    <>
      <Cab
        icone="caminhao"
        titulo={<span className="mono">{d.numero}</span>}
        subtitulo={`211 Geral → ${nomeLocal(d.base)} (${d.base}) · ${d.itens.length} ${d.itens.length === 1 ? 'material' : 'materiais'}`}
        selo={<span className={`selo ${d.alerta ? 'alerta' : d.recebidoPor ? 'transito' : 'ok'}`}>{d.situacao}</span>}
        onFechar={onFechar}
      />
      <div className="janela-corpo">
        <ol className="linha-tempo">
          {etapas.map((e, i) => (
            <motion.li key={e.titulo} className={e.estado} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i, ...MOLA }}>
              <span className="marco" aria-hidden="true">
                {e.estado === 'feito' ? <Icone nome="check" /> : i + 1}
              </span>
              <strong>{e.titulo}</strong>
              <span className="sec">{e.texto}</span>
            </motion.li>
          ))}
        </ol>
        <div className="tabela-detalhe despacho" role="table" aria-label="Materiais do despacho">
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Código</span>
            <span role="columnheader">Material</span>
            <span role="columnheader" className="num">Enviado</span>
            <span role="columnheader" className="num">Recebido</span>
            <span role="columnheader" className="num">Diferença</span>
          </div>
          {d.itens.map((i, n) => {
            const dif = i.recebido === undefined ? null : i.recebido - i.qtd
            return (
              <motion.div key={i.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * n }}>
                <span role="cell" className="mono sec">
                  {i.codigo}
                </span>
                <span role="cell" className="celula-material">
                  <span>{i.material}</span>
                  <Seriais seriais={i.seriais} />
                </span>
                <span role="cell" className="num">
                  <strong>{i.qtd.toLocaleString('pt-BR')}</strong> <span className="sec">{i.unidade}</span>
                </span>
                <span role="cell" className="num">
                  {i.recebido === undefined ? <span className="sec">—</span> : i.recebido.toLocaleString('pt-BR')}
                </span>
                <span role="cell" className={`num${dif ? ' texto-alerta' : ''}`}>
                  {dif === null ? <span className="sec">—</span> : dif === 0 ? 'Confere' : `${dif > 0 ? '+' : '−'}${Math.abs(dif).toLocaleString('pt-BR')} ${i.unidade}`}
                </span>
              </motion.div>
            )
          })}
        </div>
        <SeriaisDoDocumento tipo="remessa" id={d.id} itens={d.itens} pode={poderes.opera211} />
        <CampoGuiaAssinada doc={docDoDespacho(d)} bloco />
        <FotosDespacho d={d} />
        <HistoricoDocumento id={d.id} />
        <div className="janela-acoes">
          {solicitacao && (
            <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'analise', id: solicitacao.id })}>
              <span className="botao-v2-texto">
                <Icone nome="caixa" /> Abrir solicitação {solicitacao.numero}
              </span>
            </button>
          )}
          <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'local', codigo: d.base })}>
            <span className="botao-v2-texto">
              <Icone nome="caixa" /> Estoque de {nomeLocal(d.base)}
            </span>
          </button>
          <button type="button" className="botao-v2" onClick={() => onGuia({ tipo: 'despacho', despacho: d })}>
            <span className="botao-v2-texto">
              <Icone nome="imprimir" /> Imprimir guia
            </span>
          </button>
          {poderes.ehAdmin && !d.portador && !d.recebidoPor && (
            <button type="button" className="botao-v2 claro" onClick={() => void forcar()} disabled={forcando}>
              <span className="botao-v2-texto">
                <Icone nome="check" /> {forcando ? 'Confirmando…' : 'Confirmar recebido e conferido (sem a base)'}
              </span>
            </button>
          )}
        </div>
        <MensagemErro erro={erroForcar} />
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Retirada no balcão

function JanelaRetirada({ r, equipes, retiradas, onGuia, onAbrir, onFechar }: Acoes & { r: Retirada }) {
  const { colaboradores, poderes, cancelarRetirada } = useDados()
  const daMesmaMatricula = retiradasDaMatricula(retiradas, r.retiradoPor).length
  const pessoa = colaborador(r.retiradoPor, colaboradores)
  const equipe = equipes.find((e) => e.id === r.equipe)
  const podeEstornar = poderes.supervisiona.includes(r.local) && !r.canceladoEm
  const [estornando, setEstornando] = useState(false)
  const [motivoEstorno, setMotivoEstorno] = useState('')
  const [erroEstorno, setErroEstorno] = useState<string | null>(null)
  const [gravandoEstorno, setGravandoEstorno] = useState(false)

  async function estornar() {
    if (!motivoEstorno.trim()) return setErroEstorno('Escreva o que saiu errado, para ficar no histórico.')
    setGravandoEstorno(true)
    try {
      await cancelarRetirada(r, motivoEstorno.trim())
      setEstornando(false)
    } catch (e) {
      setErroEstorno(mensagemErro(e))
    } finally {
      setGravandoEstorno(false)
    }
  }

  return (
    <>
      <Cab
        icone="pessoa"
        titulo={<span className="mono">{r.numero}</span>}
        subtitulo={`Retirada em ${r.local === '211' ? '211 Geral' : nomeLocal(r.local)} · ${r.data}`}
        selo={
          <>
            <span className="selo neutro">{equipe?.codigo ?? 'Sem equipe'}</span>{' '}
            {r.canceladoEm ? <span className="selo atencao">Estornada</span> : retiradaPendente(r) ? <span className="selo atencao">Falta guia assinada</span> : <span className="selo">Concluída</span>}
          </>
        }
        onFechar={onFechar}
      />
      <div className="janela-corpo">
        {r.canceladoEm && (
          <p className="nota-v2">
            Estornada em {r.canceladoEm}{r.canceladoPorNome ? ` por ${r.canceladoPorNome}` : ''}: {r.motivoCancelamento}
          </p>
        )}
        <div className="blocos-numero">
          <Bloco rotulo={r.retiradoPor ? `retirou · mat. ${r.retiradoPor}` : 'retirou'}>{pessoa?.nome ?? r.retiradoPorNome ?? r.retiradoPor}</Bloco>
          <Bloco rotulo="supervisão">{pessoa?.supervisor ?? equipe?.supervisor ?? '—'}</Bloco>
          <Bloco rotulo="atendido por">{r.atendidoPor}</Bloco>
          <Bloco rotulo="materiais">
            <Contador valor={r.itens.length} />
          </Bloco>
        </div>
        <div className="tabela-detalhe retirada-tab" role="table" aria-label="Materiais retirados">
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Código</span>
            <span role="columnheader">Material</span>
            <span role="columnheader" className="num">Quantidade</span>
            <span role="columnheader">Caixas</span>
          </div>
          {r.itens.map((i, n) => (
            <motion.div key={i.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * n }}>
              <span role="cell" className="mono sec">
                {i.codigo}
              </span>
              <span role="cell" className="celula-material">
                <span>{i.material}</span>
                <Seriais seriais={i.seriais} />
              </span>
              <span role="cell" className="num">
                <strong>{i.qtd.toLocaleString('pt-BR')}</strong> <span className="sec">{i.unidade}</span>
              </span>
              <span role="cell" className="sec">
                {emCaixas(i.seriais) ?? '—'}
              </span>
            </motion.div>
          ))}
        </div>
        {r.observacao && <p className="nota-v2">Observação: {r.observacao}</p>}
        <SeriaisDoDocumento tipo="saida" id={r.id} itens={r.itens} pode={r.local === '211' ? poderes.opera211 : poderes.bases.includes(r.local as CodigoBase)} />
        <CampoGuiaAssinada doc={docDaRetirada(r)} bloco />
        <HistoricoDocumento id={r.id} />
        <div className="janela-acoes">
          {r.retiradoPor && (
            <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'historicoRetiradas', matricula: r.retiradoPor })}>
              <span className="botao-v2-texto">
                <Icone nome="relogio" /> Retiradas da mat. {r.retiradoPor} · {daMesmaMatricula}
              </span>
            </button>
          )}
          {equipe && (
            <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'resumoEquipe', id: equipe.id })}>
              <span className="botao-v2-texto">
                <Icone nome="pessoa" /> Equipe {equipe.codigo}
              </span>
            </button>
          )}
          <button type="button" className="botao-v2" onClick={() => onGuia({ tipo: 'retirada', retirada: r })}>
            <span className="botao-v2-texto">
              <Icone nome="imprimir" /> Imprimir termo para assinatura
            </span>
          </button>
          {podeEstornar && !estornando && (
            <button type="button" className="botao-v2 claro" onClick={() => setEstornando(true)}>
              <span className="botao-v2-texto">
                <Icone nome="lixo" /> Estornar (lançamento errado)
              </span>
            </button>
          )}
        </div>
        {estornando && (
          <div className="cartao-v2 pilha">
            <label className="campo-bloco">
              <span>O que saiu errado?</span>
              <textarea
                rows={2}
                value={motivoEstorno}
                onChange={(e) => {
                  setMotivoEstorno(e.target.value)
                  setErroEstorno(null)
                }}
                placeholder="Ex.: material trocado, quantidade errada"
                autoFocus
              />
            </label>
            <MensagemErro erro={erroEstorno} />
            <div className="acoes">
              <button type="button" className="botao-v2 claro" onClick={() => setEstornando(false)} disabled={gravandoEstorno}>
                Cancelar
              </button>
              <button type="button" className="botao-v2" onClick={() => void estornar()} disabled={gravandoEstorno}>
                {gravandoEstorno ? 'Estornando…' : 'Confirmar estorno'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Estoque de um local, em tabela, com busca e ordenação

type OrdemEstoque = 'situacao' | 'material' | 'cobertura' | 'saldo'

function JanelaLocal({ codigo, onAbrir, onFechar, despachos }: Acoes & { codigo: CodigoLocal }) {
  const { estoques } = useDados()
  const [filtro, setFiltro] = useState<'todos' | Nivel>('todos')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<OrdemEstoque>('situacao')
  const linhas = estoques[codigo] ?? []
  // Sem mínimo cadastrado, a "cobertura do mínimo" não existe: vai para o fim da ordem.
  const coberturaDe = (l: LinhaEstoque) => (l.minimo > 0 ? l.saldo / l.minimo : Number.POSITIVE_INFINITY)
  const peso: Record<NivelItem, number> = { abaixo: 0, proximo: 1, ok: 2 }
  const termo = busca.trim().toLowerCase()
  const visiveis = linhas
    .filter((l) => filtro === 'todos' || nivelDoItem(l) === filtro)
    .filter((l) => !termo || `${l.material} ${l.codigo}`.toLowerCase().includes(termo))
    .sort((a, b) => {
      if (ordem === 'material') return a.material.localeCompare(b.material, 'pt-BR')
      if (ordem === 'saldo') return b.saldo - a.saldo
      if (ordem === 'cobertura') return coberturaDe(a) - coberturaDe(b)
      return peso[nivelDoItem(a)] - peso[nivelDoItem(b)]
    })
  const nivel = nivelDoLocal(linhas)
  const conta = (n: Nivel) => linhas.filter((l) => nivelDoItem(l) === n).length
  return (
    <>
      <Cab
        icone="caixa"
        titulo={
          <>
            {codigo === '211' ? '211 Geral · Estoque central' : nomeLocal(codigo)} {codigo !== '211' && <span className="sec mono">{codigo}</span>}
          </>
        }
        subtitulo={subtituloLocal(codigo)}
        selo={<span className={`selo ${SELO_NIVEL[nivel]}`}>{TEXTO_NIVEL[nivel]}</span>}
        onFechar={onFechar}
      />
      <div className="janela-corpo">
        <div className="blocos-numero">
          <Bloco rotulo="materiais">
            <Contador valor={linhas.length} />
          </Bloco>
          <Bloco rotulo="abaixo do mínimo" tom={conta('abaixo') ? 'alerta' : undefined}>
            <Contador valor={conta('abaixo')} />
          </Bloco>
          <Bloco rotulo="próximos do mínimo" tom={conta('proximo') ? 'atencao' : undefined}>
            <Contador valor={conta('proximo')} />
          </Bloco>
          <Bloco rotulo="despachos a caminho">
            <Contador valor={despachos.filter((d) => d.ativo && !d.recebidoPor && d.base === codigo).length} />
          </Bloco>
        </div>
        {codigo === '211' && <p className="nota-v2">{RETIRAM_DO_211.join(' e ')} retiram direto deste estoque. Não há estoque separado para eles.</p>}
        <div className="barra-filtros">
          <Busca valor={busca} onMudar={setBusca} placeholder="Buscar material ou código" rotulo="Buscar no estoque" />
          <div className="chips-v2" role="group" aria-label="Filtrar por situação">
            {(['todos', 'abaixo', 'proximo', 'ok'] as const).map((f) => (
              <button key={f} type="button" className="chip-v2" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                {f !== 'todos' && <span className={`ponto nivel-${f}${f === 'ok' ? ' ok' : ''}`} />}
                {f === 'todos' ? 'Todos' : TEXTO_NIVEL[f]}
              </button>
            ))}
          </div>
          <Ordenar<OrdemEstoque>
            valor={ordem}
            onMudar={setOrdem}
            opcoes={[
              { valor: 'situacao', rotulo: 'Situação' },
              { valor: 'cobertura', rotulo: 'Menor cobertura' },
              { valor: 'saldo', rotulo: 'Maior saldo' },
              { valor: 'material', rotulo: 'Material (A–Z)' },
            ]}
          />
          {codigo !== '211' && RECURSOS.despachoAvulso && (
            <button type="button" className="botao-v2 claro baixo largura-auto" onClick={() => onAbrir({ tipo: 'novoDespacho', base: codigo })}>
              <span className="botao-v2-texto">
                <Icone nome="caminhao" /> Novo despacho para esta base
              </span>
            </button>
          )}
        </div>
        <div className="tabela-detalhe estoque" role="table" aria-label={`Estoque de ${nomeLocal(codigo)}`}>
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Material</span>
            <span role="columnheader" className="num">Saldo</span>
            <span role="columnheader" className="num">Mínimo</span>
            <span role="columnheader">Cobertura do mínimo</span>
            <span role="columnheader" className="num">A caminho</span>
            <span role="columnheader">Situação</span>
          </div>
          {visiveis.map((l, n) => {
            const nv = nivelDoItem(l)
            const cobertura = l.minimo > 0 ? Math.round((l.saldo / l.minimo) * 100) : null
            const vindo = aCaminho(codigo, l.codigo, despachos)
            return (
              <motion.div key={l.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * n }}>
                <span role="cell" className="celula-material">
                  <strong>{l.material}</strong>
                  <span className="mono sec">{l.codigo}</span>
                </span>
                <span role="cell" className={`num saldo nivel-${nv}`}>
                  {l.saldo.toLocaleString('pt-BR')} <span className="sec">{l.unidade}</span>
                </span>
                <span role="cell" className="num sec">
                  {l.minimo > 0 ? l.minimo.toLocaleString('pt-BR') : '—'}
                </span>
                <span role="cell" className="celula-trilho">
                  {cobertura === null ? (
                    <span className="sec">sem mínimo</span>
                  ) : (
                    <>
                      <Trilho pct={Math.min(100, cobertura / 2)} tom={TOM_NIVEL[nv]} />
                      <span className="sec">{cobertura}%</span>
                    </>
                  )}
                </span>
                <span role="cell" className="num">
                  {vindo ? vindo.toLocaleString('pt-BR') : <span className="sec">—</span>}
                </span>
                <span role="cell">
                  <span className={`selo ${SELO_NIVEL[nv]}`}>{TEXTO_NIVEL[nv]}</span>
                </span>
              </motion.div>
            )
          })}
          {linhas.length === 0 && <p className="vazio-v2">Sem inventário lançado neste local. Lance a contagem em Administração › Inventário.</p>}
          {linhas.length > 0 && visiveis.length === 0 && <p className="vazio-v2">Nenhum material com esse filtro. Limpe a busca ou escolha outra situação.</p>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Reservas CEMIG: o que ainda pode ser retirado no 3256, por material, somando as reservas escolhidas

type OrdemReserva = 'material' | 'maior' | 'menor' | 'retirado'

function JanelaReservas({ reservas, inicial, onFechar }: { reservas: Reserva[]; inicial?: string[]; onFechar: () => void }) {
  const [busca, setBusca] = useState('')
  const [selecionadas, setSelecionadas] = useState<string[]>(inicial ?? [])
  const [soComSaldo, setSoComSaldo] = useState(true)
  const [ordem, setOrdem] = useState<OrdemReserva>('maior')
  const escolhidas = selecionadas.length ? reservas.filter((r) => selecionadas.includes(r.numero)) : reservas

  const materiais = useMemo(() => {
    const mapa = new Map<string, { material: string; codigo: string; unidade: string; autorizado: number; retirado: number; por: { numero: string; saldo: number; alerta?: boolean }[] }>()
    for (const r of escolhidas) {
      for (const x of r.itens) {
        const m = mapa.get(x.codigo) ?? { material: x.material, codigo: x.codigo, unidade: x.unidade, autorizado: 0, retirado: 0, por: [] }
        m.autorizado += x.autorizado
        m.retirado += x.retirado
        m.por.push({ numero: r.numero, saldo: saldoReserva(x), alerta: r.alerta })
        mapa.set(x.codigo, m)
      }
    }
    return [...mapa.values()]
  }, [escolhidas])

  const termo = busca.trim().toLowerCase()
  const visiveis = materiais
    .filter((m) => !soComSaldo || m.autorizado - m.retirado > 0)
    .filter((m) => !termo || `${m.material} ${m.codigo}`.toLowerCase().includes(termo))
    .sort((a, b) => {
      const sa = a.autorizado - a.retirado
      const sb = b.autorizado - b.retirado
      if (ordem === 'material') return a.material.localeCompare(b.material, 'pt-BR')
      if (ordem === 'menor') return sa - sb
      if (ordem === 'retirado') return b.retirado / b.autorizado - a.retirado / a.autorizado
      return sb - sa
    })
  const vencendo = escolhidas.filter((r) => r.alerta).length

  return (
    <>
      <Cab icone="carteira" titulo="Reservas CEMIG" subtitulo="Saldo autorizado para retirar no 3256, por material" onFechar={onFechar} />
      <div className="janela-corpo">
        <p className="explica">Reserva é uma autorização, não estoque físico: o 3256 pode não ter o material no momento. O saldo a retirar é o autorizado menos o que já foi retirado.</p>
        <div className="blocos-numero">
          <Bloco rotulo="reservas no filtro">
            <Contador valor={escolhidas.length} />
          </Bloco>
          <Bloco rotulo="materiais com saldo">
            <Contador valor={materiais.filter((m) => m.autorizado - m.retirado > 0).length} />
          </Bloco>
          <Bloco rotulo="materiais esgotados">
            <Contador valor={materiais.filter((m) => m.autorizado - m.retirado <= 0).length} />
          </Bloco>
          <Bloco rotulo="abertas há mais de 30 dias" tom={vencendo ? 'alerta' : undefined}>
            <Contador valor={vencendo} />
          </Bloco>
        </div>
        <div className="barra-filtros">
          <Busca valor={busca} onMudar={setBusca} placeholder="Buscar material ou código (ex.: medidor)" rotulo="Buscar material nas reservas" />
          <MultiSelecao
            rotulo="Reservas"
            opcoes={reservas.map((r) => ({ valor: r.numero, rotulo: r.numero, detalhe: r.alerta ? `${r.dias} dias` : r.aberta }))}
            selecionadas={selecionadas}
            onMudar={setSelecionadas}
          />
          <Chave ativo={soComSaldo} onMudar={setSoComSaldo} rotulo="Só com saldo para retirar" />
          <Ordenar<OrdemReserva>
            valor={ordem}
            onMudar={setOrdem}
            opcoes={[
              { valor: 'maior', rotulo: 'Maior saldo' },
              { valor: 'menor', rotulo: 'Menor saldo' },
              { valor: 'retirado', rotulo: 'Mais retirado' },
              { valor: 'material', rotulo: 'Material (A–Z)' },
            ]}
          />
        </div>
        <div className="tabela-detalhe reserva" role="table" aria-label="Materiais nas reservas">
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Material</span>
            <span role="columnheader" className="num">Saldo a retirar</span>
            <span role="columnheader" className="num">Autorizado</span>
            <span role="columnheader" className="num">Retirado</span>
            <span role="columnheader">Em quais reservas</span>
            <span role="columnheader">Retirado</span>
          </div>
          {visiveis.map((m, n) => {
            const saldo = m.autorizado - m.retirado
            const pct = Math.round((m.retirado / m.autorizado) * 100)
            return (
              <motion.div key={m.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * n }}>
                <span role="cell" className="celula-material">
                  <strong>{m.material}</strong>
                  <span className="mono sec">{m.codigo}</span>
                </span>
                <span role="cell" className="num">
                  {saldo > 0 ? <strong>{saldo.toLocaleString('pt-BR')}</strong> : <span className="sec">Esgotado</span>} <span className="sec">{m.unidade}</span>
                </span>
                <span role="cell" className="num sec">
                  {m.autorizado.toLocaleString('pt-BR')}
                </span>
                <span role="cell" className="num sec">
                  {m.retirado.toLocaleString('pt-BR')}
                </span>
                <span role="cell" className="celula-chips">
                  {m.por.map((p) => (
                    <span key={p.numero} className={`chip-mini${p.saldo <= 0 ? ' apagado' : ''}${p.alerta ? ' alerta' : ''}`}>
                      {p.numero} · {p.saldo.toLocaleString('pt-BR')}
                    </span>
                  ))}
                </span>
                <span role="cell" className="celula-trilho">
                  <Trilho pct={pct} />
                  <span className="sec">{pct}%</span>
                </span>
              </motion.div>
            )
          })}
          {visiveis.length === 0 && <p className="vazio-v2">Nenhum material encontrado. Confira a busca, as reservas escolhidas ou desligue "Só com saldo".</p>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Histórico: solicitações já despachadas

type OrdemHistorico = 'recentes' | 'antigas' | 'atendimento'

function JanelaHistorico({ despachos, onAbrir, onFechar }: Acoes) {
  const { solicitacoes } = useDados()
  const [busca, setBusca] = useState('')
  const [bases, setBases] = useState<string[]>([])
  const [ordem, setOrdem] = useState<OrdemHistorico>('recentes')
  const termo = busca.trim().toLowerCase()
  // O que saiu de fato: o enviado no despacho; sem despacho, o aprovado.
  const pctDe = (s: Solicitacao) => {
    const d = despachoDe(s, despachos)
    return atendimento(d ? s.itens.map((i) => ({ solicitado: i.solicitado, aprovado: d.itens.find((x) => x.codigo === i.codigo)?.qtd ?? 0 })) : s.itens)
  }
  const lista = solicitacoes
    .filter((s) => !naFila(s))
    .filter((s) => !bases.length || bases.includes(s.base))
    .filter((s) => !termo || `${s.numero} ${s.base} ${nomeLocal(s.base)} ${s.despacho ?? ''}`.toLowerCase().includes(termo))
    .sort((a, b) => (ordem === 'atendimento' ? pctDe(a) - pctDe(b) : ordem === 'antigas' ? dataOrdenavel(a.aberta).localeCompare(dataOrdenavel(b.aberta)) : dataOrdenavel(b.aberta).localeCompare(dataOrdenavel(a.aberta))))
  return (
    <>
      <Cab icone="relogio" titulo="Histórico de solicitações" subtitulo="Solicitações já despachadas. Saem da fila para não poluir a lista." onFechar={onFechar} />
      <div className="janela-corpo">
        <div className="barra-filtros">
          <Busca valor={busca} onMudar={setBusca} placeholder="Buscar por SOL-, DSP- ou base" rotulo="Buscar no histórico" />
          <MultiSelecao rotulo="Bases" opcoes={BASES.map((b) => ({ valor: b.codigo, rotulo: `${b.codigo} · ${b.nome}` }))} selecionadas={bases} onMudar={setBases} />
          <Ordenar<OrdemHistorico>
            valor={ordem}
            onMudar={setOrdem}
            opcoes={[
              { valor: 'recentes', rotulo: 'Mais recentes' },
              { valor: 'antigas', rotulo: 'Mais antigas' },
              { valor: 'atendimento', rotulo: 'Menor atendimento' },
            ]}
          />
        </div>
        <div className="tabela-detalhe historico" role="table" aria-label="Histórico de solicitações">
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Solicitação</span>
            <span role="columnheader">Base</span>
            <span role="columnheader">Aberta em</span>
            <span role="columnheader">Atendimento</span>
            <span role="columnheader">Despacho</span>
            <span role="columnheader" />
          </div>
          {lista.map((s, n) => {
            const d = despachoDe(s, despachos)
            const pct = pctDe(s)
            return (
              <motion.div key={s.id} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * n }}>
                <span role="cell" className="mono">
                  {s.numero}
                </span>
                <span role="cell">
                  {nomeLocal(s.base)} <span className="sec mono">{s.base}</span>
                </span>
                <span role="cell" className="sec">
                  {s.aberta}
                </span>
                <span role="cell" className="celula-trilho">
                  <Trilho pct={pct} tom={pct < 50 ? 'alerta' : 'ok'} />
                  <span className="sec">{pct}%</span>
                </span>
                <span role="cell" className="mono">
                  {d?.numero ?? s.despacho ?? '—'}
                </span>
                <span role="cell" className="celula-acoes">
                  <button type="button" className="mini-botao" onClick={() => onAbrir({ tipo: 'analise', id: s.id })}>
                    Solicitação
                  </button>
                  {d && (
                    <button type="button" className="mini-botao" onClick={() => onAbrir({ tipo: 'despacho', despacho: d })}>
                      Despacho
                    </button>
                  )}
                </span>
              </motion.div>
            )
          })}
          {lista.length === 0 && <p className="vazio-v2">Nada encontrado. Confira o número, a base ou limpe os filtros.</p>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Histórico de retiradas: filtra pela matrícula para ver tudo o que a pessoa já retirou

type SituacaoGuia = 'todas' | 'pendentes' | 'concluidas'
type OrdemRetiradas = 'recentes' | 'antigas'
const TEXTO_SITUACAO_GUIA: Record<SituacaoGuia, string> = { todas: 'Todas', pendentes: 'Falta guia', concluidas: 'Concluídas' }

function JanelaHistoricoRetiradas({ retiradas, equipes, onAbrir, onFechar, inicialMatricula }: Acoes & { inicialMatricula?: string }) {
  const { colaboradores } = useDados()
  const [matricula, setMatricula] = useState(inicialMatricula ?? '')
  const [busca, setBusca] = useState('')
  const [situacao, setSituacao] = useState<SituacaoGuia>('todas')
  const [ordem, setOrdem] = useState<OrdemRetiradas>('recentes')
  const mat = matricula.replace(/\D/g, '')
  const pessoa = mat ? colaborador(mat, colaboradores) : undefined
  const nomeDe = (r: Retirada) => colaborador(r.retiradoPor, colaboradores)?.nome ?? r.retiradoPorNome ?? ''
  const daPessoa = mat ? retiradasDaMatricula(retiradas, mat) : retiradas
  const termo = busca.trim().toLowerCase()
  const codigoEquipe = (r: Retirada) => equipes.find((e) => e.id === r.equipe)?.codigo ?? ''
  const lista = daPessoa
    .filter((r) => situacao === 'todas' || (situacao === 'pendentes') === retiradaPendente(r))
    .filter((r) => !termo || `${r.numero} ${nomeDe(r)} ${codigoEquipe(r)} ${r.local} ${r.itens.map((i) => `${i.material} ${i.codigo}`).join(' ')}`.toLowerCase().includes(termo))
    .sort((a, b) => (ordem === 'antigas' ? -1 : 1) * dataOrdenavel(b.data).localeCompare(dataOrdenavel(a.data)))
  const conta = (sit: SituacaoGuia) => daPessoa.filter((r) => sit === 'todas' || (sit === 'pendentes') === retiradaPendente(r)).length
  const unidades = daPessoa.reduce((t, r) => t + r.itens.reduce((u, i) => u + i.qtd, 0), 0)
  return (
    <>
      <Cab icone="relogio" titulo="Histórico de retiradas" subtitulo="Retiradas no balcão. Digite a matrícula para ver tudo o que a pessoa já retirou." onFechar={onFechar} />
      <div className="janela-corpo">
        <div className="barra-filtros">
          <label className="campo-matricula">
            <span className="sec">Matrícula</span>
            <input className="campo-texto mono" inputMode="numeric" value={matricula} onChange={(e) => setMatricula(e.target.value)} placeholder="Ex.: 52210" aria-label="Filtrar por matrícula" />
            {matricula && (
              <button type="button" className="mini-botao" aria-label="Limpar matrícula" onClick={() => setMatricula('')}>
                <Icone nome="fechar" />
              </button>
            )}
          </label>
          <Busca valor={busca} onMudar={setBusca} placeholder="Buscar por DSP-, nome, equipe ou material" rotulo="Buscar nas retiradas" />
          <div className="chips-v2" role="group" aria-label="Filtrar pela guia assinada">
            {(['todas', 'pendentes', 'concluidas'] as const).map((f) => (
              <button key={f} type="button" className="chip-v2" aria-pressed={situacao === f} onClick={() => setSituacao(f)}>
                {f === 'pendentes' && <span className="ponto atencao" />}
                {f === 'concluidas' && <span className="ponto ok" />}
                {TEXTO_SITUACAO_GUIA[f]} <span className="sec">{conta(f)}</span>
              </button>
            ))}
          </div>
          <Ordenar<OrdemRetiradas>
            valor={ordem}
            onMudar={setOrdem}
            opcoes={[
              { valor: 'recentes', rotulo: 'Mais recentes' },
              { valor: 'antigas', rotulo: 'Mais antigas' },
            ]}
          />
        </div>
        {mat.length >= 4 &&
          (pessoa ? (
            <motion.div className="identidade" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={MOLA}>
              <span className="avatar" aria-hidden="true">
                {pessoa.nome
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <div className="identidade-texto">
                <strong>{pessoa.nome}</strong>
                <span className="sec">
                  Mat. {mat} · supervisão {pessoa.supervisor}
                  {equipeDe(mat, equipes) ? ` · ${equipeDe(mat, equipes)?.codigo}` : ''}
                </span>
              </div>
              <div className="blocos-numero compacto">
                <Bloco rotulo="retiradas">
                  <Contador valor={daPessoa.length} />
                </Bloco>
                <Bloco rotulo="falta guia">
                  <Contador valor={conta('pendentes')} />
                </Bloco>
                <Bloco rotulo="unidades retiradas">
                  <Contador valor={unidades} />
                </Bloco>
              </div>
            </motion.div>
          ) : (
            <p className="erro-v2">Matrícula {mat} não está na lista de colaboradores. Confira o número.</p>
          ))}
        <div className="tabela-detalhe historico-retiradas" role="table" aria-label="Histórico de retiradas">
          <div className="linha-detalhe cab" role="row">
            <span role="columnheader">Retirada</span>
            <span role="columnheader">Retirou</span>
            <span role="columnheader">Equipe</span>
            <span role="columnheader">Local</span>
            <span role="columnheader">Data</span>
            <span role="columnheader">Guia assinada</span>
            <span role="columnheader" />
          </div>
          {lista.map((r, n) => (
            <motion.div key={r.id} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * n }}>
              <span role="cell" className="mono">
                {r.numero}
              </span>
              <span role="cell" className="celula-material">
                <span>{nomeDe(r) || '—'}</span>
                {!r.retiradoPor ? null : mat === r.retiradoPor ? (
                  <span className="sec mono">mat. {r.retiradoPor}</span>
                ) : (
                  <button type="button" className="link-matricula mono" title="Ver todas as retiradas desta matrícula" onClick={() => setMatricula(r.retiradoPor)}>
                    mat. {r.retiradoPor}
                  </button>
                )}
              </span>
              <span role="cell">{codigoEquipe(r) || '—'}</span>
              <span role="cell">{r.local === '211' ? '211 Geral' : nomeLocal(r.local)}</span>
              <span role="cell" className="sec">
                {r.data}
              </span>
              <span role="cell">{r.guiaAssinada ? <span className="selo">Anexada</span> : <span className="selo atencao">Falta guia</span>}</span>
              <span role="cell" className="celula-acoes">
                <button type="button" className="mini-botao" onClick={() => onAbrir({ tipo: 'retirada', retirada: r })}>
                  Abrir
                </button>
              </span>
            </motion.div>
          ))}
          {lista.length === 0 && <p className="vazio-v2">{mat && !daPessoa.length ? `Nenhuma retirada para a matrícula ${mat}.` : 'Nada encontrado. Confira o número ou limpe os filtros.'}</p>}
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Equipe vista pelo mapa da base: quem é, onde retira, o que está no carro e as últimas retiradas

/** Base de origem da equipe: decide em qual mapa de base o carro aparece. */
function OrigemDaEquipe({ equipe }: { equipe: Equipe }) {
  const { definirOrigem } = useDados()
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  async function mudar(valor: string) {
    setGravando(true)
    setErro(null)
    try {
      await definirOrigem(equipe.id, (valor || null) as CodigoLocal | null)
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setGravando(false)
    }
  }
  return (
    <label className="campo-bloco">
      <span>Base de origem (onde a equipe inicia a jornada)</span>
      <select className="seletor-v2" value={equipe.origem ?? ''} disabled={gravando} onChange={(ev) => void mudar(ev.target.value)}>
        <option value="">Sem base de origem</option>
        <option value="211">211 Geral</option>
        {equipe.bases.map((b) => (
          <option key={b} value={b}>
            {b} · {nomeLocal(b)}
          </option>
        ))}
      </select>
      <MensagemErro erro={erro} />
    </label>
  )
}

function JanelaResumoEquipe({ id, equipes, retiradas, onAbrir, onFechar }: Acoes & { id: string }) {
  const { colaboradores, poderes, kit, aplicados } = useDados()
  const navegar = useNavigate()
  const [filtro, setFiltro] = useState<'todos' | NivelItem>('todos')
  const [lancando, setLancando] = useState(false)
  const e = equipes.find((x) => x.id === id)
  if (!e) return <Cab icone="pessoa" titulo="Equipe não encontrada" subtitulo="Ela pode ter sido removida. Feche e abra pelo menu Equipes." onFechar={onFechar} />
  const carro = estoqueDoCarro(e.id, retiradas, aplicados)
  const contaCarro = contaDoCarro(e.id, retiradas, aplicados)
  const aplicadosDela = aplicados.filter((a) => a.equipe === e.id)
  const podeLancar = poderes.gestao || poderes.bases.some((b) => e.bases.includes(b))
  const seriais = new Map(carro.map((i) => [i.codigo, i.seriais]))
  const recentes = retiradas.filter((r) => r.equipe === e.id).sort((a, b) => dataOrdenavel(b.data).localeCompare(dataOrdenavel(a.data)))
  const colegas = e.origem ? equipesDaOrigem(e.origem, equipes).length - 1 : 0
  const textoOrigem = !e.origem ? 'sem base de origem' : `base de origem ${e.origem === '211' ? '211 Geral' : `${e.origem} · ${nomeLocal(e.origem)}`}`
  // Mesma regra do estoque das bases: amarelo até 20% acima do mínimo, vermelho abaixo.
  const linhas = estoqueDaEquipe(e, retiradas, kit, aplicados)
  const nivel = nivelDaEquipe(e, retiradas, kit, aplicados)
  const temKit = linhas.some((l) => l.minimo > 0)
  const conta = (n: NivelItem) => linhas.filter((l) => l.minimo > 0 && nivelDoItem(l) === n).length
  const peso = (l: LinhaEstoque) => (l.minimo > 0 ? { abaixo: 0, proximo: 1, ok: 2 }[nivelDoItem(l)] : 3)
  const visiveis = linhas.filter((l) => filtro === 'todos' || (l.minimo > 0 && nivelDoItem(l) === filtro)).sort((a, b) => peso(a) - peso(b) || a.material.localeCompare(b.material, 'pt-BR'))
  return (
    <>
      <Cab
        icone={e.tipo === 'Moto' ? 'moto' : 'caminhao'}
        titulo={e.codigo}
        subtitulo={`${e.tipo} · supervisão ${e.supervisor} · ${textoOrigem}${colegas > 0 ? ` com mais ${colegas} ${colegas === 1 ? 'equipe' : 'equipes'}` : ''}`}
        selo={
          <>
            {RECURSOS.kitMinimo && <span className={`selo ${SELO_NIVEL[nivel]}`}>{TEXTO_NIVEL_CARRO[nivel]}</span>} {e.placa && <span className="selo neutro mono">{e.placa}</span>}
          </>
        }
        onFechar={onFechar}
      />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          <div className="blocos-numero">
            <Bloco rotulo="materiais no carro">
              <Contador valor={carro.length} />
            </Bloco>
            {RECURSOS.kitMinimo && (
              <>
                <Bloco rotulo="abaixo do mínimo" tom={conta('abaixo') ? 'alerta' : undefined}>
                  <Contador valor={conta('abaixo')} />
                </Bloco>
                <Bloco rotulo="próximos do mínimo" tom={conta('proximo') ? 'atencao' : undefined}>
                  <Contador valor={conta('proximo')} />
                </Bloco>
              </>
            )}
            <Bloco rotulo="retiradas">
              <Contador valor={recentes.length} />
            </Bloco>
          </div>
          <section className="secao-janela" aria-label="Estoque do carro">
            <h3>
              Estoque do carro <span className="sec">· retirado menos aplicado nos serviços, últimos 90 dias{RECURSOS.kitMinimo ? `, comparado ao kit mínimo de ${e.tipo}` : ''}</span>
            </h3>
            {temKit && (
              <div className="chips-v2" role="group" aria-label="Filtrar por situação">
                {(['todos', 'abaixo', 'proximo', 'ok'] as const).map((f) => (
                  <button key={f} type="button" className="chip-v2" aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
                    {f !== 'todos' && <span className={`ponto nivel-${f}${f === 'ok' ? ' ok' : ''}`} />}
                    {f === 'todos' ? 'Todos' : TEXTO_NIVEL[f]}
                  </button>
                ))}
              </div>
            )}
            <div className="tabela-detalhe carro-tab" role="table" aria-label="Material no carro">
              <div className="linha-detalhe cab" role="row">
                <span role="columnheader">Código</span>
                <span role="columnheader">Material</span>
                <span role="columnheader" className="num">
                  No carro
                </span>
                <span role="columnheader" className="num">
                  Mínimo
                </span>
                <span role="columnheader">Situação</span>
                <span role="columnheader">Caixas</span>
              </div>
              {visiveis.map((l, n) => {
                const nv = nivelDoItem(l)
                const s = seriais.get(l.codigo)
                return (
                  <motion.div key={l.codigo} className="linha-detalhe" role="row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * n }}>
                    <span role="cell" className="mono sec">
                      {l.codigo}
                    </span>
                    <span role="cell" className="celula-material">
                      <span>{l.material}</span>
                      <Seriais seriais={s} />
                    </span>
                    <span role="cell" className={`num celula-material${l.minimo > 0 ? ` saldo nivel-${nv}` : ''}`}>
                      <span>
                        <strong>{l.saldo.toLocaleString('pt-BR')}</strong> <span className="sec">{l.unidade}</span>
                      </span>
                      {contaCarro.get(l.codigo)?.aplicado ? (
                        <span className="sec peq">
                          retirou {contaCarro.get(l.codigo)?.retirado.toLocaleString('pt-BR')} · aplicou {contaCarro.get(l.codigo)?.aplicado.toLocaleString('pt-BR')}
                        </span>
                      ) : null}
                    </span>
                    <span role="cell" className="num sec">
                      {l.minimo > 0 ? l.minimo.toLocaleString('pt-BR') : '—'}
                    </span>
                    <span role="cell">{l.minimo > 0 ? <span className={`selo ${SELO_NIVEL[nv]}`}>{TEXTO_NIVEL[nv]}</span> : <span className="selo neutro">Fora do kit</span>}</span>
                    <span role="cell" className="sec">
                      {emCaixas(s) ?? '—'}
                    </span>
                  </motion.div>
                )
              })}
              {linhas.length === 0 && <p className="vazio-v2">Nada no carro.</p>}
              {linhas.length > 0 && visiveis.length === 0 && <p className="vazio-v2">Nenhum material com esse filtro. Escolha outra situação.</p>}
            </div>
            <p className="nota-v2">
              O aplicado vem dos serviços executados no GDIS (automação) ou do lançamento à mão.{' '}
              {aplicadosDela.length ? `Último serviço com aplicado: ${[...aplicadosDela].sort((a, b) => dataOrdenavel(b.data).localeCompare(dataOrdenavel(a.data)))[0].data}.` : 'Nenhum aplicado registrado para esta equipe nos últimos 90 dias.'}
            </p>
            {podeLancar && !lancando && carro.length > 0 && (
              <button type="button" className="botao-v2 claro baixo largura-auto" onClick={() => setLancando(true)}>
                <span className="botao-v2-texto">
                  <Icone nome="mais" /> Lançar aplicado à mão
                </span>
              </button>
            )}
            {lancando && <LancarAplicado equipeId={e.id} carro={carro} onFechar={() => setLancando(false)} />}
          </section>
          <section className="secao-janela" aria-label="Retiradas recentes">
            <h3>Retiradas recentes</h3>
            <div className="tabela-detalhe retiradas-equipe" role="table" aria-label="Retiradas da equipe">
              {recentes.slice(0, 6).map((r) => (
                <div key={r.id} className="linha-detalhe" role="row">
                  <span role="cell" className="mono">
                    {r.numero}
                  </span>
                  <span role="cell">{colaborador(r.retiradoPor, colaboradores)?.nome ?? r.retiradoPorNome ?? r.retiradoPor}</span>
                  <span role="cell" className="sec">
                    {r.local === '211' ? '211 Geral' : nomeLocal(r.local)} · {r.data}
                  </span>
                  <span role="cell">{r.guiaAssinada ? <span className="selo">Anexada</span> : <span className="selo atencao">Falta guia</span>}</span>
                  <span role="cell" className="celula-acoes">
                    <button type="button" className="mini-botao" onClick={() => onAbrir({ tipo: 'retirada', retirada: r })}>
                      Abrir
                    </button>
                  </span>
                </div>
              ))}
              {recentes.length === 0 && <p className="vazio-v2">Nenhuma retirada registrada para esta equipe.</p>}
            </div>
          </section>
        </div>
        <aside className="janela-lateral">
          <div className="campo-bloco">
            <span>Integrantes</span>
            <div className="lista-integrantes coluna">
              {e.integrantes.map((mt) => {
                const c = colaborador(mt, colaboradores)
                return (
                  <button key={mt} type="button" className="integrante clicavel" title="Ver todas as retiradas desta matrícula" onClick={() => onAbrir({ tipo: 'historicoRetiradas', matricula: mt })}>
                    <strong>{c?.nome ?? 'Não encontrado'}</strong>
                    <span className="sec mono">mat. {mt}</span>
                  </button>
                )
              })}
              {e.integrantes.length === 0 && <span className="sec">Nenhum integrante vinculado.</span>}
            </div>
          </div>
          <div className="campo-bloco">
            <span>Retira em</span>
            <div className="chips-bases">
              <span className="chip-base forte">211 Geral</span>
              {e.bases.length >= BASES.length ? (
                <span className="chip-base">todas as bases</span>
              ) : (
                e.bases.map((b) => (
                  <span key={b} className={`chip-base${b === e.origem ? ' forte' : ''}`} title={nomeLocal(b)}>
                    {b}
                  </span>
                ))
              )}
            </div>
          </div>
          {poderes.veReservas && <OrigemDaEquipe equipe={e} />}
          {poderes.gestao && (
            <button type="button" className="botao-v2 claro" onClick={() => (RECURSOS.cadastroEquipe ? onAbrir({ tipo: 'equipe', id: e.id }) : navegar(ROTA_EQUIPES))}>
              <span className="botao-v2-texto">
                <Icone nome="lapis" /> Editar equipe
              </span>
            </button>
          )}
          <button type="button" className="botao-v2" onClick={() => onAbrir({ tipo: 'novaRetirada', matricula: e.integrantes[0], local: e.origem ?? '211' })}>
            <span className="botao-v2-texto">
              <Icone nome="mais" /> Nova retirada para esta equipe
            </span>
          </button>
        </aside>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Montagem de itens (novo despacho e nova retirada): busca de material, leitor de código e quantidades

type LinhaNova = { codigo: string; qtd: number; seriais: string[] }

/** Material com saldo no local, para montar a saída. */
/** No 211 vale o disponível: o que está separado para as bases não sai em outra saída. */
function useCatalogo(local: CodigoLocal): MaterialDoLocal[] {
  const { estoques, disponivel211, serializados } = useDados()
  return useMemo(() => {
    const linhas = estoques[local] ?? []
    if (local !== '211') return materiaisDoLocal(linhas, serializados)
    return materiaisDoLocal(
      linhas.map((l) => ({ ...l, saldo: Math.min(l.saldo, disponivel211.get(l.codigo) ?? l.saldo) })),
      serializados,
    )
  }, [estoques, local, disponivel211, serializados])
}

/** Serial como fica gravado: maiúsculo, sem espaço. */
const limparSerial = (v: string) => v.replace(/\s+/g, '').toUpperCase()

/** Campo do leitor (ou digitação) de serial de uma linha de medidor: Enter adiciona. */
function CampoSerial({ material, onLer }: { material: string; onLer: (serial: string) => void }) {
  const [valor, setValor] = useState('')
  return (
    <input
      className="campo-texto campo-serial"
      type="text"
      value={valor}
      placeholder="Bipe ou digite o serial e Enter"
      aria-label={`Serial de ${material}`}
      onChange={(e) => setValor(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        const serial = limparSerial(valor)
        if (serial) onLer(serial)
        setValor('')
      }}
    />
  )
}

function EditorItens({
  linhas,
  setLinhas,
  usados,
  local = '211',
  destino,
}: {
  linhas: LinhaNova[]
  setLinhas: (f: (l: LinhaNova[]) => LinhaNova[]) => void
  usados: Map<string, string>
  local?: CodigoLocal
  /** Base que vai receber: mostra o que ela já tem de cada material. */
  destino?: CodigoBase
}) {
  const catalogo = useCatalogo(local)
  const { estoques } = useDados()
  const naDestino = new Map((destino ? (estoques[destino] ?? []) : []).map((l) => [l.codigo, l]))
  const [busca, setBusca] = useState('')
  const [codigoLido, setCodigoLido] = useState('')
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null)
  const leitor = useRef<HTMLInputElement>(null)
  const termo = busca.trim().toLowerCase()
  const sugestoes = termo ? catalogo.filter((m) => `${m.material} ${m.codigo}`.toLowerCase().includes(termo)).slice(0, 6) : []
  const temSerializado = linhas.some((l) => catalogo.find((m) => m.codigo === l.codigo)?.serializado)

  function lerSerial(codigo: string, serial: string) {
    const atual = linhas.find((l) => l.codigo === codigo)?.seriais ?? []
    if (atual.includes(serial)) return setAviso({ tom: 'erro', texto: `O serial ${serial} já está na lista.` })
    const saldo = catalogo.find((m) => m.codigo === codigo)?.saldo ?? 0
    if (atual.length + 1 > saldo) return setAviso({ tom: 'erro', texto: `O saldo do local é ${saldo}: não cabe mais um serial.` })
    setLinhas((ls) => ls.map((l) => (l.codigo === codigo ? { ...l, seriais: [...l.seriais, serial], qtd: l.seriais.length + 1 } : l)))
    const antes = usados.get(serial)
    setAviso({ tom: 'ok', texto: antes ? `Serial ${serial} adicionado. Ele já saiu no ${antes}: confira se é o mesmo medidor.` : `Serial ${serial} adicionado.` })
  }

  function adicionar(codigo: string) {
    setLinhas((ls) => (ls.some((l) => l.codigo === codigo) ? ls : [...ls, { codigo, qtd: 0, seriais: [] }]))
    setBusca('')
    if (catalogo.find((m) => m.codigo === codigo)?.serializado) window.setTimeout(() => leitor.current?.focus(), 50)
  }

  function ler() {
    const bruto = codigoLido.trim()
    if (!bruto) return
    const lido = lerCodigo(bruto)
    setCodigoLido('')
    if (lido.tipo === 'desconhecido') {
      setAviso({ tom: 'erro', texto: `Código ${bruto} não encontrado. Confira a etiqueta da caixa ou digite o serial.` })
      return
    }
    const novos = lido.tipo === 'caixa' ? lido.seriais : [lido.serial]
    const jaSaiu = novos.find((x) => usados.has(x))
    if (jaSaiu) {
      setAviso({ tom: 'erro', texto: `O serial ${jaSaiu} já saiu no ${usados.get(jaSaiu)}. Confira a caixa antes de entregar.` })
      return
    }
    const atual = linhas.find((l) => l.codigo === lido.codigo)?.seriais ?? []
    const adicionados = novos.filter((x) => !atual.includes(x))
    if (!adicionados.length) {
      setAviso({ tom: 'erro', texto: lido.tipo === 'caixa' ? `A caixa ${lido.caixa} já está na lista.` : `O serial ${lido.serial} já está na lista.` })
      return
    }
    setLinhas((ls) => {
      const existe = ls.some((l) => l.codigo === lido.codigo)
      const base = existe ? ls : [...ls, { codigo: lido.codigo, qtd: 0, seriais: [] }]
      return base.map((l) => (l.codigo === lido.codigo ? { ...l, seriais: [...l.seriais, ...adicionados], qtd: l.seriais.length + adicionados.length } : l))
    })
    setAviso({ tom: 'ok', texto: lido.tipo === 'caixa' ? `Caixa ${lido.caixa}: ${adicionados.length} seriais adicionados.` : `Serial ${lido.serial} adicionado.` })
  }

  return (
    <div className="editor-itens">
      <div className="barra-filtros">
        <div className="seletor-material">
          <Busca valor={busca} onMudar={setBusca} placeholder="Adicionar material: digite nome ou código" rotulo={`Buscar material no estoque de ${nomeLocal(local)}`} />
          <AnimatePresence>
            {sugestoes.length > 0 && (
              <motion.ul className="sugestoes vidro" role="listbox" aria-label="Materiais encontrados" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                {sugestoes.map((m) => (
                  <li key={m.codigo}>
                    <button type="button" role="option" aria-selected={false} onClick={() => adicionar(m.codigo)}>
                      <span className="corta">{m.material}</span>
                      <span className="mono sec">{m.codigo}</span>
                      <span className="sec">
                        {m.saldo.toLocaleString('pt-BR')} {m.unidade}
                      </span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        {RECURSOS.seriais && (
          <label className="busca-v2 leitor">
            <Icone nome="leitor" />
            <input
              ref={leitor}
              type="text"
              placeholder="Bipe a caixa de medidor ou o serial"
              value={codigoLido}
              onChange={(e) => setCodigoLido(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  ler()
                }
              }}
              aria-label="Leitor de código de barras: caixa ou serial"
            />
          </label>
        )}
      </div>
      <AnimatePresence initial={false}>
        {aviso && (
          <motion.p key={aviso.texto} className={aviso.tom === 'erro' ? 'erro-v2' : 'ok-v2'} role="status" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            {aviso.texto}
          </motion.p>
        )}
      </AnimatePresence>
      {RECURSOS.seriais && !temSerializado && <p className="nota-v2">Medidor sai por serial: bipe a caixa (entram todos os seriais dela) ou um serial avulso. O leitor digita o código e confirma sozinho.</p>}
      {temSerializado && <p className="nota-v2">Medidor sai por serial: bipe ou digite cada serial na linha dele. A quantidade é a dos seriais.</p>}
      <div className={`tabela-detalhe novo${destino ? ' com-destino' : ''}`} role="table" aria-label="Materiais desta saída">
        <div className="linha-detalhe cab" role="row">
          <span role="columnheader">Material</span>
          <span role="columnheader" className="num">Saldo no local</span>
          {destino && (
            <span role="columnheader" className="num">
              Na base {destino}
            </span>
          )}
          <span role="columnheader">Quantidade</span>
          <span role="columnheader">{RECURSOS.seriais || temSerializado ? 'Seriais' : ''}</span>
          <span role="columnheader" />
        </div>
        {linhas.map((l) => {
          const m = catalogo.find((x) => x.codigo === l.codigo)
          if (!m) return null
          const acima = l.qtd > m.saldo
          return (
            <motion.div key={l.codigo} className="linha-detalhe" role="row" layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <span role="cell" className="celula-material">
                <strong>{m.material}</strong>
                <span className="mono sec">{m.codigo}</span>
              </span>
              <span role="cell" className="num sec">
                {m.saldo.toLocaleString('pt-BR')} {m.unidade}
              </span>
              {destino && (
                <span role="cell" className="num celula-material">
                  <span>
                    {(naDestino.get(l.codigo)?.saldo ?? 0).toLocaleString('pt-BR')} <span className="sec">{m.unidade}</span>
                  </span>
                  {(naDestino.get(l.codigo)?.minimo ?? 0) > 0 && <span className="sec peq">mín. {naDestino.get(l.codigo)?.minimo.toLocaleString('pt-BR')}</span>}
                </span>
              )}
              <span role="cell" className="celula-qtd">
                {m.serializado ? (
                  <strong>
                    {l.qtd} <span className="sec">{m.unidade} (pelos seriais)</span>
                  </strong>
                ) : (
                  <>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={l.qtd}
                      className={acima ? 'invalido' : undefined}
                      aria-label={`Quantidade de ${m.material}`}
                      onChange={(e) => setLinhas((ls) => ls.map((x) => (x.codigo === l.codigo ? { ...x, qtd: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x)))}
                    />
                    <span className="sec">{m.unidade}</span>
                  </>
                )}
              </span>
              <span role="cell" className="celula-material">
                {m.serializado ? <CampoSerial material={m.material} onLer={(x) => lerSerial(l.codigo, x)} /> : <span className="sec">{emCaixas(l.seriais) ?? ''}</span>}
                {l.seriais.length > 0 && (
                  <span className="seriais-chips">
                    {l.seriais.slice(0, 4).map((x) => (
                      <button
                        key={x}
                        type="button"
                        className="chip-mini"
                        title="Tirar este serial"
                        onClick={() => setLinhas((ls) => ls.map((y) => (y.codigo === l.codigo ? { ...y, seriais: y.seriais.filter((z) => z !== x), qtd: y.seriais.length - 1 } : y)))}
                      >
                        {x} ×
                      </button>
                    ))}
                    {l.seriais.length > 4 && <span className="chip-mini apagado">+{l.seriais.length - 4}</span>}
                  </span>
                )}
                {acima && <span className="texto-alerta">Acima do saldo do local</span>}
              </span>
              <span role="cell">
                <button type="button" className="botao-quadrado peq" aria-label={`Tirar ${m.material}`} onClick={() => setLinhas((ls) => ls.filter((x) => x.codigo !== l.codigo))}>
                  <Icone nome="lixo" />
                </button>
              </span>
            </motion.div>
          )
        })}
        {linhas.length === 0 && <p className="vazio-v2">{catalogo.length ? `Nenhum material ainda. Busque pelo nome ou código${RECURSOS.seriais ? ' ou bipe uma caixa' : ''}.` : `${nomeLocal(local)} está sem saldo lançado. Lance o inventário antes de registrar saídas.`}</p>}
      </div>
    </div>
  )
}

function validarItens(linhas: LinhaNova[], catalogo: MaterialDoLocal[], local: CodigoLocal): string | null {
  if (!linhas.length) return 'Nenhum material na lista. Adicione ao menos um.'
  const semSerial = linhas.find((l) => l.qtd <= 0 && catalogo.find((m) => m.codigo === l.codigo)?.serializado)
  if (semSerial) return `Bipe ou digite os seriais de ${catalogo.find((m) => m.codigo === semSerial.codigo)?.material}. A quantidade de medidor é a dos seriais.`
  const zerado = linhas.find((l) => l.qtd <= 0)
  if (zerado) return `Quantidade zerada em ${catalogo.find((m) => m.codigo === zerado.codigo)?.material}. Informe a quantidade ou tire o material.`
  const acima = linhas.find((l) => l.qtd > (catalogo.find((m) => m.codigo === l.codigo)?.saldo ?? 0))
  if (acima) return `${catalogo.find((m) => m.codigo === acima.codigo)?.material} passa do saldo de ${nomeLocal(local)}. Diminua a quantidade.`
  return null
}

function paraItens(linhas: LinhaNova[], catalogo: MaterialDoLocal[]) {
  return linhas.map((l) => {
    const m = catalogo.find((x) => x.codigo === l.codigo)
    return { materialId: m?.materialId, material: m?.material ?? l.codigo, codigo: l.codigo, unidade: m?.unidade ?? '', qtd: l.qtd, ...(l.seriais.length ? { seriais: l.seriais } : {}) }
  })
}

const soDigitos = (v: string) => v.replace(/\D/g, '')

function useSeriaisUsados(despachos: Despacho[], retiradas: Retirada[]) {
  return useMemo(() => {
    const m = new Map<string, string>()
    for (const d of despachos) for (const i of d.itens) for (const x of i.seriais ?? []) m.set(x, d.numero)
    for (const r of retiradas) for (const i of r.itens) for (const x of i.seriais ?? []) m.set(x, r.numero)
    return m
  }, [despachos, retiradas])
}

// ---------------------------------------------------------------------------
// Novo despacho para base

function JanelaNovoDespacho({ baseInicial, solicitacaoInicial, despachos, retiradas, responsavel, onCriarDespacho, onFechar }: Acoes & { baseInicial?: CodigoBase; solicitacaoInicial?: string }) {
  const { solicitacoes, grupos, portadoresDe } = useDados()
  const catalogo = useCatalogo('211')
  const [base, setBase] = useState<CodigoBase | ''>(baseInicial ?? '')
  // Caminhonete do 211 leva e a base recebe; no balcão, o supervisor ou operador de base leva e já entra na base (spec 4.1).
  const [modo, setModo] = useState<'caminhonete' | 'balcao'>('caminhonete')
  const [portador, setPortador] = useState('')
  const [portadores, setPortadores] = useState<{ base: string; lista: Portador[] }>({ base: '', lista: [] })
  const balcao = modo === 'balcao'
  const [solicitacaoId, setSolicitacaoId] = useState(solicitacaoInicial ?? '')
  const [linhas, setLinhasEstado] = useState<LinhaNova[]>([])
  const [veiculo, setVeiculo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const usados = useSeriaisUsados(despachos, retiradas)
  const pendentes = solicitacoes.filter((s) => s.base === base && naFila(s))

  useEffect(() => {
    if (!balcao || !base) return
    let ativo = true
    portadoresDe(base).then(
      (lista) => ativo && setPortadores({ base, lista }),
      (e: unknown) => ativo && setErro(mensagemErro(e)),
    )
    return () => {
      ativo = false
    }
  }, [balcao, base, portadoresDe])
  const listaPortadores = portadores.base === base ? portadores.lista : []
  const setLinhas = (f: (l: LinhaNova[]) => LinhaNova[]) => {
    setLinhasEstado(f)
    setErro(null)
  }

  function usarSolicitacao(id: string) {
    setSolicitacaoId(id)
    const s = solicitacoes.find((x) => x.id === id)
    if (s) setLinhasEstado(s.itens.filter((i) => i.aprovado > 0).map((i) => ({ codigo: i.codigo, qtd: i.aprovado, seriais: [] })))
  }

  async function gerar() {
    if (!base) return setErro('Escolha a base de destino.')
    if (balcao && !portador) return setErro('Escolha quem está levando o material (supervisor ou operador de base da base de destino).')
    const e = validarItens(linhas, catalogo, '211')
    if (e) return setErro(e)
    if (!onCriarDespacho) return setErro('Despacho sem solicitação ainda não está disponível.')
    const s = balcao ? undefined : solicitacoes.find((x) => x.id === solicitacaoId)
    setGravando(true)
    try {
      await onCriarDespacho({ base, solicitacao: s?.numero, solicitacaoId: s?.id, veiculo: balcao ? '' : veiculo.trim().toUpperCase(), itens: paraItens(linhas, catalogo), portadorId: balcao ? portador : undefined })
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setGravando(false)
    }
  }

  const totalItens = linhas.reduce((t, l) => t + l.qtd, 0)
  return (
    <>
      <Cab icone="caminhao" titulo="Novo despacho para base" subtitulo="O número sai ao gerar" onFechar={onFechar} />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          <div className="chips-v2" role="group" aria-label="Como o material sai">
            <button type="button" className="chip-v2" aria-pressed={!balcao} onClick={() => setModo('caminhonete')}>
              <Icone nome="caminhao" /> Caminhonete do 211
            </button>
            <button type="button" className="chip-v2" aria-pressed={balcao} onClick={() => setModo('balcao')}>
              <Icone nome="pessoa" /> Supervisor leva no balcão
            </button>
          </div>
          {balcao && (
            <p className="explica">
              O supervisor ou o operador de base retira no balcão do 211 e leva para uma base do grupo dele. O material entra direto no estoque da base, sem recebimento nem conferência na chegada. Ele assina a guia aqui e você anexa a foto.
            </p>
          )}
          <div className="grade-campos">
            <label className="campo-bloco">
              <span>Base de destino</span>
              <select
                className="seletor-v2"
                value={base}
                onChange={(e) => {
                  setBase(e.target.value as CodigoBase)
                  setSolicitacaoId('')
                  setErro(null)
                }}
              >
                <option value="">Escolha a base</option>
                {grupos.map((g) => (
                  <optgroup key={g.id} label={g.rotulo}>
                    {g.bases.map((b) => (
                      <option key={b} value={b}>
                        {b} · {nomeLocal(b)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {balcao ? (
              <label className="campo-bloco">
                <span>Quem leva (supervisor ou operador de base)</span>
                <select className="seletor-v2" value={portador} disabled={!base} onChange={(e) => setPortador(e.target.value)}>
                  <option value="">{base ? (listaPortadores.length ? 'Escolha quem leva' : 'Ninguém responde por esta base') : 'Escolha a base primeiro'}</option>
                  {listaPortadores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                      {p.matricula ? ` · mat. ${p.matricula}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="campo-bloco">
                <span>Atender uma solicitação (opcional)</span>
                <select className="seletor-v2" value={solicitacaoId} disabled={!base} onChange={(e) => usarSolicitacao(e.target.value)}>
                  <option value="">{base ? (pendentes.length ? 'Sem solicitação' : 'Nenhuma solicitação na fila desta base') : 'Escolha a base primeiro'}</option>
                  {pendentes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.numero} · {ROTULO_SITUACAO[s.situacao]} · {TEXTO_CAPACIDADE[capacidade(s)]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {solicitacaoId && <p className="nota-v2">Itens preenchidos com o aprovado na solicitação. Ajuste se precisar.</p>}
          <EditorItens linhas={linhas} setLinhas={setLinhas} usados={usados} destino={base || undefined} />
        </div>
        <aside className="janela-lateral">
          <div className="cartao-resumo">
            <span className="sec">Resumo</span>
            <strong className="resumo-destino">{base ? `${base} · ${nomeLocal(base)}` : 'Base não escolhida'}</strong>
            <div className="contagens">
              <span>
                {linhas.length} {linhas.length === 1 ? 'material' : 'materiais'}
              </span>
              <span>{totalItens.toLocaleString('pt-BR')} itens no total</span>
            </div>
          </div>
          {!balcao && (
            <label className="campo-bloco">
              <span>Veículo (placa)</span>
              <input className="campo-texto" value={veiculo} onChange={(e) => setVeiculo(e.target.value)} placeholder="Ex.: QXP-4E21" />
            </label>
          )}
          <div className="campo-v2">
            {balcao ? 'Lançado por' : 'Despachado por'}: <b>{responsavel}</b>
          </div>
          <MensagemErro erro={erro} />
          <motion.button type="button" className="botao-v2" onClick={() => void gerar()} whileTap={{ scale: 0.97 }} disabled={gravando}>
            <span className="botao-v2-texto">
              <Icone nome="imprimir" /> {gravando ? 'Gravando…' : balcao ? 'Lançar retirada e imprimir guia' : 'Gerar despacho e imprimir guia'}
            </span>
          </motion.button>
        </aside>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Nova retirada: a matrícula traz o nome, a supervisão e a equipe; a equipe só retira nas bases liberadas

function JanelaNovaRetirada({ despachos, retiradas, equipes, responsavel, onCriarRetirada, onAbrir, onFechar, inicialMatricula, inicialLocal }: Acoes & { inicialMatricula?: string; inicialLocal?: CodigoLocal }) {
  const { colaboradores, grupos, poderes } = useDados()
  // Onde a pessoa atende: o 211 (operador do 211, gestão) e as bases que ela opera.
  const locais: CodigoLocal[] = [...(poderes.opera211 ? (['211'] as const) : []), ...poderes.bases]
  const [mat, setMat] = useState(inicialMatricula ?? '')
  const [local, setLocal] = useState<CodigoLocal>(inicialLocal && locais.includes(inicialLocal) ? inicialLocal : (locais[0] ?? '211'))
  const catalogo = useCatalogo(local)
  const [observacao, setObservacao] = useState('')
  const [linhas, setLinhasEstado] = useState<LinhaNova[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const usados = useSeriaisUsados(despachos, retiradas)
  const digitos = soDigitos(mat)
  const pessoa = colaborador(digitos, colaboradores)
  const equipe = pessoa ? equipeDe(digitos, equipes) : undefined
  const liberado = equipe ? podeRetirar(equipe, local) : false
  const setLinhas = (f: (l: LinhaNova[]) => LinhaNova[]) => {
    setLinhasEstado(f)
    setErro(null)
  }
  // Ao sair para outra janela (cadastro ou liberação), a volta traz a matrícula e o local de novo.
  const aqui: ConteudoJanela = { tipo: 'novaRetirada', matricula: digitos, local }

  async function registrar() {
    if (!pessoa) return setErro('Informe uma matrícula da lista de colaboradores.')
    if (!equipe) return setErro(`${pessoa.nome} não está em nenhuma equipe. Cadastre a equipe antes de retirar.`)
    if (!liberado) return setErro(`A equipe ${equipe.codigo} não tem acesso a ${nomeLocal(local)}. Libere a base na equipe ou retire no 211 Geral.`)
    const e = validarItens(linhas, catalogo, local)
    if (e) return setErro(e)
    setGravando(true)
    try {
      await onCriarRetirada({ equipe: equipe.id, local, retiradoPor: digitos, itens: paraItens(linhas, catalogo), observacao: observacao.trim() || undefined })
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setGravando(false)
    }
  }

  return (
    <>
      <Cab icone="pessoa" titulo="Nova retirada" subtitulo={`O número sai ao registrar · atendido por ${responsavel}`} onFechar={onFechar} />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          <div className="grade-campos">
            <ColaboradorBusca
              colaboradores={colaboradores}
              value={mat}
              onChange={(v) => {
                setMat(v)
                setErro(null)
              }}
              autoFocus
            />
            <label className="campo-bloco">
              <span>Onde está retirando</span>
              <select
                className="seletor-v2 grande"
                value={local}
                onChange={(e) => {
                  setLocal(e.target.value as CodigoLocal)
                  setLinhasEstado([])
                  setErro(null)
                }}
              >
                {locais.includes('211') && <option value="211">211 Geral (todas as equipes)</option>}
                {grupos
                  .filter((g) => g.bases.some((b) => locais.includes(b)))
                  .map((g) => (
                    <optgroup key={g.id} label={g.rotulo}>
                      {g.bases
                        .filter((b) => locais.includes(b))
                        .map((b) => (
                          <option key={b} value={b}>
                            {b} · {nomeLocal(b)}
                            {equipe && !equipe.bases.includes(b) ? ' (sem acesso)' : ''}
                          </option>
                        ))}
                    </optgroup>
                  ))}
              </select>
            </label>
          </div>
          <IdentidadeRetirada digitos={digitos} pessoa={pessoa} equipe={equipe} local={local} liberado={liberado} onAbrir={onAbrir} aqui={aqui} />
          {equipe && <CarroNoBalcao equipe={equipe} retiradas={retiradas} pedidos={linhas.map((l) => l.codigo)} onAbrir={() => onAbrir({ tipo: 'resumoEquipe', id: equipe.id, voltar: aqui })} />}
          <EditorItens linhas={linhas} setLinhas={setLinhas} usados={usados} local={local} />
          <label className="campo-bloco">
            <span>Observação (opcional)</span>
            <textarea rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: troca de medidor na rua X, OS 12345" />
          </label>
        </div>
        <aside className="janela-lateral">
          <div className="cartao-resumo">
            <span className="sec">Resumo</span>
            <strong className="resumo-destino">{pessoa?.nome ?? 'Matrícula não informada'}</strong>
            <div className="contagens">
              <span>{equipe ? `${equipe.codigo} · ${equipe.tipo}` : 'Sem equipe'}</span>
              <span>Retirando em {local === '211' ? '211 Geral' : nomeLocal(local)}</span>
              <span>
                {linhas.length} {linhas.length === 1 ? 'material' : 'materiais'} · {linhas.reduce((t, l) => t + l.seriais.length, 0)} seriais
              </span>
            </div>
          </div>
          <div className="campo-v2">
            Atendido por: <b>{responsavel}</b>
          </div>
          <MensagemErro erro={erro} />
          <motion.button type="button" className="botao-v2" onClick={() => void registrar()} whileTap={{ scale: 0.97 }} disabled={(!!equipe && !liberado) || gravando}>
            <span className="botao-v2-texto">
              <Icone nome="imprimir" /> {gravando ? 'Gravando…' : 'Registrar e imprimir termo'}
            </span>
          </motion.button>
          <p className="nota-v2">O termo sai com os nomes preenchidos para quem retira assinar. Depois, anexe a foto ou o PDF do termo assinado.</p>
        </aside>
      </div>
    </>
  )
}

function IdentidadeRetirada({
  digitos,
  pessoa,
  equipe,
  local,
  liberado,
  onAbrir,
  aqui,
}: {
  digitos: string
  pessoa?: { nome: string; supervisor: Supervisor }
  equipe?: Equipe
  local: CodigoLocal
  liberado: boolean
  onAbrir: (j: ConteudoJanela) => void
  aqui: ConteudoJanela
}) {
  const navegar = useNavigate()
  // Liberar base e cadastrar equipe são da gestão do almoxarifado.
  const gestao = useDados().poderes.gestao
  if (digitos.length < 4) return <p className="nota-v2">Digite a matrícula: aparecem o nome, a supervisão e a equipe da pessoa.</p>
  if (!pessoa) return <p className="erro-v2">Matrícula {digitos} não está na lista de colaboradores. Confira o número.</p>
  return (
    <motion.div className={`identidade${equipe && !liberado ? ' bloqueada' : ''}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={MOLA}>
      <span className="avatar" aria-hidden="true">
        {pessoa.nome
          .split(' ')
          .map((p) => p[0])
          .slice(0, 2)
          .join('')}
      </span>
      <div className="identidade-texto">
        <strong>{pessoa.nome}</strong>
        <span className="sec">
          Mat. {digitos} · supervisão {pessoa.supervisor}
          {equipe ? ` · ${equipe.codigo} (${equipe.tipo})${equipe.placa ? ` · placa ${equipe.placa}` : ''}` : ''}
        </span>
        {equipe && (
          <span className={liberado ? 'texto-ok' : 'texto-alerta'}>
            {local === '211'
              ? 'Todas as equipes retiram no 211 Geral.'
              : liberado
                ? `Equipe liberada para retirar em ${nomeLocal(local)}.`
                : `Equipe sem acesso a ${nomeLocal(local)}.`}
          </span>
        )}
        {!equipe && <span className="texto-alerta">Não está em nenhuma equipe. Cadastre a equipe para poder retirar.</span>}
      </div>
      {gestao && equipe && !liberado && local !== '211' && (
        <button
          type="button"
          className="botao-v2 claro baixo largura-auto"
          onClick={() => (RECURSOS.cadastroEquipe ? onAbrir({ tipo: 'equipe', id: equipe.id, liberar: local as CodigoBase, voltar: aqui }) : navegar(ROTA_EQUIPES))}
        >
          <span className="botao-v2-texto">
            <Icone nome="check" /> Liberar acesso a {local}
          </span>
        </button>
      )}
      {gestao && !equipe && (
        <button
          type="button"
          className="botao-v2 claro baixo largura-auto"
          onClick={() => (RECURSOS.cadastroEquipe ? onAbrir({ tipo: 'equipe', matricula: digitos, voltar: aqui }) : navegar(ROTA_EQUIPES))}
        >
          <span className="botao-v2-texto">
            <Icone nome="mais" /> Cadastrar equipe
          </span>
        </button>
      )}
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Cadastro e edição de equipe: tudo obrigatório

function JanelaEquipe({ id, liberar, matricula, equipes, onSalvarEquipe, onFechar }: Acoes & { id?: string; liberar?: CodigoBase; matricula?: string }) {
  const { grupos, gruposEquipe, colaboradores } = useDados()
  const supervisores = gruposEquipe.map((g) => g.nome)
  const m = useContext(MolduraContexto)
  const atual = equipes.find((e) => e.id === id)
  const [zeus, setZeus] = useState(atual?.zeus ? String(atual.zeus) : '')
  const [codigo, setCodigo] = useState(atual?.codigo ?? '')
  const [tipo, setTipo] = useState<TipoEquipe | ''>(atual?.tipo ?? '')
  const [supervisor, setSupervisor] = useState<Supervisor | ''>(atual?.supervisor ?? (matricula ? (colaborador(matricula, colaboradores)?.supervisor ?? '') : ''))
  const [integrantes, setIntegrantes] = useState<string[]>(atual?.integrantes ?? (matricula ? [matricula] : []))
  const [bases, setBases] = useState<CodigoBase[]>(() => {
    const b: CodigoBase[] = atual?.bases ?? []
    return liberar && !b.includes(liberar) ? [...b, liberar] : b
  })
  const [placa, setPlaca] = useState(atual?.placa ?? '')
  // Equipe nova começa sem base de origem: quem cadastra escolhe (obrigatório). Na edição vem a já salva.
  const [origem, setOrigem] = useState<CodigoLocal | ''>(atual?.origem ?? '')
  const [novaMat, setNovaMat] = useState('')
  const [erros, setErros] = useState<string[]>([])
  const [salvo, setSalvo] = useState(false)

  function mudarPadrao(t: TipoEquipe | '', s: Supervisor | '') {
    if (!atual && t && s) setBases(() => {
      const padrao = basesPadrao(t, s, grupos)
      return origem && origem !== '211' && !padrao.includes(origem) ? [...padrao, origem] : padrao
    })
  }
  function mudarOrigem(l: CodigoLocal | '') {
    setOrigem(l)
    // A base de origem entra nas liberadas: a equipe sempre retira na base onde inicia a jornada.
    if (l && l !== '211') setBases((b) => (b.includes(l) ? b : [...b, l]))
    setErros([])
  }
  function adicionarIntegrante() {
    const d = soDigitos(novaMat)
    if (!d) return
    if (!colaborador(d, colaboradores)) return setErros([`Matrícula ${d} não está na lista de colaboradores.`])
    if (!integrantes.includes(d)) setIntegrantes((l) => [...l, d])
    setNovaMat('')
    setErros([])
  }
  function alternarBase(b: CodigoBase) {
    setBases((l) => (l.includes(b) ? l.filter((x) => x !== b) : [...l, b]))
    setErros([])
  }
  async function salvar() {
    const dados = { id: atual?.id, codigo: codigo.trim().toUpperCase(), tipo: tipo as TipoEquipe, supervisor: supervisor as Supervisor, integrantes, bases, placa: normalizarPlaca(placa), origem }
    const lista = validarEquipe(dados, equipes, colaboradores, supervisores)
    const numeroZeus = Number(soDigitos(zeus))
    if (!numeroZeus) lista.unshift('Informe o código Zeus da equipe (só números).')
    else if (equipes.some((x) => x.id !== atual?.id && x.zeus === numeroZeus)) lista.unshift(`Já existe uma equipe com o código Zeus ${numeroZeus}.`)
    if (lista.length || !origem) return setErros(lista)
    if (!onSalvarEquipe) return setErros(['O cadastro de equipe pela tela nova ainda não está disponível.'])
    try {
      await onSalvarEquipe({ ...dados, zeus: numeroZeus, origem, id: atual?.id ?? '' })
    } catch (x) {
      return setErros([mensagemErro(x)])
    }
    setSalvo(true)
    if (m.voltar) window.setTimeout(() => m.voltar?.acao(), 600)
  }

  return (
    <>
      <Cab
        icone="pessoa"
        titulo={atual ? `Equipe ${atual.codigo}` : 'Nova equipe'}
        subtitulo="Todas as equipes retiram no 211 Geral. Nas bases, só nas liberadas. Equipe não consulta estoque."
        selo={liberar ? <span className="selo atencao">Liberando {liberar}</span> : undefined}
        onFechar={onFechar}
      />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          <div className="grade-campos quatro">
            <label className="campo-bloco">
              <span>Código Zeus *</span>
              <input
                className="campo-texto"
                inputMode="numeric"
                value={zeus}
                onChange={(e) => {
                  setZeus(soDigitos(e.target.value))
                  setErros([])
                }}
                placeholder="Ex.: 990101"
              />
            </label>
            <label className="campo-bloco">
              <span>Nome ou código *</span>
              <input
                className="campo-texto"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value)
                  setErros([])
                }}
                placeholder="Ex.: MOTO 03"
              />
            </label>
            <label className="campo-bloco">
              <span>Tipo *</span>
              <select
                className="seletor-v2"
                value={tipo}
                onChange={(e) => {
                  const t = e.target.value as TipoEquipe
                  setTipo(t)
                  mudarPadrao(t, supervisor)
                  setErros([])
                }}
              >
                <option value="">Escolha</option>
                {TIPOS_EQUIPE.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="campo-bloco">
              <span>Grupo (supervisor) *</span>
              <select
                className="seletor-v2"
                value={supervisor}
                onChange={(e) => {
                  const s = e.target.value as Supervisor
                  setSupervisor(s)
                  mudarPadrao(tipo, s)
                  setErros([])
                }}
              >
                <option value="">Escolha</option>
                {gruposEquipe
                  .filter((g) => !tipo || g.tipo === tipo)
                  .map((g) => (
                    <option key={g.id}>{g.nome}</option>
                  ))}
              </select>
            </label>
          </div>

          <div className="campo-bloco">
            <span>Integrantes (matrícula) *</span>
            <div className="linha-adicionar">
              <input
                className="campo-texto"
                inputMode="numeric"
                value={novaMat}
                list="lista-colaboradores"
                onChange={(e) => setNovaMat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    adicionarIntegrante()
                  }
                }}
                placeholder="Digite a matrícula e tecle Enter"
              />
              <datalist id="lista-colaboradores">
                {colaboradores.map((c) => (
                  <option key={c.matricula} value={c.matricula}>
                    {c.nome} · {c.supervisor}
                  </option>
                ))}
              </datalist>
              <button type="button" className="mini-botao" onClick={adicionarIntegrante}>
                Adicionar
              </button>
            </div>
            <div className="lista-integrantes">
              {integrantes.map((mt) => {
                const c = colaborador(mt, colaboradores)
                const outra = equipes.find((e) => e.id !== atual?.id && e.integrantes.includes(mt))
                return (
                  <span key={mt} className={`integrante${outra ? ' conflito' : ''}`}>
                    <strong>{c?.nome ?? 'Não encontrado'}</strong>
                    <span className="sec">
                      {mt} · {c?.supervisor ?? '—'}
                      {outra ? ` · já na ${outra.codigo}` : ''}
                    </span>
                    <button type="button" className="botao-quadrado peq" aria-label={`Tirar ${c?.nome ?? mt}`} onClick={() => setIntegrantes((l) => l.filter((x) => x !== mt))}>
                      <Icone nome="fechar" />
                    </button>
                  </span>
                )
              })}
              {integrantes.length === 0 && <span className="sec">Nenhum integrante ainda.</span>}
            </div>
          </div>

          <div className="campo-bloco">
            <span>
              Bases liberadas para retirada * <span className="sec">· {tipo === 'Moto' ? 'moto: todas por enquanto' : 'padrão: as do supervisor'}</span>
            </span>
            <div className="grade-bases">
              {grupos.map((g) => {
                const todas = g.bases.every((b) => bases.includes(b))
                return (
                  <div key={g.id} className="grupo-bases">
                    <button
                      type="button"
                      className="grupo-bases-cab"
                      onClick={() => setBases((l) => (todas ? l.filter((b) => !g.bases.includes(b)) : [...new Set([...l, ...g.bases])]))}
                    >
                      {g.rotulo} <span className="sec">{todas ? 'desmarcar' : 'marcar'} todas</span>
                    </button>
                    {g.bases.map((b) => (
                      <label key={b} className={`base-opcao${b === liberar ? ' destaque' : ''}`}>
                        <input type="checkbox" checked={bases.includes(b)} onChange={() => alternarBase(b)} />
                        <span>
                          {b} · {nomeLocal(b)}
                        </span>
                      </label>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        <aside className="janela-lateral">
          <label className="campo-bloco">
            <span>Base de origem (onde a equipe inicia a jornada) *</span>
            <select className="seletor-v2 grande" value={origem} onChange={(e) => mudarOrigem(e.target.value as CodigoLocal | '')}>
              <option value="">Escolha</option>
              <option value="211">211 Geral · Governador Valadares</option>
              {grupos.map((g) => (
                <optgroup key={g.id} label={`Supervisão ${g.rotulo}`}>
                  {g.bases.map((b) => (
                    <option key={b} value={b}>
                      {b} · {nomeLocal(b)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="campo-bloco">
            <span>Placa do veículo *</span>
            <input
              className="campo-texto grande"
              value={placa}
              onChange={(e) => {
                setPlaca(e.target.value)
                setErros([])
              }}
              placeholder="ABC1D23"
            />
          </label>
          <div className="cartao-resumo">
            <span className="sec">Resumo</span>
            <strong className="resumo-destino">{codigo.trim().toUpperCase() || 'Sem código'}</strong>
            <div className="contagens">
              <span>
                {tipo || 'Tipo não escolhido'} · {supervisor || 'sem supervisor'}
              </span>
              <span>
                {integrantes.length} {integrantes.length === 1 ? 'integrante' : 'integrantes'}
              </span>
              <span>{bases.length === BASES.length ? 'Todas as bases' : `${bases.length} ${bases.length === 1 ? 'base liberada' : 'bases liberadas'}`} + 211 Geral</span>
              <span>{origem ? `Origem: ${nomeLocal(origem)}` : 'Sem base de origem'}</span>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {erros.length > 0 && (
              <motion.ul key="erros" className="erro-v2 lista-erros" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                {erros.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
          {salvo ? (
            <div className="botao-v2 confirmado estatico">
              <span className="botao-v2-texto">
                <Icone nome="check" /> Equipe salva{m.voltar ? ', voltando…' : ''}
              </span>
            </div>
          ) : (
            <motion.button type="button" className="botao-v2" onClick={() => void salvar()} whileTap={{ scale: 0.97 }}>
              {atual ? 'Salvar alterações' : 'Cadastrar equipe'}
            </motion.button>
          )}
        </aside>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Balcão: o que a equipe da matrícula já tem no carro, para conferir antes de entregar

function CarroNoBalcao({ equipe, retiradas, pedidos, onAbrir }: { equipe: Equipe; retiradas: Retirada[]; pedidos: string[]; onAbrir: () => void }) {
  const { aplicados, kit } = useDados()
  const linhas = estoqueDaEquipe(equipe, retiradas, kit, aplicados).filter((l) => l.saldo > 0 || l.minimo > 0)
  const ordem = (l: LinhaEstoque) => (pedidos.includes(l.codigo) ? 0 : l.minimo > 0 && nivelDoItem(l) !== 'ok' ? 1 : 2)
  const visiveis = [...linhas].sort((a, b) => ordem(a) - ordem(b) || a.material.localeCompare(b.material, 'pt-BR'))
  return (
    <section className="secao-janela carro-balcao" aria-label={`Estoque do carro da equipe ${equipe.codigo}`}>
      <h3>
        Estoque do carro {equipe.codigo}
        {equipe.placa ? <span className="sec mono"> · {equipe.placa}</span> : null} <span className="sec">· retirado menos aplicado</span>
      </h3>
      {visiveis.length === 0 ? (
        <p className="vazio-v2">Nada no carro desta equipe nos últimos 90 dias.</p>
      ) : (
        <ul className="lista-separar">
          {visiveis.slice(0, 8).map((l) => {
            const nv = nivelDoItem(l)
            return (
              <li key={l.codigo} className={pedidos.includes(l.codigo) ? 'destaque' : undefined}>
                <span className="corta">{l.material}</span>
                <strong className={`num${l.minimo > 0 ? ` saldo nivel-${nv}` : ''}`}>
                  {l.saldo.toLocaleString('pt-BR')} <span className="sec">{l.unidade}</span>
                  {l.minimo > 0 && <span className="sec peq"> / mín. {l.minimo.toLocaleString('pt-BR')}</span>}
                </strong>
              </li>
            )
          })}
        </ul>
      )}
      <button type="button" className="link-concluidas" onClick={onAbrir}>
        {visiveis.length > 8 ? `Ver os ${visiveis.length} materiais do carro` : 'Abrir a equipe'}
      </button>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Aplicado à mão: o que a equipe gastou nos serviços enquanto a automação do GDIS não traz

function LancarAplicado({ equipeId, carro, onFechar }: { equipeId: string; carro: ItemRetirada[]; onFechar: () => void }) {
  const { lancarAplicado } = useDados()
  const [qtds, setQtds] = useState<Record<string, number>>({})
  const [data, setData] = useState(() => diasAtras(0))
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  async function gravar() {
    const itens = carro.filter((i) => (qtds[i.codigo] ?? 0) > 0 && i.materialId).map((i) => ({ materialId: i.materialId as string, qtd: qtds[i.codigo] }))
    if (!itens.length) return setErro('Informe a quantidade aplicada de ao menos um material.')
    const acima = carro.find((i) => (qtds[i.codigo] ?? 0) > i.qtd)
    if (acima) return setErro(`${acima.material}: o carro tem ${acima.qtd.toLocaleString('pt-BR')} ${acima.unidade}. Confira a quantidade aplicada.`)
    setGravando(true)
    setErro(null)
    try {
      await lancarAplicado(equipeId, itens, data, obs)
      onFechar()
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }
  return (
    <div className="pilha lancar-aplicado">
      <div className="dupla-botoes">
        <label className="campo-bloco">
          <span>Data do serviço</span>
          <input className="campo-texto" type="date" value={data} max={diasAtras(0)} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="campo-bloco">
          <span>Serviço ou OS (opcional)</span>
          <input className="campo-texto" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: OS 123456, troca de padrão" />
        </label>
      </div>
      <ul className="lista-separar">
        {carro.map((i) => (
          <li key={i.codigo}>
            <span className="corta">
              {i.material} <span className="sec">· no carro {i.qtd.toLocaleString('pt-BR')} {i.unidade}</span>
            </span>
            <span className="celula-qtd">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={i.qtd}
                value={qtds[i.codigo] ?? 0}
                aria-label={`Aplicado de ${i.material}`}
                onChange={(e) => setQtds((q) => ({ ...q, [i.codigo]: Math.max(0, Number(e.target.value) || 0) }))}
              />
              <span className="sec">{i.unidade}</span>
            </span>
          </li>
        ))}
      </ul>
      <MensagemErro erro={erro} />
      <div className="dupla-botoes">
        <button type="button" className="botao-v2 baixo" onClick={() => void gravar()} disabled={gravando}>
          {gravando ? 'Gravando…' : 'Lançar aplicado'}
        </button>
        <button type="button" className="botao-v2 claro baixo" onClick={onFechar}>
          Voltar
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Seriais do documento: completa os medidores que saíram sem serial

function SeriaisDoDocumento({ tipo, id, itens, pode }: { tipo: 'saida' | 'remessa'; id: string; itens: { materialId?: string; material: string; codigo: string; qtd: number; seriais?: string[] }[]; pode: boolean }) {
  const { serializados, registrarSeriais } = useDados()
  const faltando = itens.filter((i) => serializados.has(i.codigo) && (i.seriais?.length ?? 0) < i.qtd)
  const [novos, setNovos] = useState<Record<string, string[]>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  if (!faltando.length) return null
  if (!pode) return <p className="nota-v2">Faltam seriais de medidor neste documento: {faltando.map((i) => `${i.material} (${(i.seriais?.length ?? 0)} de ${i.qtd})`).join(', ')}.</p>
  const adicionar = (codigo: string, serial: string, limite: number) =>
    setNovos((n) => {
      const atual = n[codigo] ?? []
      if (atual.includes(serial) || atual.length >= limite) return n
      return { ...n, [codigo]: [...atual, serial] }
    })
  async function gravar() {
    const lista: SeriaisDoItem[] = faltando.filter((i) => i.materialId && novos[i.codigo]?.length).map((i) => ({ materialId: i.materialId as string, seriais: novos[i.codigo] }))
    if (!lista.length) return setErro('Bipe ou digite ao menos um serial.')
    setGravando(true)
    setErro(null)
    try {
      await registrarSeriais(tipo, id, lista)
      setNovos({})
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }
  return (
    <section className="secao-janela" aria-label="Seriais de medidor">
      <h3>Seriais de medidor</h3>
      <ul className="lista-separar">
        {faltando.map((i) => {
          const ja = i.seriais?.length ?? 0
          const aqui = novos[i.codigo] ?? []
          return (
            <li key={i.codigo} className="coluna">
              <span className="corta">
                {i.material} <span className="sec">· {ja + aqui.length} de {i.qtd}</span>
              </span>
              <CampoSerial material={i.material} onLer={(x) => adicionar(i.codigo, x, i.qtd - ja)} />
              {aqui.length > 0 && (
                <span className="seriais-chips">
                  {aqui.map((x) => (
                    <button key={x} type="button" className="chip-mini" title="Tirar este serial" onClick={() => setNovos((n) => ({ ...n, [i.codigo]: (n[i.codigo] ?? []).filter((y) => y !== x) }))}>
                      {x} ×
                    </button>
                  ))}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <MensagemErro erro={erro} />
      <button type="button" className="botao-v2 baixo largura-auto" onClick={() => void gravar()} disabled={gravando}>
        {gravando ? 'Gravando…' : 'Gravar seriais'}
      </button>
    </section>
  )
}
