import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSessao } from '../auth/SessaoContext'
import { mensagemErro } from '../lib/erros'
import { novoId } from '../lib/id'
import type { LinhaReserva } from '../lib/reservasPlanilha'
import { carregarTodos, supabase } from '../lib/supabase'
import {
  basesComAlerta,
  COLUNAS_EVENTO,
  comSeriais,
  montarAplicados,
  montarColaboradores,
  montarConsumos,
  montarContagens,
  montarDespachos,
  montarDivergencias,
  montarEquipes,
  montarEstoques,
  montarEventos,
  montarGrupos,
  montarKit,
  montarReservas,
  montarRetiradas,
  montarSolicitacoes,
  type AplicadoLinha,
  type CodigoPorId,
  type ContagemLinha,
  type EquipeLinha,
  type EventoLinha,
  type GrupoLinha,
  type KitLinha,
  type MinimoEquipeLinha,
  type MinimoLocalLinha,
  type PedidoLinha,
  type RemessaLinha,
  type ReservaLinha,
  type SaidaLinha,
  type SeparadoLinha,
  type SerialLinha,
} from './dados'
import {
  BASES,
  coberturaDasBases,
  type Aplicado,
  ehCodigoBase,
  validarAnexo,
  validarFoto,
  type CodigoBase,
  type CodigoLocal,
  type Colaborador,
  type Consumos,
  type Contagem,
  type Despacho,
  type Divergencia,
  type Equipe,
  type Estoques,
  type TipoEquipe,
  type Evento,
  type Grupo,
  type ItemDespacho,
  type KitPorTipo,
  type ItemRetirada,
  type MotivoReducao,
  type Reserva,
  type Retirada,
  type Solicitacao,
} from './modelo'

/** Com portadorId é a retirada no balcão do 211 (spec 4.1): entra direto na base. */
export type NovoDespacho = { base: CodigoBase; solicitacao?: string; solicitacaoId?: string; veiculo: string; itens: ItemDespacho[]; portadorId?: string }
export type Portador = { id: string; nome: string; matricula: string | null }
export type NovaRetirada = { equipe: string; local: CodigoLocal; retiradoPor: string; itens: ItemRetirada[]; observacao?: string }
export type NovaSolicitacao = { base: CodigoBase; itens: { materialId: string; qtd: number }[]; observacao?: string }
/** Decisão da análise de uma solicitação, por código do material. */
export type Analise = { qtds: Record<string, number>; motivos: Record<string, string>; obs: Record<string, string>; obsGeral: string; veiculo?: string }
/** Seriais bipados ou digitados por material, para gravar no documento. */
export type SeriaisDoItem = { materialId: string; seriais: string[] }
/** Uma linha da planilha do TraceOne (fn_seriais_traceone). */
export type LinhaTraceOne = { materialSap: string; material: string; serial: string; matricula: string; recebedor: string; data: string; documento: string; tipo: string; local: string }
/** Resposta da importação de reservas (rpc_importar_reservas). */
export type ResultadoReservas = { aplicado: boolean; reservas: number; reservas_novas: number; itens: number; materiais_novos: number; erros: { linha: number; mensagem: string }[] }

/**
 * O que a pessoa pode fazer na tela. É só para esconder botões: o banco
 * confere tudo de novo em cada RPC.
 */
export type Poderes = {
  /** Separa, despacha e atende retirada no 211 (operador do 211, gestora, admin). */
  opera211: boolean
  /** Aprova a solicitação das bases e define as quantidades (gestora e admin). O operador do 211 só vê as aprovadas. */
  aprova: boolean
  /** Gestora do almoxarifado ou admin: abre, conta e aprova contagem; cadastra equipe. */
  gestao: boolean
  /** Bases que a pessoa opera: faz solicitação e atende retirada nelas. */
  bases: CodigoBase[]
  /** Locais cujo estoque a pessoa consulta (o banco devolve vazio para os outros). */
  locais: CodigoLocal[]
  /** Vê as reservas CEMIG e define a base de origem das equipes. */
  veReservas: boolean
  /** Importa, arquiva e reativa reserva (gestora e admin). O operador do 211 só consulta. */
  importaReservas: boolean
  /** Vê as divergências: o operador de base e a equipe não veem. */
  veDivergencias: boolean
  /** Colaborador de equipe: só consulta o estoque das bases liberadas para a equipe. */
  ehEquipe: boolean
  /** Locais onde é supervisor/responsável: estorna retirada lançada errada. Admin e gestora cobrem tudo. */
  supervisiona: CodigoLocal[]
  /** Administrador: força o recebimento de um despacho sem a base confirmar fisicamente. */
  ehAdmin: boolean
}

