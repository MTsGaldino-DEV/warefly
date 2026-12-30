import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSessao } from '../auth/SessaoContext'
import { ROTA_ADMIN } from '../lib/admin'
import { Simbolo } from '../components/ui'
import './armazem.css'
import { DadosArmazemProvider, useDados, type Analise, type NovaRetirada, type NovoDespacho } from './DadosArmazem'
import { JanelaDetalhe } from './Detalhes'
import { GuiaImpressao, type DocumentoGuia } from './Guia'
import { Mapa } from './Mapa'
import { PilulaVisao } from './PilulaVisao'
import { menuDoCargo, tituloPendentes, type AbaMenu } from './menu'
import { filaDoCargo, indicadores, seriesIndicadores, type CodigoBase, type Despacho, type Solicitacao } from './modelo'
import { CartoesGraficos, CartoesSupervisor, Gaveta, Icone, Indicadores, PainelSaida, PopoverDespacho, type ConteudoGaveta, type ConteudoJanela } from './Paineis'
import type { Alvo } from './sap/telas'
import type { CodigoTransacao } from './sap/transacoes'
import { VisaoSap } from './sap/VisaoSap'
import { useVisao, type Visao } from './visao'

/** Aba do menu que fica marcada para cada conteúdo da gaveta. */
function abaDe(c: ConteudoGaveta | null): AbaMenu | null {
  if (!c) return null
  if (c.tipo === 'local') return 'estoque'
  if (c.tipo === 'reserva') return 'reservas'
  return c.tipo
}

const idDocumento = (d: DocumentoGuia) => (d.tipo === 'despacho' ? d.despacho.id : d.retirada.id)

/**
 * Início no modo foco visual, ligado ao Supabase.
 * Menus abrem numa gaveta de vidro por cima do mapa; o que precisa de mais espaço abre numa janela grande no centro.
 * A visão SAP troca o mapa e os painéis por menu de transações e tabelas; gaveta, janela e guia são as mesmas.
 */
export function Armazem() {
  return (
    <DadosArmazemProvider>
      <Inicio />
    </DadosArmazemProvider>
  )
}

