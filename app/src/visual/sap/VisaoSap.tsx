/**
 * Visão no estilo SAP GUI clássico: barra de ferramentas, menu lateral e tabela densa.
 * Só muda o jeito de olhar: os dados, as regras de cargo e as janelas são os da panorâmica.
 */
import { useEffect, useRef, useState } from 'react'
import { baixar } from '../../lib/baixar'
import { hojeISO } from '../../lib/formato'
import { useDados } from '../DadosArmazem'
import type { DocumentoGuia } from '../Guia'
import { filaDoCargo } from '../modelo'
import { Icone } from '../Paineis'
import { GradeAlv } from './GradeAlv'
import { filtrar, filtrarColunas, ordenar, paraCsv, proximaOrdem, valoresDaColuna, type Coluna, type Filtros, type Ordem } from './grade'
import './sap.css'
import './janelas.css'
import { montarTela, type Alvo, type Linha } from './telas'
import { transacoesDoCargo, type CodigoTransacao } from './transacoes'

type Props = {
  transacao: CodigoTransacao
  onTransacao: (c: CodigoTransacao) => void
  onExibir: (a: Alvo) => void
  onGuia: (d: DocumentoGuia) => void
  /** Há janela, gaveta ou guia aberta: nada aqui troca o que está aberto. */
  bloqueado: boolean
  rotuloPerfil: string
}

type Estado = { codigo: CodigoTransacao; aviso: string; busca: string; opcao: string | null; ordem: Ordem; marcada: string | null; filtros: Filtros }
const inicial = (codigo: CodigoTransacao, aviso = 'Pronto.'): Estado => ({ codigo, aviso, busca: '', opcao: null, ordem: null, marcada: null, filtros: {} })