export type DadosArmazem = {
  carregando: boolean
  erro: string | null
  grupos: Grupo[]
  estoques: Estoques
  consumos: Consumos
  solicitacoes: Solicitacao[]
  despachos: Despacho[]
  retiradas: Retirada[]
  equipes: Equipe[]
  colaboradores: Colaborador[]
  divergencias: Divergencia[]
  motivos: MotivoReducao[]
  alertas: CodigoLocal[]
  cobertura: { base: CodigoBase; dias: number }[]
  /** Reservas ativas (a carteira); as que saíram do GDIS ficam em reservasArquivadas. */
  reservas: Reserva[]
  reservasArquivadas: Reserva[]
  contagens: Contagem[]
  /** Disponível do 211 por código (físico − separado). */
  disponivel211: Map<string, number>
  /** Bases do grupo em que a pessoa é operadora de base. */
  basesDoOperador: CodigoBase[]
  /** Bases liberadas para a equipe da pessoa (colaborador de equipe). */
  basesDaEquipe: CodigoBase[]
  /** A pessoa supervisiona algum grupo (mesmo sem atribuição em base, como a supervisão das motos). */
  supervisionaGrupo: boolean
  /** O que as equipes aplicaram nos serviços (últimos 90 dias): desconta do carro. */
  aplicados: Aplicado[]
  /** Códigos SAP dos materiais que saem por serial (medidor). */
  serializados: Set<string>
  /** Kit mínimo do carro por tipo de equipe. */
  kit: KitPorTipo
  /** Grupos ativos (inclusive o da moto), para o cadastro de equipe. */
  gruposEquipe: { id: string; nome: string; tipo: TipoEquipe }[]
}

type Contexto = DadosArmazem & {
  poderes: Poderes
  /** Lê tudo de novo. Devolve o que foi lido (null se outra leitura passou na frente). */
  recarregar: () => Promise<DadosArmazem | null>
  criarSolicitacao: (s: NovaSolicitacao) => Promise<Solicitacao | undefined>
  /** Aprova e deixa separado para a base, sem despachar. */
  aprovarSolicitacao: (s: Solicitacao, a: Analise) => Promise<void>
  /** Aprova (se ainda não aprovada) e gera o despacho da solicitação. */
  despacharSolicitacao: (s: Solicitacao, a: Analise, seriais?: SeriaisDoItem[]) => Promise<Despacho | undefined>
  /** O 211 não tem o aprovado: devolve para a gestão reaprovar. */
  devolverSolicitacao: (s: Solicitacao, motivo: string) => Promise<void>
  cancelarSolicitacao: (s: Solicitacao, motivo: string) => Promise<void>
  criarDespacho: (d: NovoDespacho) => Promise<Despacho | undefined>
  /** Supervisor e operador de base que podem levar material do balcão do 211 para a base. */
  portadoresDe: (base: CodigoBase) => Promise<Portador[]>
  /** Admin confirma o despacho como recebido/conferido 100%, sem a base confirmar fisicamente. */
  forcarRecebimentoDespacho: (d: Despacho) => Promise<void>
  registrarRetirada: (r: NovaRetirada) => Promise<Retirada | undefined>
  /** Retirada lançada errada: supervisor/gestão/admin estornam (o saldo volta; quem estornou relança a certa). */
  cancelarRetirada: (r: Retirada, motivo: string) => Promise<void>
  /** Grava (ou completa) os seriais de uma retirada ou de um despacho. */
  registrarSeriais: (tipo: 'saida' | 'remessa', id: string, itens: SeriaisDoItem[]) => Promise<void>
  /** Lança à mão o que a equipe aplicou (enquanto a automação do GDIS não traz). */
  lancarAplicado: (equipeId: string, itens: { materialId: string; qtd: number }[], data: string, observacao?: string) => Promise<void>
  /** Seriais que saíram no período, no formato da planilha do TraceOne. */
  seriaisTraceOne: (de: string, ate: string) => Promise<LinhaTraceOne[]>
  anexarGuia: (tipo: 'remessa' | 'saida', id: string, arquivo: File) => Promise<void>
  linkDaGuia: (caminho: string) => Promise<string>
  definirOrigem: (equipeId: string, local: CodigoLocal | null) => Promise<void>
  /** Cadastro e edição de equipe pela tela nova (gestora e admin). */
  salvarEquipe: (e: Equipe) => Promise<void>
  abrirContagem: (local: CodigoLocal, observacao?: string) => Promise<void>
  salvarContagem: (id: string, itens: { materialId: string; qtd: number | null }[]) => Promise<void>
  enviarContagem: (id: string) => Promise<void>
  aprovarContagem: (id: string) => Promise<void>
  devolverContagem: (id: string, motivo: string) => Promise<void>
  cancelarContagem: (id: string, motivo: string) => Promise<void>
  importarReservas: (linhas: LinhaReserva[], simular: boolean) => Promise<ResultadoReservas>
  arquivarReserva: (numero: string, motivo: string) => Promise<void>
  reativarReserva: (numero: string) => Promise<void>
  anexarFotoDespacho: (despachoId: string, arquivo: File) => Promise<void>
  /** Links temporários das fotos do despacho, na ordem dos caminhos. */
  linksDasFotos: (caminhos: string[]) => Promise<string[]>
  /** Histórico de um documento: os eventos dele e os que apontam para ele. */
  historicoDe: (id: string) => Promise<Evento[]>
  /** Inventários de um local (contagens e ajustes), do mais recente ao mais antigo. */
  inventariosDe: (local: CodigoLocal) => Promise<Evento[]>
}

