import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useCatalogo as useCatalogoGeral } from '../auth/CatalogoContext'
import { mensagemErro } from '../lib/erros'
import { lerNumero } from '../lib/formato'
import { lerPlanilha } from '../lib/planilha'
import { lerReservas, type LinhaReserva } from '../lib/reservasPlanilha'
import { useDados, type ResultadoReservas } from './DadosArmazem'
import { Busca } from './Filtros'
import { HistoricoDocumento } from './Historico'
import { Bloco, Cab, MensagemErro } from './Moldura'
import { nomeLocal, type CodigoBase, type CodigoLocal } from './modelo'
import { Contador, Icone, type ConteudoJanela } from './Paineis'

type MaterialEscolhido = { materialId: string; codigo: string; material: string; unidade: string }

/** Busca no catálogo de materiais ativos; escolher adiciona à lista. */
function BuscaMaterial({ onEscolher, ignorar, rotulo }: { onEscolher: (m: MaterialEscolhido) => void; ignorar: Set<string>; rotulo: string }) {
  const { buscar } = useCatalogoGeral()
  const [termo, setTermo] = useState('')
  const sugestoes = termo.trim() ? buscar(termo, 8).filter((m) => !ignorar.has(m.id)).slice(0, 6) : []
  return (
    <div className="seletor-material">
      <Busca valor={termo} onMudar={setTermo} placeholder="Adicionar material: digite nome ou código" rotulo={rotulo} />
      <AnimatePresence>
        {sugestoes.length > 0 && (
          <motion.ul className="sugestoes vidro" role="listbox" aria-label="Materiais encontrados" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
            {sugestoes.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    onEscolher({ materialId: m.id, codigo: m.codigo_sap, material: m.descricao, unidade: m.unidade })
                    setTermo('')
                  }}
                >
                  <span className="corta">{m.descricao}</span>
                  <span className="mono sec">{m.codigo_sap}</span>
                  <span className="sec">{m.unidade}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Quantidade digitada (aceita vírgula). Vazio = null; inválida = NaN. */
function qtdDe(texto: string): number | null {
  if (!texto.trim()) return null
  return lerNumero(texto)
}

// ---------------------------------------------------------------------------
// Nova solicitação ao 211: o supervisor ou o operador de base pede para uma base dele.

export function JanelaNovaSolicitacao({ baseInicial, onFechar, onAbrir }: { baseInicial?: CodigoBase; onFechar: () => void; onAbrir: (j: ConteudoJanela) => void }) {
  const { poderes, disponivel211, estoques, criarSolicitacao } = useDados()
  const [base, setBase] = useState<CodigoBase | ''>(baseInicial ?? poderes.bases[0] ?? '')
  const [linhas, setLinhas] = useState<(MaterialEscolhido & { qtd: string })[]>([])
  const [observacao, setObservacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const [criada, setCriada] = useState<{ id: string; numero: string } | null>(null)
  const saldoBase = new Map((base ? (estoques[base] ?? []) : []).map((l) => [l.codigo, l.saldo]))

  async function enviar() {
    if (!base) return setErro('Escolha a base que está pedindo.')
    if (!linhas.length) return setErro('Adicione ao menos um material.')
    const ruim = linhas.find((l) => {
      const q = qtdDe(l.qtd)
      return q === null || Number.isNaN(q) || q <= 0
    })
    if (ruim) return setErro(`Informe a quantidade de ${ruim.material}.`)
    setGravando(true)
    setErro(null)
    try {
      const s = await criarSolicitacao({ base, itens: linhas.map((l) => ({ materialId: l.materialId, qtd: qtdDe(l.qtd) as number })), observacao })
      if (s) setCriada({ id: s.id, numero: s.numero })
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  return (
    <>
      <Cab icone="caixa" titulo="Nova solicitação ao 211" subtitulo="A base pede; o operador do 211 ou a gestão aprova até o disponível." onFechar={onFechar} />
      <div className="janela-corpo duas-colunas">
        <div className="janela-principal">
          <label className="campo-bloco">
            <span>Base que está pedindo</span>
            <select className="seletor-v2" value={base} onChange={(e) => setBase(e.target.value as CodigoBase)} disabled={!!criada}>
              {poderes.bases.map((b) => (
                <option key={b} value={b}>
                  {b} · {nomeLocal(b)}
                </option>
              ))}
            </select>
          </label>
          {!criada && (
            <div className="barra-filtros">
              <BuscaMaterial rotulo="Buscar material para pedir" ignorar={new Set(linhas.map((l) => l.materialId))} onEscolher={(m) => setLinhas((ls) => [...ls, { ...m, qtd: '' }])} />
            </div>
          )}
          <div className="tabela-detalhe solicitacao-nova" role="table" aria-label="Materiais da solicitação">
            <div className="linha-detalhe cab" role="row">
              <span role="columnheader">Material</span>
              <span role="columnheader" className="num">Disponível no 211</span>
              <span role="columnheader" className="num">Saldo na base</span>
              <span role="columnheader">Quantidade</span>
              <span role="columnheader" />
            </div>
            {linhas.map((l) => (
              <div key={l.materialId} className="linha-detalhe" role="row">
                <span role="cell" className="celula-material">
                  <strong>{l.material}</strong>
                  <span className="mono sec">{l.codigo}</span>
                </span>
                <span role="cell" className="num sec">
                  {(disponivel211.get(l.codigo) ?? 0).toLocaleString('pt-BR')} {l.unidade}
                </span>
                <span role="cell" className="num sec">
                  {(saldoBase.get(l.codigo) ?? 0).toLocaleString('pt-BR')}
                </span>
                <span role="cell" className="celula-qtd">
                  <input
                    inputMode="decimal"
                    value={l.qtd}
                    disabled={!!criada}
                    aria-label={`Quantidade de ${l.material}`}
                    onChange={(e) => setLinhas((ls) => ls.map((x) => (x.materialId === l.materialId ? { ...x, qtd: e.target.value } : x)))}
                  />
                  <span className="sec">{l.unidade}</span>
                </span>
                <span role="cell">
                  {!criada && (
                    <button type="button" className="botao-quadrado peq" aria-label={`Tirar ${l.material}`} onClick={() => setLinhas((ls) => ls.filter((x) => x.materialId !== l.materialId))}>
                      <Icone nome="lixo" />
                    </button>
                  )}
                </span>
              </div>
            ))}
            {linhas.length === 0 && <p className="vazio-v2">Nenhum material ainda. Busque pelo nome ou código.</p>}
          </div>
          <label className="campo-bloco">
            <span>Observação (opcional)</span>
            <textarea rows={2} value={observacao} disabled={!!criada} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: obra da rua X, prioridade para segunda" />
          </label>
        </div>
        <aside className="janela-lateral">
          <div className="cartao-resumo">
            <span className="sec">Resumo</span>
            <strong className="resumo-destino">{base ? `${base} · ${nomeLocal(base)}` : 'Base não escolhida'}</strong>
            <div className="contagens">
              <span>
                {linhas.length} {linhas.length === 1 ? 'material' : 'materiais'}
              </span>
            </div>
          </div>
          <MensagemErro erro={erro} />
          {criada ? (
            <div className="pilha">
              <div className="botao-v2 confirmado estatico">
                <span className="botao-v2-texto">
                  <Icone nome="check" /> Solicitação {criada.numero} enviada
                </span>
              </div>
              <button type="button" className="botao-v2 claro" onClick={() => onAbrir({ tipo: 'analise', id: criada.id })}>
                <span className="botao-v2-texto">
                  <Icone nome="documento" /> Abrir {criada.numero}
                </span>
              </button>
            </div>
          ) : (
            <motion.button type="button" className="botao-v2" onClick={() => void enviar()} whileTap={{ scale: 0.97 }} disabled={gravando}>
              {gravando ? 'Enviando…' : 'Enviar solicitação ao 211'}
            </motion.button>
          )}
        </aside>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Contagem de inventário: a gestão abre, a base conta e envia, a gestão aprova.

export function JanelaContagem({ codigo, onFechar }: { codigo: CodigoLocal; onFechar: () => void }) {
  const d = useDados()
  const c = d.contagens.find((x) => x.local === codigo)
  const gestao = d.poderes.gestao
  // Contagem de inventário é só da gestão do almoxarifado; os outros cargos consultam.
  const podeContar = gestao
  const aberta = c?.situacao === 'aberta'
  const editavel = aberta && podeContar
  const [edicao, setEdicao] = useState<Record<string, string>>({})
  const [extras, setExtras] = useState<MaterialEscolhido[]>([])
  const [busca, setBusca] = useState('')
  const [motivo, setMotivo] = useState('')
  const [observacao, setObservacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)

  // Linhas: o que o local tem no sistema, o que já foi contado e o que a pessoa acrescentou.
  const linhas = useMemo(() => {
    const porId = new Map<string, MaterialEscolhido & { sistema: number; contado: number | null }>()
    for (const l of d.estoques[codigo] ?? []) if (l.materialId) porId.set(l.materialId, { materialId: l.materialId, codigo: l.codigo, material: l.material, unidade: l.unidade, sistema: l.saldo, contado: null })
    for (const i of c?.itens ?? []) porId.set(i.materialId, { ...(porId.get(i.materialId) ?? { ...i, sistema: 0 }), contado: i.qtd })
    for (const m of extras) if (!porId.has(m.materialId)) porId.set(m.materialId, { ...m, sistema: 0, contado: null })
    return [...porId.values()].sort((a, b) => a.material.localeCompare(b.material, 'pt-BR'))
  }, [d.estoques, codigo, c, extras])
  const termo = busca.trim().toLowerCase()
  const visiveis = linhas.filter((l) => !termo || `${l.material} ${l.codigo}`.toLowerCase().includes(termo))
  const contados = linhas.filter((l) => (edicao[l.materialId] !== undefined ? edicao[l.materialId].trim() !== '' : l.contado !== null)).length

  async function executar(acao: () => Promise<void>, mensagem: string) {
    setGravando(true)
    setErro(null)
    setOk(null)
    try {
      await acao()
      setOk(mensagem)
    } catch (e) {
      setErro(mensagemErro(e))
    } finally {
      setGravando(false)
    }
  }

  /** Grava o que mudou na tela; quantidade apagada tira o material da contagem. */
  async function gravarEdicao() {
    if (!c) return
    const mudou = linhas.filter((l) => edicao[l.materialId] !== undefined)
    const itens = mudou.map((l) => ({ materialId: l.materialId, qtd: qtdDe(edicao[l.materialId]) }))
    const ruim = itens.find((i) => i.qtd !== null && (Number.isNaN(i.qtd) || i.qtd < 0))
    if (ruim) throw new Error(`Quantidade inválida em ${linhas.find((l) => l.materialId === ruim.materialId)?.material}.`)
    const valer = itens.filter((i) => i.qtd !== null || linhas.find((l) => l.materialId === i.materialId)?.contado !== null)
    if (valer.length) await d.salvarContagem(c.id, valer)
    setEdicao({})
  }

  const selo = c ? <span className={`selo ${c.situacao === 'enviada' ? 'atencao' : 'transito'}`}>{c.situacao === 'enviada' ? 'Aguardando aprovação' : 'Em contagem'}</span> : undefined

  return (
    <>
      <Cab icone="documento" titulo={c ? `Contagem ${c.codigo}` : 'Contagem de inventário'} subtitulo={`${nomeLocal(codigo)}${c ? ` · aberta em ${c.aberta}` : ''}`} selo={selo} onFechar={onFechar} />
      <div className="janela-corpo">
        {!c && (
          <div className="pilha">
            {gestao ? (
              <>
                <p className="nota-v2">Abra a contagem para a base lançar o que contou. Depois de enviada, você aprova e o saldo do local passa a ser o contado.</p>
                <label className="campo-bloco">
                  <span>Observação (opcional)</span>
                  <input className="campo-texto" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: contagem mensal de outubro" />
                </label>
                <button type="button" className="botao-v2 largura-auto" disabled={gravando} onClick={() => void executar(() => d.abrirContagem(codigo, observacao), 'Contagem aberta.')}>
                  Abrir contagem de {nomeLocal(codigo)}
                </button>
              </>
            ) : (
              <p className="vazio-v2">Nenhuma contagem aberta em {nomeLocal(codigo)}. A gestão do almoxarifado abre a contagem.</p>
            )}
          </div>
        )}
        {c && (
          <>
            <div className="blocos-numero">
              <Bloco rotulo="materiais no local">
                <Contador valor={linhas.length} />
              </Bloco>
              <Bloco rotulo="contados">
                <Contador valor={contados} />
              </Bloco>
            </div>
            {c.observacao && <p className="nota-v2">Observação: {c.observacao}</p>}
            {aberta && c.motivoDevolucao && <p className="erro-v2">Devolvida para recontagem: {c.motivoDevolucao}</p>}
            {c.situacao === 'enviada' && <p className="nota-v2">Contagem enviada. A gestão aprova ou devolve para recontagem.</p>}
            <div className="barra-filtros">
              <Busca valor={busca} onMudar={setBusca} placeholder="Filtrar material ou código" rotulo="Filtrar a contagem" />
              {editavel && <BuscaMaterial rotulo="Adicionar material à contagem" ignorar={new Set(linhas.map((l) => l.materialId))} onEscolher={(m) => setExtras((x) => [...x, m])} />}
            </div>
            <div className="tabela-detalhe inventario-contagem" role="table" aria-label="Materiais da contagem">
              <div className="linha-detalhe cab" role="row">
                <span role="columnheader">Material</span>
                <span role="columnheader" className="num">No sistema</span>
                <span role="columnheader">Contado</span>
                <span role="columnheader" className="num">Diferença</span>
              </div>
              {visiveis.map((l) => {
                const texto = edicao[l.materialId] ?? (l.contado === null ? '' : String(l.contado).replace('.', ','))
                const q = qtdDe(texto)
                const dif = q === null || Number.isNaN(q) ? null : q - l.sistema
                return (
                  <div key={l.materialId} className="linha-detalhe" role="row">
                    <span role="cell" className="celula-material">
                      <strong>{l.material}</strong>
                      <span className="mono sec">{l.codigo}</span>
                    </span>
                    <span role="cell" className="num sec">
                      {l.sistema.toLocaleString('pt-BR')} {l.unidade}
                    </span>
                    <span role="cell" className="celula-qtd">
                      {editavel ? (
                        <input inputMode="decimal" value={texto} aria-label={`Quantidade contada de ${l.material}`} onChange={(e) => setEdicao((x) => ({ ...x, [l.materialId]: e.target.value }))} />
                      ) : (
                        <strong>{l.contado === null ? '—' : l.contado.toLocaleString('pt-BR')}</strong>
                      )}
                    </span>
                    <span role="cell" className={`num${dif ? ' texto-alerta' : ''}`}>
                      {dif === null ? <span className="sec">—</span> : dif === 0 ? 'Confere' : `${dif > 0 ? '+' : '−'}${Math.abs(dif).toLocaleString('pt-BR')}`}
                    </span>
                  </div>
                )
              })}
              {linhas.length === 0 && <p className="vazio-v2">Nenhum material no local. Adicione o que foi contado.</p>}
            </div>
            <MensagemErro erro={erro} />
            {ok && (
              <p className="ok-v2" role="status">
                {ok}
              </p>
            )}
            <div className="janela-acoes">
              {editavel && (
                <>
                  <button type="button" className="botao-v2 claro" disabled={gravando} onClick={() => void executar(gravarEdicao, 'Contagem salva.')}>
                    Salvar contagem
                  </button>
                  <button
                    type="button"
                    className="botao-v2"
                    disabled={gravando}
                    onClick={() =>
                      void executar(async () => {
                        await gravarEdicao()
                        await d.enviarContagem(c.id)
                      }, 'Contagem enviada para aprovação.')
                    }
                  >
                    Enviar para aprovação
                  </button>
                </>
              )}
            </div>
            {gestao && (
              <section className="secao-janela" aria-label="Aprovação da contagem">
                <h3>Gestão do almoxarifado</h3>
                <label className="campo-bloco">
                  <span>Motivo (para devolver ou cancelar)</span>
                  <input className="campo-texto" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: recontar os conectores" />
                </label>
                <div className="janela-acoes">
                  <button
                    type="button"
                    className="botao-v2"
                    disabled={gravando}
                    onClick={() =>
                      void executar(async () => {
                        if (aberta) await gravarEdicao()
                        await d.aprovarContagem(c.id)
                      }, 'Contagem aprovada: o saldo do local passa a ser o contado.')
                    }
                  >
                    Aprovar e ajustar o saldo
                  </button>
                  {c.situacao === 'enviada' && (
                    <button type="button" className="botao-v2 claro" disabled={gravando} onClick={() => void executar(() => d.devolverContagem(c.id, motivo), 'Contagem devolvida para recontagem.')}>
                      Devolver para recontagem
                    </button>
                  )}
                  <button type="button" className="botao-v2 claro" disabled={gravando} onClick={() => void executar(() => d.cancelarContagem(c.id, motivo), 'Contagem cancelada.')}>
                    Cancelar contagem
                  </button>
                </div>
              </section>
            )}
            <HistoricoDocumento id={c.id} titulo="Histórico desta contagem" />
          </>
        )}
        {!c && ok && (
          <p className="ok-v2" role="status">
            {ok}
          </p>
        )}
        {!c && <MensagemErro erro={erro} />}
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Importação da planilha de reservas do SAP: lê, confere no banco e grava.

export function JanelaImportarReservas({ onFechar }: { onFechar: () => void }) {
  const { importarReservas } = useDados()
  const entrada = useRef<HTMLInputElement>(null)
  const [arquivo, setArquivo] = useState<string | null>(null)
  const [linhas, setLinhas] = useState<LinhaReserva[]>([])
  const [errosPlanilha, setErrosPlanilha] = useState<string[]>([])
  const [conferencia, setConferencia] = useState<ResultadoReservas | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [trabalhando, setTrabalhando] = useState(false)

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setArquivo(f.name)
    setConferencia(null)
    setErro(null)
    setTrabalhando(true)
    try {
      const lidas = lerReservas(await lerPlanilha(f))
      setLinhas(lidas.linhas)
      setErrosPlanilha(lidas.erros)
      // Confere no banco sem gravar: materiais, quantidades e o que vai entrar.
      if (lidas.linhas.length) setConferencia(await importarReservas(lidas.linhas, true))
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setTrabalhando(false)
    }
  }

  async function importar() {
    setTrabalhando(true)
    setErro(null)
    try {
      setConferencia(await importarReservas(linhas, false))
    } catch (x) {
      setErro(mensagemErro(x))
    } finally {
      setTrabalhando(false)
    }
  }

  const errosBanco = conferencia?.erros ?? []
  const pronta = !!conferencia && !conferencia.aplicado && errosBanco.length === 0 && errosPlanilha.length === 0
  return (
    <>
      <Cab icone="carteira" titulo="Importar reservas CEMIG" subtitulo="Planilha de reservas exportada do SAP. Cada importação atualiza o autorizado e o retirado." onFechar={onFechar} />
      <div className="janela-corpo">
        <p className="nota-v2">Colunas usadas: Reserva, Material, Qtd. necessária (obrigatórias), Qtd. retirada, Texto breve, UMR, Data da necessidade e Centro. Material fora do catálogo entra se a linha tiver descrição e unidade.</p>
        <input ref={entrada} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => void escolher(e)} aria-label="Planilha de reservas" />
        <button type="button" className="botao-v2 claro largura-auto" disabled={trabalhando} onClick={() => entrada.current?.click()}>
          <span className="botao-v2-texto">
            <Icone nome="documento" /> {arquivo ? `Trocar planilha (${arquivo})` : 'Escolher planilha'}
          </span>
        </button>
        {trabalhando && <p className="nota-v2">Lendo e conferindo…</p>}
        {[...errosPlanilha, ...errosBanco.map((x) => `Linha ${x.linha}: ${x.mensagem}`)].length > 0 && (
          <ul className="erro-v2 lista-erros" role="alert">
            {[...errosPlanilha, ...errosBanco.map((x) => `Linha ${x.linha}: ${x.mensagem}`)].map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        {conferencia && (
          <div className="blocos-numero">
            <Bloco rotulo="reservas">
              <Contador valor={conferencia.reservas} />
            </Bloco>
            <Bloco rotulo="reservas novas">
              <Contador valor={conferencia.reservas_novas} />
            </Bloco>
            <Bloco rotulo="itens">
              <Contador valor={conferencia.itens} />
            </Bloco>
            <Bloco rotulo="materiais novos no catálogo">
              <Contador valor={conferencia.materiais_novos} />
            </Bloco>
          </div>
        )}
        <MensagemErro erro={erro} />
        {conferencia?.aplicado ? (
          <p className="ok-v2" role="status">
            Reservas importadas.
          </p>
        ) : (
          <button type="button" className="botao-v2 largura-auto" disabled={!pronta || trabalhando} onClick={() => void importar()}>
            Importar {conferencia ? `${conferencia.itens} itens` : ''}
          </button>
        )}
      </div>
    </>
  )
}