function Inicio() {
  const { perfil, rotuloPerfil, sair, ehAdmin, ehGestora } = useSessao()
  const dados = useDados()
  const { despachos, retiradas, equipes, solicitacoes, divergencias, grupos, poderes } = dados
  const menu = menuDoCargo(poderes)
  const navegar = useNavigate()
  const [gaveta, setGaveta] = useState<ConteudoGaveta | null>(null)
  // Sub-base aberta no mapa (mostra as equipes com origem nela); null = mapa geral.
  const [baseAberta, setBaseAberta] = useState<CodigoBase | null>(null)
  const [janela, setJanela] = useState<ConteudoJanela | null>(null)
  const [popover, setPopover] = useState<{ despacho: Despacho; x: number; y: number } | null>(null)
  const [guia, setGuia] = useState<DocumentoGuia | null>(null)
  const palco = useRef<HTMLDivElement>(null)
  // Quem está logado assina como responsável do almoxarifado na guia e no termo.
  const responsavel = perfil?.nome ?? 'Almoxarifado 211'
  const [contaAberta, setContaAberta] = useState(false)
  const [visao, setVisao] = useVisao()
  // Fica aqui para a visão SAP voltar na mesma transação depois de ir à panorâmica.
  const [transacao, setTransacao] = useState<CodigoTransacao>('ZWF01')

  // O React Compiler memoiza os handlers; nada de useCallback manual aqui.
  const fecharGaveta = () => setGaveta(null)
  const fecharJanela = () => setJanela(null)
  const fecharGuia = () => setGuia(null)
  const fila = filaDoCargo(solicitacoes, poderes)
  const ativos = despachos.filter((d) => d.ativo)
  const aba = abaDe(gaveta)
  const qtdGrupos = grupos.filter((g) => g.id !== 'sem-grupo').length
  const qtdBases = grupos.reduce((t, g) => t + g.bases.length, 0)

  // Gravou: abre a janela do documento e a guia para imprimir e assinar.
  const abrirDespacho = (d: Despacho | undefined) => {
    if (!d) return
    setJanela({ tipo: 'despacho', despacho: d })
    setGuia({ tipo: 'despacho', despacho: d })
  }
  const gerarDespacho = async (s: Solicitacao, analise: Analise) => abrirDespacho(await dados.despacharSolicitacao(s, analise))
  const criarDespacho = async (novo: NovoDespacho) => abrirDespacho(await dados.criarDespacho(novo))
  const criarRetirada = async (nova: NovaRetirada) => {
    const r = await dados.registrarRetirada(nova)
    if (!r) return
    setJanela({ tipo: 'retirada', retirada: r })
    setGuia({ tipo: 'retirada', retirada: r })
  }

  const voltarAoMapa = () => {
    setGaveta(null)
    setBaseAberta(null)
  }

  // Trocar de visão fecha o que é do mapa; janela e guia abertas continuam, com o que foi digitado.
  const trocarVisao = (v: Visao) => {
    if (v === visao) return
    setVisao(v)
    setPopover(null)
    setBaseAberta(null)
    // A gaveta da reserva é o "Exibir" da SAP e tem formulário: fica, como a janela.
    if (gaveta?.tipo !== 'reserva') setGaveta(null)
  }
  const exibirDaSap = (a: Alvo) => {
    if ('janela' in a) setJanela(a.janela)
    else if ('gaveta' in a) setGaveta(a.gaveta)
    else navegar(a.rota)
  }
  // Cada solicitação da fila é uma notificação; o sino leva à lista delas.
  const abrirSolicitacoes = () => {
    if (visao !== 'sap') return setGaveta({ tipo: 'solicitacoes' })
    setGaveta(null)
    setTransacao('ZWF02')
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={visao === 'sap' ? 'armazem modo-sap' : 'armazem'}>
        <header className="armazem-topo">
          <div className="armazem-marca">
            <Simbolo tamanho={visao === 'sap' ? 18 : 30} />
            <div>
              <strong>Warefly</strong>
              <span>Almoxarifado regional</span>
            </div>
          </div>
          {/* Na visão SAP o menu fica ao lado da tabela. */}
          {visao !== 'sap' && (
            <nav className="armazem-menu" aria-label="Menu">
              <button type="button" className="pilula" aria-pressed={aba === null} onClick={fecharGaveta}>
                {aba === null && <motion.span layoutId="pilula-ativa" className="pilula-fundo" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <span>Armazém</span>
              </button>
              {menu.map((m) => {
                const ativo = aba === m.tipo
                const avisar = m.tipo === 'solicitacoes' && fila.length > 0
                return (
                  <button key={m.tipo} type="button" className="pilula" aria-pressed={ativo} title={avisar ? tituloPendentes(fila.length) : undefined} onClick={() => setGaveta({ tipo: m.tipo })}>
                    {ativo && <motion.span layoutId="pilula-ativa" className="pilula-fundo" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                    <span>{m.rotulo}</span>
                    {avisar && (
                      <span className="contador" aria-hidden="true">
                        {fila.length}
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
          )}
          <div className="armazem-acoes">
            <PilulaVisao visao={visao} onTrocar={trocarVisao} />
            {!poderes.ehEquipe && (
              <button
                type="button"
                className="botao-quadrado"
                aria-label={fila.length ? `Notificações: ${fila.length} ${fila.length === 1 ? 'solicitação' : 'solicitações'} na fila` : 'Notificações: nenhuma solicitação na fila'}
                onClick={abrirSolicitacoes}
              >
                <Icone nome="sino" />
                {fila.length > 0 && (
                  <span className="contador" aria-hidden="true">
                    {fila.length}
                  </span>
                )}
              </button>
            )}
            <div className="conta-v2">
              <button type="button" className="botao-quadrado" aria-label="Conta" aria-expanded={contaAberta} onClick={() => setContaAberta(!contaAberta)}>
                <Icone nome="pessoa" />
              </button>
              <AnimatePresence>
                {contaAberta && (
                  <motion.div className="vidro menu-conta" initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }}>
                    <strong>{perfil?.nome}</strong>
                    <span className="sec peq">{rotuloPerfil}</span>
                    {(ehAdmin || ehGestora) && (
                      <button type="button" className="botao-v2 claro" onClick={() => navegar(ROTA_ADMIN)}>
                        Administração
                      </button>
                    )}
                    <button type="button" className="botao-v2 claro" onClick={() => void sair()}>
                      Sair
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {visao !== 'sap' && (
          <section className="armazem-cabecalho">
            <div className="armazem-titulo">
              {/* Voltar só existe dentro de um almoxarifado: leva de volta ao mapa geral. */}
              {baseAberta && (
                <button type="button" className="botao-quadrado" aria-label="Voltar ao mapa geral" title="Voltar ao mapa geral" onClick={voltarAoMapa}>
                  <Icone nome="voltar" />
                </button>
              )}
              <div>
                <h1>Almoxarifado 211</h1>
                <span className="sec">
                  211 Geral em Governador Valadares{qtdBases ? ` · ${qtdBases} sub-bases` : ''}{qtdGrupos ? ` em ${qtdGrupos} ${qtdGrupos === 1 ? 'grupo' : 'grupos'}` : ''}
                </span>
              </div>
            </div>
            {!poderes.ehEquipe && (
              <Indicadores
                lista={indicadores(fila.length, ativos.filter((d) => !d.recebidoPor).length, divergencias.length, seriesIndicadores(solicitacoes, despachos, divergencias)).filter(
                  (k) => poderes.veDivergencias || k.id !== 'divergencias',
                )}
              />
            )}
          </section>
        )}

        <div className="armazem-palco" ref={palco}>
          {visao === 'sap' ? (
            <VisaoSap
              transacao={transacao}
              onTransacao={setTransacao}
              onExibir={exibirDaSap}
              onGuia={setGuia}
              bloqueado={!!(janela || gaveta || guia)}
              rotuloPerfil={rotuloPerfil}
            />
          ) : (
            <>
              {grupos.length > 0 ? (
                <Mapa
                  baseAberta={baseAberta}
                  onAbrirBase={(codigo) => {
                    setPopover(null)
                    setGaveta(null)
                    setBaseAberta(codigo)
                  }}
                  onVoltar={voltarAoMapa}
                  onAbrirEquipe={(id) => setJanela({ tipo: 'resumoEquipe', id })}
                  onAbrirLocal={(codigo) => {
                    setPopover(null)
                    setGaveta({ tipo: 'local', codigo })
                  }}
                  onAbrirDespacho={(despacho, x, y) => setPopover({ despacho, x, y })}
                  onAbrirReserva={() => setGaveta({ tipo: 'reservas' })}
                />
              ) : dados.carregando ? (
                <p className="aviso-palco vidro" role="status">
                  Carregando o almoxarifado…
                </p>
              ) : (
                <p className={`aviso-palco vidro${dados.erro ? ' erro' : ''}`} role={dados.erro ? 'alert' : 'status'}>
                  {dados.erro ? `Não foi possível carregar o almoxarifado. ${dados.erro}` : 'Nenhuma base apareceu para o seu usuário.'}{' '}
                  <button type="button" className="mini-botao" onClick={() => void dados.recarregar()}>
                    Tentar de novo
                  </button>
                </p>
              )}
              {dados.erro && grupos.length > 0 && (
                <p className="aviso-palco vidro erro" role="alert">
                  Falha ao atualizar: {dados.erro}{' '}
                  <button type="button" className="mini-botao" onClick={() => void dados.recarregar()}>
                    Tentar de novo
                  </button>
                </p>
              )}
              {!poderes.ehEquipe && (
                <>
                  <PainelSaida despachos={ativos} retiradas={retiradas} equipes={equipes} filaSolicitacoes={fila.length} onAbrir={setJanela} onGuia={setGuia} onSolicitacoes={() => setGaveta({ tipo: 'solicitacoes' })} />
                  {poderes.gestao || poderes.opera211 ? <CartoesGraficos /> : <CartoesSupervisor />}
                </>
              )}
              <AnimatePresence>
                {popover && (
                  <PopoverDespacho
                    key={popover.despacho.id}
                    {...popover}
                    onFechar={() => setPopover(null)}
                    onAbrirDespacho={() => {
                      setJanela({ tipo: 'despacho', despacho: popover.despacho })
                      setPopover(null)
                    }}
                    onVerGuia={() => {
                      setGuia({ tipo: 'despacho', despacho: popover.despacho })
                      setPopover(null)
                    }}
                  />
                )}
              </AnimatePresence>
            </>
          )}
          <Gaveta conteudo={gaveta} onFechar={fecharGaveta} onAbrir={setGaveta} onAmpliar={setJanela} onImprimirGuia={setGuia} solicitacoes={fila} despachos={despachos} retiradas={retiradas} equipes={equipes} />
          <JanelaDetalhe
            conteudo={janela}
            onFechar={fecharJanela}
            onAbrir={setJanela}
            onGuia={setGuia}
            palco={palco}
            despachos={despachos}
            retiradas={retiradas}
            onGerar={gerarDespacho}
            onCriarRetirada={criarRetirada}
            onCriarDespacho={criarDespacho}
            onSalvarEquipe={dados.salvarEquipe}
            equipes={equipes}
            responsavel={responsavel}
          />
        </div>
        <AnimatePresence>{guia && <GuiaImpressao key={idDocumento(guia)} documento={guia} onFechar={fecharGuia} responsavel={responsavel} equipes={equipes} />}</AnimatePresence>
      </div>
    </MotionConfig>
  )
}