const VAZIO: DadosArmazem = {
  carregando: true,
  erro: null,
  grupos: [],
  estoques: {},
  consumos: {},
  solicitacoes: [],
  despachos: [],
  retiradas: [],
  equipes: [],
  colaboradores: [],
  divergencias: [],
  motivos: [],
  alertas: [],
  cobertura: [],
  reservas: [],
  reservasArquivadas: [],
  contagens: [],
  disponivel211: new Map(),
  basesDoOperador: [],
  basesDaEquipe: [],
  supervisionaGrupo: false,
  aplicados: [],
  serializados: new Set(),
  gruposEquipe: [],
  kit: { Moto: [], 'Moto/Multifuncional': [] },
}

/** Janela do histórico que o Início carrega: o que está aberto mais os últimos 90 dias. */
const DIAS_HISTORICO = 90
/** Sem resposta do banco nesse tempo, o Início avisa e deixa tentar de novo. */
// eslint-disable-next-line react-refresh/only-export-components
export const LIMITE_ESPERA_MS = 15_000
const DEMOROU = 'O servidor está demorando para responder. Verifique a internet e tente de novo.'
const MATERIAL = 'materiais(codigo_sap, descricao, unidade)'
const GUIA = 'guias_assinadas(caminho, formato, anexado_em, anexado_por)'

const Ctx = createContext<Contexto | null>(null)

function diasAtras(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}
const isoData = (d: Date) => d.toISOString().slice(0, 10)

/** Itens com serial (medidor) de uma saída montada na tela. */
const seriaisDosItens = (itens: { materialId?: string; seriais?: string[] }[]): SeriaisDoItem[] =>
  itens.filter((i) => i.materialId && i.seriais?.length).map((i) => ({ materialId: i.materialId as string, seriais: i.seriais as string[] }))

/** Erro de uma chamada ao Supabase vira exceção; o dado volta. */
async function rpc<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw error
  return data
}

