import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSessao } from '../auth/SessaoContext'
import { mensagemErro } from '../lib/erros'
import { novoId } from '../lib/id'
import type { LinhaReserva } from '../lib/reservasPlanilha'
import { carregarTodos, supabase } from '../lib/supabase'
import {
  basesComAlerta,
  COLUNAS_EVENTO,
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
} from './dados'
import {
  BASES,
  coberturaDasBases,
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
/** Resposta da importação de reservas (rpc_importar_reservas). */
export type ResultadoReservas = { aplicado: boolean; reservas: number; reservas_novas: number; itens: number; materiais_novos: number; erros: { linha: number; mensagem: string }[] }

/**
 * O que a pessoa pode fazer na tela. É só para esconder botões: o banco
 * confere tudo de novo em cada RPC.
 */
export type Poderes = {
  /** Aprova, despacha e atende retirada no 211 (operador do 211, gestora, admin). */
  opera211: boolean
  /** Gestora do almoxarifado ou admin: abre e aprova contagem. */
  gestao: boolean
  /** Bases que a pessoa opera: faz solicitação, conta e atende retirada nelas. */
  bases: CodigoBase[]
  /** Vê as reservas CEMIG e define a base de origem das equipes. */
  veReservas: boolean
  /** Importa a planilha de reservas do SAP. */
  importaReservas: boolean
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
  despacharSolicitacao: (s: Solicitacao, a: Analise) => Promise<Despacho | undefined>
  cancelarSolicitacao: (s: Solicitacao, motivo: string) => Promise<void>
  criarDespacho: (d: NovoDespacho) => Promise<Despacho | undefined>
  /** Supervisor e operador de base que podem levar material do balcão do 211 para a base. */
  portadoresDe: (base: CodigoBase) => Promise<Portador[]>
  registrarRetirada: (r: NovaRetirada) => Promise<Retirada | undefined>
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
  gruposEquipe: [],
  kit: { Moto: [], 'Moto/Multifuncional': [] },
}

/** Janela do histórico que o Início carrega: o que está aberto mais os últimos 90 dias. */
const DIAS_HISTORICO = 90
const MATERIAL = 'materiais(codigo_sap, descricao, unidade)'
const GUIA = 'guias_assinadas(caminho, formato, anexado_em, anexado_por)'

const Ctx = createContext<Contexto | null>(null)

function diasAtras(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}
const isoData = (d: Date) => d.toISOString().slice(0, 10)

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
    try {
      const desde = isoData(diasAtras(DIAS_HISTORICO))
      const [grupos, saldos, consumoRes, disponivelRes, separadoRes, pedidos, remessas, saidas, equipes, colaboradores, divergencias, motivos, usuarios, reservas, contagens, kit, minimosEquipe, minimosLocal] = await Promise.all([
        supabase.from('grupos').select('id, nome, tipo_equipe, ativo, operador_base_id, grupo_locais(almox_id)'),
        carregarTodos((de, ate) => supabase.from('v_saldo').select('almox_codigo, material_id, codigo_sap, descricao, unidade, saldo').order('almox_codigo').order('codigo_sap').range(de, ate)),
        supabase.rpc('fn_consumo', { p_de: desde, p_ate: isoData(new Date()) }),
        // Equipe e quem não opera nada recebem 42501: o disponível do 211 fica desconhecido (zero).
        supabase.rpc('fn_disponivel_211'),
        // Só quem aprova vê para quem está separado.
        supabase.rpc('fn_separado_211'),
        supabase
          .from('pedidos')
          .select(`id, numero, codigo, status, solicitante_id, criado_em, solicitado_em, observacao, pedido_itens(material_id, qtd_solicitada, qtd_aprovada, motivo_corte, ${MATERIAL}), remessas(numero, codigo)`)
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
          .select(`id, numero, codigo, almox_id, registrado_em, registrado_por, equipe_id, retirado_por_nome, retirado_por_matricula, observacao, saida_itens(material_id, quantidade, ${MATERIAL}), ${GUIA}`)
          .not('equipe_id', 'is', null)
          .gte('registrado_em', desde),
        supabase.from('equipes').select('id, nome, frota, grupo_id, origem_id, codigo_zeus, equipe_locais(almox_id)').eq('ativa', true),
        supabase.from('v_colaboradores').select('id, nome, matricula, equipe_id, ativo'),
        supabase.from('v_divergencias_abertas').select('remessa_item_id, remessa_numero, remessa_codigo, destino_codigo, descricao, unidade, motivo_divergencia, diferenca, qtd_em_aberto, dias_em_aberto'),
        supabase.from('motivos_reducao').select('descricao, exige_texto, uso').eq('ativo', true).order('ordem'),
        supabase.from('v_usuarios').select('id, nome'),
        // Reservas: o RLS devolve vazio para quem não vê.
        supabase.from('reservas').select(`id, numero, data_reserva, importada_em, atualizada_em, arquivada_em, arquivada_por, motivo_arquivamento, reserva_itens(qtd_autorizada, qtd_retirada, ${MATERIAL})`),
        supabase.from('contagens').select(`id, codigo, almox_id, status, aberta_em, observacao, motivo_devolucao, contagem_itens(material_id, qtd_contada, ${MATERIAL})`).in('status', ['aberta', 'enviada']),
        supabase.from('kit_minimo').select(`tipo, qtd, ${MATERIAL}`),
        supabase.from('equipe_minimos').select(`equipe_id, qtd, ${MATERIAL}`),
        supabase.from('minimos_local').select(`almox_id, material_id, qtd, ${MATERIAL}`),
      ])
      for (const r of [grupos, consumoRes, pedidos, remessas, saidas, equipes, colaboradores, divergencias, motivos, usuarios, reservas, contagens, kit, minimosEquipe, minimosLocal]) if (r.error) throw r.error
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

      const novos: DadosArmazem = {
        carregando: false,
        erro: null,
        grupos: montarGrupos(linhasGrupo, codigoDe),
        estoques,
        consumos,
        solicitacoes: montarSolicitacoes((pedidos.data ?? []) as unknown as PedidoLinha[], codigoDe, disponivel, estoques, consumos, separados),
        despachos: montarDespachos((remessas.data ?? []) as unknown as RemessaLinha[], codigoDe, nomes),
        retiradas: montarRetiradas((saidas.data ?? []) as unknown as SaidaLinha[], codigoDe, nomes),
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
        gruposEquipe: linhasGrupo.filter((g) => g.ativo).map((g) => ({ id: g.id, nome: g.nome, tipo: g.tipo_equipe === 'moto' ? 'Moto' : 'Moto/Multifuncional' })),
      }
      setDados(novos)
      return novos
    } catch (e) {
      if (minha === versao.current) setDados((d) => ({ ...d, carregando: false, erro: mensagemErro(e) }))
      return null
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
    const responsavelBases = BASES.map((b) => b.codigo).filter((c) => em(c, ['responsavel']))
    return {
      opera211: ehAdmin || em('211', ['responsavel', 'operador']),
      gestao: ehAdmin || ehGestora,
      bases: ehAdmin ? BASES.map((b) => b.codigo) : [...new Set([...responsavelBases, ...dados.basesDoOperador])],
      veReservas: ehAdmin || ehGestora || operador211,
      importaReservas: ehAdmin || ehGestora,
    }
  }, [perfil, atribuicoes, idPorCodigo, ehAdmin, ehGestora, dados.basesDoOperador])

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

  const despacharSolicitacao = useCallback(
    async (s: Solicitacao, a: Analise) => {
      if (s.situacao === 'aguardando') await aprovar(s, a)
      const enviar = s.itens.filter((i) => (a.qtds[i.codigo] ?? 0) > 0).map((i) => ({ material_id: i.materialId, qtd_enviada: a.qtds[i.codigo] }))
      const id = await rpc(supabase.rpc('rpc_enviar_remessa_pedido', { p_pedido_id: s.id, p_itens: enviar, p_observacao: a.obsGeral.trim() || undefined, p_veiculo: a.veiculo?.trim() || undefined }))
      return (await recarregar())?.despachos.find((d) => d.id === id)
    },
    [aprovar, recarregar],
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
      return (await recarregar())?.despachos.find((x) => x.id === id)
    },
    [idPorCodigo, recarregar],
  )
  const portadoresDe = useCallback(
    async (base: CodigoBase) => ((await rpc(supabase.rpc('fn_portadores', { p_base_id: idPorCodigo.get(base) ?? '' }))) ?? []) as Portador[],
    [idPorCodigo],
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
      return (await recarregar())?.retiradas.find((x) => x.id === id)
    },
    [idPorCodigo, recarregar],
  )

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
      cancelarSolicitacao,
      criarDespacho,
      portadoresDe,
      registrarRetirada,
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
    [dados, poderes, recarregar, criarSolicitacao, aprovarSolicitacao, despacharSolicitacao, cancelarSolicitacao, criarDespacho, portadoresDe, registrarRetirada, anexarGuia, linkDaGuia, definirOrigem, salvarEquipe, abrirContagem, salvarContagem, enviarContagem, aprovarContagem, devolverContagem, cancelarContagem, importarReservas, arquivarReserva, reativarReserva, anexarFotoDespacho, linksDasFotos, historicoDe, inventariosDe],
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDados(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useDados fora do DadosArmazemProvider')
  return c
}