export function VisaoSap({ transacao, onTransacao, onExibir, onGuia, bloqueado, rotuloPerfil }: Props) {
  const dados = useDados()
  const permitidas = transacoesDoCargo(dados.poderes)
  const codigo = (permitidas.find((t) => t.codigo === transacao) ?? permitidas[0]).codigo
  const [guardado, setGuardado] = useState(() => inicial(codigo))
  // Trocar de transação (aqui ou por fora) começa do zero.
  const estado = guardado.codigo === codigo ? guardado : inicial(codigo)
  const mudar = (parte: Partial<Estado>) => setGuardado((g) => ({ ...(g.codigo === codigo ? g : inicial(codigo)), ...parte }))
  const [hoje] = useState(() => new Date().toLocaleDateString('pt-BR'))
  const podeRetirar = dados.poderes.opera211 || dados.poderes.bases.length > 0
  // Mesma contagem do sino do topo.
  const pendentes = filaDoCargo(dados.solicitacoes, dados.poderes).length

  const tela = montarTela(codigo, estado.opcao, dados)
  const buscadas = filtrar(tela.linhas, estado.busca)
  const visiveis = ordenar(filtrarColunas(buscadas, estado.filtros), tela.colunas, estado.ordem)
  const filtrando = Object.values(estado.filtros).some((m) => m.length)
  // Como no Excel: cada coluna oferece o que as outras deixaram, e nunca esconde o que já está marcado nela.
  const valores = (c: Coluna) => {
    const sobra = valoresDaColuna(filtrarColunas(buscadas, { ...estado.filtros, [c.id]: [] }), c)
    return [...sobra, ...(estado.filtros[c.id] ?? []).filter((v) => !sobra.includes(v))]
  }
  // Só vale a marcação de uma linha que está na tela.
  const marcada = visiveis.find((l) => l.id === estado.marcada)

  const abrir = (destino: CodigoTransacao) => {
    setGuardado(inicial(destino))
    onTransacao(destino)
  }

  const exibir = (linha: Linha | undefined) => {
    if (bloqueado) return
    if (!linha) return mudar({ aviso: 'Marque uma linha primeiro.' })
    if (!linha.exibir) return mudar({ marcada: linha.id, aviso: 'Este registro não tem documento para exibir.' })
    onExibir(linha.exibir)
  }

  const atualizar = async () => {
    // Reler por cima de uma gravação faz ela parecer que falhou, e a pessoa grava de novo.
    if (bloqueado || dados.carregando) return
    mudar({})
    // Se a leitura falhar, o erro aparece na barra no lugar da confirmação.
    const lido = await dados.recarregar()
    if (lido) setGuardado((g) => ({ ...g, aviso: 'Lista atualizada.' }))
  }

  const nomeDoArquivo = permitidas.find((t) => t.codigo === codigo)!.aba
  const excel = () => baixar(`warefly-${nomeDoArquivo}-${hojeISO()}.csv`, paraCsv(tela.colunas, visiveis))

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault()
        exibir(marcada)
      }
      if (e.key === 'F8') {
        e.preventDefault()
        // Tecla presa não dispara várias leituras.
        if (!e.repeat) void atualizar()
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  // Ao fechar o que foi exibido, o teclado continua da linha marcada.
  const raiz = useRef<HTMLDivElement>(null)
  const estavaBloqueado = useRef(bloqueado)
  useEffect(() => {
    if (estavaBloqueado.current && !bloqueado && !raiz.current?.contains(document.activeElement)) {
      raiz.current?.querySelector<HTMLElement>('tbody tr[aria-selected="true"]')?.focus()
    }
    estavaBloqueado.current = bloqueado
  }, [bloqueado])

  const carregando = dados.carregando && !tela.linhas.length
  const semLinhas = tela.linhas.length
    ? 'Nada encontrado nessa busca ou filtro.'
    : dados.erro
      ? 'Não foi possível carregar o almoxarifado.'
      : tela.vazio
  return (
    <div className="sap" ref={raiz}>
      <div className="sap-ferramentas">
        {podeRetirar && (
          <button
            type="button"
            className="sap-novo"
            onClick={() => {
              if (!bloqueado) onExibir({ janela: { tipo: 'novaRetirada' } })
            }}
          >
            <span className="sap-mais">
              <Icone nome="mais" />
            </span>
            Nova retirada
          </button>
        )}
        <button type="button" title="F8" onClick={() => void atualizar()}>
          Atualizar <kbd aria-hidden="true">F8</kbd>
        </button>
        <button type="button" title="F2" onClick={() => exibir(marcada)}>
          Exibir <kbd aria-hidden="true">F2</kbd>
        </button>
        <button
          type="button"
          disabled={!marcada?.guia}
          onClick={() => {
            if (!bloqueado && marcada?.guia) onGuia(marcada.guia)
          }}
        >
          Imprimir
        </button>
        <button type="button" disabled={!visiveis.length} onClick={excel}>
          Excel
        </button>
      </div>

      <div className="sap-corpo">
        <nav className="sap-menu" aria-label="Telas">
          {permitidas.map((t) => {
            const avisar = t.aba === 'solicitacoes' && pendentes > 0
            return (
              <button
                key={t.codigo}
                type="button"
                aria-current={t.codigo === codigo ? 'page' : undefined}
                title={avisar ? `${pendentes} ${pendentes === 1 ? 'solicitação pendente' : 'solicitações pendentes'}` : undefined}
                onClick={() => abrir(t.codigo)}
              >
                {t.nome}
                {avisar && (
                  <span className="contador" aria-hidden="true">
                    {pendentes}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <main className="sap-main">
          <h1>{tela.titulo}</h1>
          <div className="sap-filtros">
            <label htmlFor="sap-busca">Buscar</label>
            <input id="sap-busca" type="search" value={estado.busca} onChange={(e) => mudar({ busca: e.target.value })} />
            {tela.opcoes.length > 0 && (
              <>
                <label htmlFor="sap-opcao">{tela.rotuloOpcao}</label>
                <select id="sap-opcao" value={tela.opcao} onChange={(e) => mudar({ opcao: e.target.value, marcada: null, filtros: {} })}>
                  {tela.opcoes.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.rotulo}
                    </option>
                  ))}
                </select>
              </>
            )}
            {filtrando && (
              <button type="button" onClick={() => mudar({ filtros: {} })}>
                Limpar filtros
              </button>
            )}
            <span className="sap-contagem">
              {visiveis.length} {visiveis.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>
          {tela.acoes.length > 0 && (
            <div className="sap-acoes">
              {tela.acoes.map((a) => (
                <button
                  key={a.rotulo}
                  type="button"
                  onClick={() => {
                    if (!bloqueado) onExibir(a.alvo)
                  }}
                >
                  {a.rotulo}
                </button>
              ))}
            </div>
          )}
          <div className="sap-grade">
            <GradeAlv
              rotulo={tela.titulo}
              colunas={tela.colunas}
              linhas={visiveis}
              ordem={estado.ordem}
              onOrdenar={(coluna) => mudar({ ordem: proximaOrdem(estado.ordem, coluna) })}
              filtros={estado.filtros}
              valores={valores}
              onFiltrar={(coluna, m) => mudar({ filtros: { ...estado.filtros, [coluna]: m } })}
              marcada={marcada?.id ?? null}
              onMarcar={(id) => mudar({ marcada: id })}
              onExibir={exibir}
            />
            {!visiveis.length && !carregando && <p className="sap-vazio">{semLinhas}</p>}
          </div>
        </main>
      </div>

      <div className="sap-barra" role="status">
        <span>{carregando ? 'Carregando o almoxarifado…' : estado.aviso}</span>
        {dados.erro && <span className="sap-erro">Falha ao atualizar: {dados.erro}</span>}
        <span className="sap-info">
          {rotuloPerfil} · {hoje}
        </span>
      </div>
    </div>
  )
}