export function DadosArmazemProvider({ children }: { children: ReactNode }) {
  const { almoxarifados, atribuicoes, perfil, ehAdmin, ehGestora } = useSessao()
  const [dados, setDados] = useState<DadosArmazem>(VAZIO)
  const versao = useRef(0)

  const idPorCodigo = useMemo(() => new Map(almoxarifados.map((a) => [a.codigo, a.id])), [almoxarifados])
  const codigoDe: CodigoPorId = useMemo(() => new Map(almoxarifados.map((a) => [a.id, a.codigo])), [almoxarifados])
  const id211 = idPorCodigo.get('211')
  const meuId = perfil?.id

  const recarregar = useCallback(async (): Promise<DadosArmazem | null> => {
    if (!id211) return null
    const minha = ++versao.current
    setDados((d) => ({ ...d, carregando: true, erro: null }))
    // Só avisa: a leitura continua. Se a resposta atrasada chegar, ela preenche a tela; e quem
    // acabou de gravar segue esperando, senão o formulário voltaria como se não tivesse gravado.
    const limite = setTimeout(() => {
      if (minha === versao.current) setDados((d) => ({ ...d, carregando: false, erro: DEMOROU }))
    }, LIMITE_ESPERA_MS)
    try {
      const desde = isoData(diasAtras(DIAS_HISTORICO))
      const [grupos, saldos, consumoRes, disponivelRes, separadoRes, pedidos, remessas, saidas, equipes, colaboradores, divergencias, motivos, usuarios, reservas, contagens, kit, minimosEquipe, minimosLocal, aplicados, seriais, serializados, minhaEquipe] = await Promise.all([
        supabase.from('grupos').select('id, nome, tipo_equipe, ativo, supervisor_id, operador_base_id, grupo_locais(almox_id)'),
        carregarTodos((de, ate) => supabase.from('v_saldo').select('almox_codigo, material_id, codigo_sap, descricao, unidade, saldo').order('almox_codigo').order('codigo_sap').range(de, ate)),
        supabase.rpc('fn_consumo', { p_de: desde, p_ate: isoData(new Date()) }),
        // Equipe e quem não opera nada recebem 42501: o disponível do 211 fica desconhecido (zero).
        supabase.rpc('fn_disponivel_211'),
        // Só quem aprova vê para quem está separado.
        supabase.rpc('fn_separado_211'),
        supabase
          .from('pedidos')
          .select(`id, numero, codigo, status, solicitante_id, criado_em, solicitado_em, observacao, devolvido_em, devolvido_por, motivo_devolucao, pedido_itens(material_id, qtd_solicitada, qtd_aprovada, motivo_corte, ${MATERIAL}), remessas(numero, codigo)`)
          .eq('atendente_id', id211)
          .or(`status.in.(solicitado,aprovado),criado_em.gte.${desde}`)
          .neq('status', 'rascunho')
          .neq('status', 'cancelado'),
        supabase
          .from('remessas')
          .select(`id, numero, codigo, status, destino_id, enviado_em, enviado_por, data_recebimento, conferido_por_nome, recebido_registrado_em, veiculo, observacao, pedidos(numero, codigo), remessa_itens(material_id, qtd_enviada, qtd_recebida, ${MATERIAL}), ${GUIA}, remessa_fotos(caminho, enviada_em, enviada_por), portador_id`)
          .eq('origem_id', id211)
          .or(`status.in.(em_transito,com_divergencia),enviado_em.gte.${desde}`),
        supabase
          .from('saidas')
          .select(`id, numero, codigo, almox_id, registrado_em, registrado_por, equipe_id, retirado_por_nome, retirado_por_matricula, observacao, cancelado_em, cancelado_por, motivo_cancelamento, saida_itens(material_id, quantidade, ${MATERIAL}), ${GUIA}`)
          .not('equipe_id', 'is', null)
          .gte('registrado_em', desde),
        supabase.from('equipes').select('id, nome, frota, grupo_id, origem_id, codigo_zeus, equipe_locais(almox_id)').eq('ativa', true),
        supabase.from('v_colaboradores').select('id, nome, matricula, matricula_cemig, equipe_id, ativo'),
        supabase.from('v_divergencias_abertas').select('remessa_item_id, remessa_numero, remessa_codigo, destino_codigo, descricao, unidade, motivo_divergencia, diferenca, qtd_em_aberto, dias_em_aberto'),
        supabase.from('motivos_reducao').select('descricao, exige_texto, uso').eq('ativo', true).order('ordem'),
        supabase.from('v_usuarios').select('id, nome'),
        // Reservas: o RLS devolve vazio para quem não vê.
        supabase.from('reservas').select(`id, numero, data_reserva, importada_em, atualizada_em, arquivada_em, arquivada_por, motivo_arquivamento, reserva_itens(qtd_autorizada, qtd_retirada, ${MATERIAL})`),
        supabase.from('contagens').select(`id, codigo, almox_id, status, aberta_em, observacao, motivo_devolucao, contagem_itens(material_id, qtd_contada, ${MATERIAL})`).in('status', ['aberta', 'enviada']),
        supabase.from('kit_minimo').select(`tipo, qtd, ${MATERIAL}`),
        supabase.from('equipe_minimos').select(`equipe_id, qtd, ${MATERIAL}`),
        supabase.from('minimos_local').select(`almox_id, material_id, qtd, ${MATERIAL}`),
        supabase.from('consumos_equipe').select(`equipe_id, quantidade, data_servico, origem, ${MATERIAL}`).gte('data_servico', desde),
        supabase.from('seriais_movimentados').select('serial, material_id, saida_id, remessa_id').gte('registrado_em', desde),
        supabase.from('materiais').select('codigo_sap').eq('serializado', true),
        supabase.rpc('fn_bases_da_minha_equipe'),
      ])
      for (const r of [grupos, consumoRes, pedidos, remessas, saidas, equipes, colaboradores, divergencias, motivos, usuarios, reservas, contagens, kit, minimosEquipe, minimosLocal, aplicados, seriais, serializados, minhaEquipe]) if (r.error) throw r.error
      if (minha !== versao.current) return null

      const nomes = new Map((usuarios.data ?? []).map((u) => [u.id ?? '', u.nome ?? '']))
      const linhasGrupo = (grupos.data ?? []) as GrupoLinha[]
      const linhasEquipe = (equipes.data ?? []) as EquipeLinha[]
      const linhasColab = colaboradores.data ?? []
      const estoques = montarEstoques(saldos, (minimosLocal.data ?? []) as unknown as MinimoLocalLinha[], codigoDe)
      const consumos = montarConsumos((consumoRes.data ?? []).map((c) => ({ almox_codigo: c.almox_codigo, codigo_sap: c.codigo_sap, quantidade: Number(c.quantidade) })))
      const disponivel = new Map((disponivelRes.error ? [] : (disponivelRes.data ?? [])).map((d) => [d.codigo_sap, Number(d.disponivel)]))
      const separados = (separadoRes.error ? [] : (separadoRes.data ?? [])) as SeparadoLinha[]
      const listaDivergencias = montarDivergencias(divergencias.data ?? [])
      const todasReservas = montarReservas((reservas.data ?? []) as unknown as ReservaLinha[], new Date(), nomes)
      const basesDoOperador = linhasGrupo
        .filter((g) => meuId && g.operador_base_id === meuId)
        .flatMap((g) => g.grupo_locais.map((l) => codigoDe.get(l.almox_id) ?? ''))
        .filter(ehCodigoBase)
      const basesDaEquipe = ((minhaEquipe.data ?? []) as unknown as string[]).map((id) => codigoDe.get(id) ?? '').filter(ehCodigoBase)
      const linhasSerial = (seriais.data ?? []) as SerialLinha[]

      const novos: DadosArmazem = {
        carregando: false,
        erro: null,
        grupos: montarGrupos(linhasGrupo, codigoDe),
        estoques,
        consumos,
        solicitacoes: montarSolicitacoes((pedidos.data ?? []) as unknown as PedidoLinha[], codigoDe, disponivel, estoques, consumos, separados, nomes),
        despachos: comSeriais(montarDespachos((remessas.data ?? []) as unknown as RemessaLinha[], codigoDe, nomes), linhasSerial, 'remessa_id'),
        retiradas: comSeriais(montarRetiradas((saidas.data ?? []) as unknown as SaidaLinha[], codigoDe, nomes), linhasSerial, 'saida_id'),
        equipes: montarEquipes(linhasEquipe, linhasGrupo, linhasColab, codigoDe, (minimosEquipe.data ?? []) as unknown as MinimoEquipeLinha[]),
        kit: montarKit((kit.data ?? []) as unknown as KitLinha[]),
        colaboradores: montarColaboradores(linhasColab, linhasEquipe, linhasGrupo),
        divergencias: listaDivergencias,
        motivos: (motivos.data ?? []).map((m) => ({ descricao: m.descricao, exigeTexto: m.exige_texto, uso: m.uso === 'cancelamento' ? 'cancelamento' : 'reducao' })),
        alertas: basesComAlerta(listaDivergencias),
        cobertura: coberturaDasBases(estoques, consumos),
        reservas: todasReservas.filter((r) => !r.arquivada),
        reservasArquivadas: todasReservas.filter((r) => r.arquivada),
        contagens: montarContagens((contagens.data ?? []) as unknown as ContagemLinha[], codigoDe),
        disponivel211: disponivel,
        basesDoOperador,
        basesDaEquipe,
        supervisionaGrupo: linhasGrupo.some((g) => meuId && g.supervisor_id === meuId),
        aplicados: montarAplicados((aplicados.data ?? []) as unknown as AplicadoLinha[]),
        serializados: new Set((serializados.data ?? []).map((m) => m.codigo_sap)),
        gruposEquipe: linhasGrupo.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome, tipo: g.tipo_equipe === 'moto' ? 'Moto' : 'Moto/Multifuncional' })),
      }
      setDados(novos)
      return novos
    } catch (e) {
      if (minha === versao.current) setDados((d) => ({ ...d, carregando: false, erro: mensagemErro(e) }))
      return null
    } finally {
      clearTimeout(limite)
    }
  }, [id211, codigoDe, meuId])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  const poderes = useMemo<Poderes>(() => {
    const ativo = !!perfil?.ativo
    const minhas = ativo ? atribuicoes : []
    const em = (codigo: string, funcoes: string[]) => minhas.some((a) => a.almox_id === idPorCodigo.get(codigo) && funcoes.includes(a.funcao))
    const operador211 = em('211', ['operador'])
    const todas = BASES.map((b) => b.codigo)
    const responsavelBases = todas.filter((c) => em(c, ['responsavel']))
    const supervisorBases = todas.filter((c) => em(c, ['responsavel', 'supervisor']))
    const veTudo = ehAdmin || ehGestora || operador211
    const soOperadorBase = !ehAdmin && minhas.length === 0 && dados.basesDoOperador.length > 0
    // Sem atribuição e sem papel em grupo: é colaborador de equipe (só consulta as bases liberadas para ela).
    const ehEquipe = ativo && !ehAdmin && dados.grupos.length > 0 && minhas.length === 0 && dados.basesDoOperador.length === 0 && !dados.supervisionaGrupo
    return {
      opera211: ehAdmin || em('211', ['responsavel', 'operador']),
      aprova: ehAdmin || ehGestora,
      gestao: ehAdmin || ehGestora,
      bases: ehAdmin ? todas : [...new Set([...responsavelBases, ...dados.basesDoOperador])],
      locais: veTudo ? ['211', ...todas] : ehEquipe ? dados.basesDaEquipe : [...new Set([...supervisorBases, ...dados.basesDoOperador])],
      veReservas: veTudo,
      importaReservas: ehAdmin || ehGestora,
      veDivergencias: !soOperadorBase && !ehEquipe,
      ehEquipe,
      supervisiona: ehAdmin || ehGestora ? ['211', ...todas] : supervisorBases,
      ehAdmin,
    }
  }, [perfil, atribuicoes, idPorCodigo, ehAdmin, ehGestora, dados.basesDoOperador, dados.basesDaEquipe, dados.supervisionaGrupo, dados.grupos.length])

  const aprovar = useCallback(async (s: Solicitacao, a: Analise) => {
    const qtd = (codigo: string) => a.qtds[codigo] ?? 0
    const itens = s.itens.map((i) => {
      const motivo = [a.motivos[i.codigo], a.obs[i.codigo]?.trim()].filter(Boolean).join(' · ')
      return { material_id: i.materialId, qtd_aprovada: qtd(i.codigo), motivo_corte: qtd(i.codigo) < i.solicitado ? motivo || null : null }
    })
    await rpc(supabase.rpc('rpc_aprovar_pedido', { p_pedido_id: s.id, p_itens: itens }))
  }, [])

  const aprovarSolicitacao = useCallback(
    async (s: Solicitacao, a: Analise) => {
      await aprovar(s, a)
      await recarregar()
    },
    [aprovar, recarregar],
  )

  const gravarSeriais = useCallback(async (tipo: 'saida' | 'remessa', id: string, itens: SeriaisDoItem[]) => {
    const com = itens.filter((i) => i.seriais.length)
    if (!com.length) return
    await rpc(supabase.rpc('rpc_registrar_seriais', { p_tipo: tipo, p_documento_id: id, p_itens: com.map((i) => ({ material_id: i.materialId, seriais: i.seriais })) }))
  }, [])

  const registrarSeriais = useCallback(
    async (tipo: 'saida' | 'remessa', id: string, itens: SeriaisDoItem[]) => {
      await gravarSeriais(tipo, id, itens)
      await recarregar()
    },
    [gravarSeriais, recarregar],
  )

  // Documento gravado e seriais recusados: o documento fica, e os seriais são completados na janela dele.
  const comSeriaisDepois = useCallback(
    async (tipo: 'saida' | 'remessa', id: string | null, itens: SeriaisDoItem[] | undefined) => {
      if (!id) return
      try {
        await gravarSeriais(tipo, id, itens ?? [])
      } catch (e) {
        await recarregar()
        throw new Error(`Documento gravado, mas os seriais não: ${mensagemErro(e)} Abra o documento e registre os seriais de novo.`, { cause: e })
      }
    },
    [gravarSeriais, recarregar],
  )

  const despacharSolicitacao = useCallback(
    async (s: Solicitacao, a: Analise, seriais?: SeriaisDoItem[]) => {
      if (s.situacao === 'aguardando') await aprovar(s, a)
      const enviar = s.itens.filter((i) => (a.qtds[i.codigo] ?? 0) > 0).map((i) => ({ material_id: i.materialId, qtd_enviada: a.qtds[i.codigo] }))
      const id = await rpc(supabase.rpc('rpc_enviar_remessa_pedido', { p_pedido_id: s.id, p_itens: enviar, p_observacao: a.obsGeral.trim() || undefined, p_veiculo: a.veiculo?.trim() || undefined }))
      await comSeriaisDepois('remessa', id, seriais)
      return (await recarregar())?.despachos.find((d) => d.id === id)
    },
    [aprovar, comSeriaisDepois, recarregar],
  )

  const devolverSolicitacao = useCallback(
    async (s: Solicitacao, motivo: string) => {
      await rpc(supabase.rpc('rpc_devolver_pedido', { p_pedido_id: s.id, p_motivo: motivo }))
      await recarregar()
    },
    [recarregar],
  )

  const criarSolicitacao = useCallback(
    async (s: NovaSolicitacao) => {
      const base = idPorCodigo.get(s.base)
      if (!base) throw new Error(`Base ${s.base} não encontrada no cadastro.`)
      const id = await rpc(supabase.rpc('rpc_criar_solicitacao', { p_base_id: base, p_itens: s.itens.map((i) => ({ material_id: i.materialId, qtd: i.qtd })), p_observacao: s.observacao?.trim() || undefined, p_id: novoId() }))
      return (await recarregar())?.solicitacoes.find((x) => x.id === id)
    },
    [idPorCodigo, recarregar],
  )

  const cancelarSolicitacao = useCallback(
    async (s: Solicitacao, motivo: string) => {
      await rpc(supabase.rpc('rpc_cancelar_pedido', { p_pedido_id: s.id, p_motivo: motivo }))
      await recarregar()
    },
    [recarregar],
  )

  const criarDespacho = useCallback(
    async (d: NovoDespacho) => {
      const base = idPorCodigo.get(d.base)
      if (!base) throw new Error(`Base ${d.base} não encontrada no cadastro.`)
      const itens = d.itens.map((i) => ({ material_id: i.materialId, qtd: i.qtd }))
      const id = d.portadorId
        ? await rpc(supabase.rpc('rpc_retirada_balcao', { p_destino_id: base, p_portador_id: d.portadorId, p_itens: itens, p_id: novoId() }))
        : await rpc(supabase.rpc('rpc_criar_despacho', { p_destino_id: base, p_itens: itens, p_veiculo: d.veiculo || undefined, p_id: novoId() }))
      await comSeriaisDepois('remessa', id, seriaisDosItens(d.itens))
      return (await recarregar())?.despachos.find((x) => x.id === id)
    },
    [idPorCodigo, comSeriaisDepois, recarregar],
  )
  const portadoresDe = useCallback(
    async (base: CodigoBase) => ((await rpc(supabase.rpc('fn_portadores', { p_base_id: idPorCodigo.get(base) ?? '' }))) ?? []) as Portador[],
    [idPorCodigo],
  )

  const forcarRecebimentoDespacho = useCallback(
    async (d: Despacho) => {
      await rpc(supabase.rpc('rpc_forcar_recebimento_despacho', { p_remessa_id: d.id }))
      await recarregar()
    },
    [recarregar],
  )

  const registrarRetirada = useCallback(
    async (r: NovaRetirada) => {
      const almox = idPorCodigo.get(r.local)
      if (!almox) throw new Error(`Local ${r.local} não encontrado no cadastro.`)
      const id = await rpc(
        supabase.rpc('rpc_registrar_retirada', {
          p_almox_id: almox,
          p_equipe_id: r.equipe,
          p_matricula: r.retiradoPor,
          p_itens: r.itens.map((i) => ({ material_id: i.materialId, quantidade: i.qtd })),
          p_observacao: r.observacao,
          p_id: novoId(),
        }),
      )
      await comSeriaisDepois('saida', id, seriaisDosItens(r.itens))
      return (await recarregar())?.retiradas.find((x) => x.id === id)
    },
    [idPorCodigo, comSeriaisDepois, recarregar],
  )

  const cancelarRetirada = useCallback(
    async (r: Retirada, motivo: string) => {
      await rpc(supabase.rpc('rpc_cancelar_retirada', { p_id: r.id, p_motivo: motivo }))
      await recarregar()
    },
    [recarregar],
  )

  const lancarAplicado = useCallback(
    async (equipeId: string, itens: { materialId: string; qtd: number }[], data: string, observacao?: string) => {
      await rpc(
        supabase.rpc('rpc_lancar_consumo_equipe', {
          p_equipe_id: equipeId,
          p_itens: itens.map((i) => ({ material_id: i.materialId, quantidade: i.qtd })),
          p_data: data,
          p_observacao: observacao?.trim() || undefined,
          p_id: novoId(),
        }),
      )
      await recarregar()
    },
    [recarregar],
  )

  const seriaisTraceOne = useCallback(async (de: string, ate: string): Promise<LinhaTraceOne[]> => {
    const linhas = (await rpc(supabase.rpc('fn_seriais_traceone', { p_de: de, p_ate: ate }))) ?? []
    return linhas.map((l) => ({
      materialSap: l.material_sap,
      material: l.material,
      serial: l.serial,
      matricula: l.matricula ?? '',
      recebedor: l.recebedor ?? '',
      data: l.data_atribuicao,
      documento: l.documento ?? '',
      tipo: l.tipo,
      local: l.local_codigo,
    }))
  }, [])

  const anexarGuia = useCallback(
    async (tipo: 'remessa' | 'saida', id: string, arquivo: File) => {
      const v = validarAnexo(arquivo)
      if ('erro' in v) throw new Error(v.erro)
      const caminho = `${tipo}/${id}/${novoId()}.${v.extensao}`
      const envio = await supabase.storage.from('guias').upload(caminho, arquivo, { contentType: v.tipo, upsert: false })
      if (envio.error) throw envio.error
      await rpc(supabase.rpc('rpc_registrar_guia', { p_tipo: tipo, p_documento_id: id, p_caminho: caminho }))
      await recarregar()
    },
    [recarregar],
  )

  const linkDaGuia = useCallback(async (caminho: string) => {
    const { data, error } = await supabase.storage.from('guias').createSignedUrl(caminho, 300)
    if (error) throw error
    return data.signedUrl
  }, [])

  const definirOrigem = useCallback(
    async (equipeId: string, local: CodigoLocal | null) => {
      const origem = local ? idPorCodigo.get(local) : null
      await rpc(supabase.rpc('rpc_definir_origem_equipe', { p_equipe_id: equipeId, p_origem_id: origem as string }))
      await recarregar()
    },
    [idPorCodigo, recarregar],
  )

  const salvarEquipe = useCallback(
    async (e: Equipe) => {
      const grupo = dados.gruposEquipe.find((g) => g.nome === e.supervisor && g.tipo === e.tipo)
      if (!grupo) throw new Error(`Grupo ${e.supervisor} (${e.tipo}) não encontrado.`)
      if (!e.zeus) throw new Error('Informe o código Zeus da equipe.')
      const local = (c: CodigoLocal) => idPorCodigo.get(c) ?? ''
      // Toda equipe retira no 211 Geral; as bases são as liberadas.
      const locais = [local('211'), ...e.bases.map(local)].filter(Boolean)
      await rpc(
        supabase.rpc('rpc_salvar_equipe_tela', {
          p_codigo_zeus: e.zeus,
          p_nome: e.codigo,
          p_grupo_id: grupo.id,
          p_frota: e.placa,
          p_origem_id: e.origem ? local(e.origem) : '',
          p_locais: locais,
          p_matriculas: e.integrantes,
          p_id: e.id || undefined,
        }),
      )
      await recarregar()
    },
    [dados.gruposEquipe, idPorCodigo, recarregar],
  )

  // Contagem: cada ação grava e relê.
  const contagem = useCallback(
    async <T,>(p: PromiseLike<{ data: T; error: unknown }>) => {
      await rpc(p)
      await recarregar()
    },
    [recarregar],
  )
  const abrirContagem = useCallback(
    (local: CodigoLocal, observacao?: string) => contagem(supabase.rpc('rpc_abrir_contagem', { p_almox_id: idPorCodigo.get(local) ?? '', p_observacao: observacao?.trim() || undefined })),
    [contagem, idPorCodigo],
  )
  const salvarContagem = useCallback(
    (id: string, itens: { materialId: string; qtd: number | null }[]) => contagem(supabase.rpc('rpc_salvar_contagem', { p_contagem_id: id, p_itens: itens.map((i) => ({ material_id: i.materialId, qtd_contada: i.qtd })) })),
    [contagem],
  )
  const enviarContagem = useCallback((id: string) => contagem(supabase.rpc('rpc_enviar_contagem', { p_contagem_id: id })), [contagem])
  const aprovarContagem = useCallback((id: string) => contagem(supabase.rpc('rpc_aprovar_contagem', { p_contagem_id: id })), [contagem])
  const devolverContagem = useCallback((id: string, motivo: string) => contagem(supabase.rpc('rpc_devolver_contagem', { p_contagem_id: id, p_motivo: motivo })), [contagem])
  const cancelarContagem = useCallback((id: string, motivo: string) => contagem(supabase.rpc('rpc_cancelar_contagem', { p_contagem_id: id, p_motivo: motivo })), [contagem])

  const importarReservas = useCallback(
    async (linhas: LinhaReserva[], simular: boolean) => {
      const r = (await rpc(supabase.rpc('rpc_importar_reservas', { p_linhas: linhas, p_simular: simular }))) as unknown as ResultadoReservas
      if (r.aplicado) await recarregar()
      return r
    },
    [recarregar],
  )

  const arquivarReserva = useCallback(
    async (numero: string, motivo: string) => {
      await rpc(supabase.rpc('rpc_arquivar_reserva', { p_numero: numero, p_motivo: motivo }))
      await recarregar()
    },
    [recarregar],
  )
  const reativarReserva = useCallback(
    async (numero: string) => {
      await rpc(supabase.rpc('rpc_reativar_reserva', { p_numero: numero }))
      await recarregar()
    },
    [recarregar],
  )

  const anexarFotoDespacho = useCallback(
    async (despachoId: string, arquivo: File) => {
      const v = validarFoto(arquivo)
      if ('erro' in v) throw new Error(v.erro)
      const caminho = `${despachoId}/${novoId()}.${v.extensao}`
      const envio = await supabase.storage.from('despachos').upload(caminho, arquivo, { contentType: v.tipo, upsert: false })
      if (envio.error) throw envio.error
      await rpc(supabase.rpc('rpc_registrar_foto_despacho', { p_remessa_id: despachoId, p_caminho: caminho }))
      await recarregar()
    },
    [recarregar],
  )
  const linksDasFotos = useCallback(async (caminhos: string[]) => {
    if (!caminhos.length) return []
    const { data, error } = await supabase.storage.from('despachos').createSignedUrls(caminhos, 600)
    if (error) throw error
    return caminhos.map((c) => data.find((d) => d.path === c)?.signedUrl ?? '')
  }, [])

  const lerEventos = useCallback(
    async <T,>(consulta: PromiseLike<{ data: T; error: unknown }>) => montarEventos(((await rpc(consulta)) ?? []) as unknown as EventoLinha[], codigoDe),
    [codigoDe],
  )
  const historicoDe = useCallback(
    (id: string) => lerEventos(supabase.from('eventos').select(COLUNAS_EVENTO).or(`entidade_id.eq.${id},relacionado_id.eq.${id}`).order('ocorrido_em').order('id')),
    [lerEventos],
  )
  const inventariosDe = useCallback(
    (local: CodigoLocal) =>
      lerEventos(
        supabase
          .from('eventos')
          .select(COLUNAS_EVENTO)
          .eq('entidade', 'inventario')
          .eq('almox_id', idPorCodigo.get(local) ?? '')
          .order('ocorrido_em', { ascending: false })
          .order('id', { ascending: false })
          .limit(200),
      ),
    [lerEventos, idPorCodigo],
  )

  const valor = useMemo<Contexto>(
    () => ({
      ...dados,
      poderes,
      recarregar,
      criarSolicitacao,
      aprovarSolicitacao,
      despacharSolicitacao,
      devolverSolicitacao,
      cancelarSolicitacao,
      criarDespacho,
      portadoresDe,
      forcarRecebimentoDespacho,
      registrarRetirada,
      cancelarRetirada,
      registrarSeriais,
      lancarAplicado,
      seriaisTraceOne,
      anexarGuia,
      linkDaGuia,
      definirOrigem,
      salvarEquipe,
      abrirContagem,
      salvarContagem,
      enviarContagem,
      aprovarContagem,
      devolverContagem,
      cancelarContagem,
      importarReservas,
      arquivarReserva,
      reativarReserva,
      anexarFotoDespacho,
      linksDasFotos,
      historicoDe,
      inventariosDe,
    }),
    [dados, poderes, recarregar, criarSolicitacao, aprovarSolicitacao, despacharSolicitacao, devolverSolicitacao, cancelarSolicitacao, criarDespacho, portadoresDe, forcarRecebimentoDespacho, registrarRetirada, cancelarRetirada, registrarSeriais, lancarAplicado, seriaisTraceOne, anexarGuia, linkDaGuia, definirOrigem, salvarEquipe, abrirContagem, salvarContagem, enviarContagem, aprovarContagem, devolverContagem, cancelarContagem, importarReservas, arquivarReserva, reativarReserva, anexarFotoDespacho, linksDasFotos, historicoDe, inventariosDe],
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDados(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do DadosArmazemProvider')
  return c
}
