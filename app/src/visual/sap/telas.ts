/** O que cada transação da visão SAP mostra, a partir dos dados que a panorâmica já usa. */
import type { DadosArmazem, Poderes } from '../DadosArmazem'
import type { DocumentoGuia } from '../Guia'
import type { ConteudoGaveta, ConteudoJanela } from '../Paineis'
import { aCaminho, capacidade, colaborador, consolidarSeparacao, filaDoCargo, nivelDoItem, nomeLocal, RECURSOS, type NivelItem, type Solicitacao } from '../modelo'
import { ROTULO_SITUACAO, TEXTO_CAPACIDADE, TEXTO_NIVEL } from '../rotulos'
import type { Coluna, LinhaBase } from './grade'
import type { CodigoTransacao } from './transacoes'

export type Alvo = { janela: ConteudoJanela } | { gaveta: ConteudoGaveta } | { rota: string }
export type Tom = 'ok' | 'atencao' | 'alerta'
export type Linha = LinhaBase & { tom?: Tom; exibir?: Alvo; guia?: DocumentoGuia }
export type Acao = { rotulo: string; alvo: Alvo }
export type Tela = {
  titulo: string
  colunas: Coluna[]
  linhas: Linha[]
  acoes: Acao[]
  rotuloOpcao: string
  opcoes: { id: string; rotulo: string }[]
  opcao: string
  vazio: string
}
export type ContextoTela = Pick<
  DadosArmazem,
  'estoques' | 'solicitacoes' | 'despachos' | 'retiradas' | 'equipes' | 'colaboradores' | 'divergencias' | 'reservas' | 'reservasArquivadas' | 'contagens'
> & { poderes: Poderes }

type Montagem = (opcao: string | null, ctx: ContextoTela) => Tela

/** Tela com o que a maioria repete: sem ações e sem seletor. */
const tela = (t: Pick<Tela, 'titulo' | 'colunas' | 'linhas' | 'vazio'> & Partial<Tela>): Tela => ({ acoes: [], rotuloOpcao: '', opcoes: [], opcao: '', ...t })


/** A opção pedida, se for permitida; senão a primeira. */
const escolher = (opcao: string | null, opcoes: Tela['opcoes']) => opcoes.find((o) => o.id === opcao)?.id ?? opcoes[0]?.id ?? ''

const TOM_DO_ITEM: Record<NivelItem, Tom> = { abaixo: 'alerta', proximo: 'atencao', ok: 'ok' }
const PESO_DO_ITEM: Record<NivelItem, number> = { abaixo: 0, proximo: 1, ok: 2 }

const estoque: Montagem = (pedida, { poderes, estoques, despachos, contagens }) => {
  const opcoes = poderes.locais.map((c) => ({ id: c, rotulo: nomeLocal(c) }))
  // Só um local da lista de permitidos chega a ser lido.
  const local = poderes.locais.find((c) => c === pedida) ?? poderes.locais[0]
  const itens = local ? [...(estoques[local] ?? [])].sort((a, b) => PESO_DO_ITEM[nivelDoItem(a)] - PESO_DO_ITEM[nivelDoItem(b)]) : []
  const acoes: Acao[] = []
  if (local) {
    const contagem = contagens.find((c) => c.local === local)
    if (contagem || poderes.gestao) acoes.push({ rotulo: contagem ? `Contagem ${contagem.codigo}` : 'Contagem de inventário', alvo: { janela: { tipo: 'contagem', codigo: local } } })
    acoes.push({ rotulo: 'Histórico de inventários', alvo: { janela: { tipo: 'inventarios', codigo: local } } })
    if (poderes.locais.includes('211')) acoes.push({ rotulo: 'Todos os locais', alvo: { janela: { tipo: 'estoqueLocais' } } })
  }
  return tela({
    titulo: 'Estoque por material',
    rotuloOpcao: 'Local',
    opcoes,
    opcao: local ?? '',
    acoes,
    vazio: local ? 'Sem inventário lançado neste local. Lance a contagem de inventário.' : 'Nenhum estoque liberado para você. Peça à gestão do almoxarifado.',
    colunas: [
      { id: 'codigo', titulo: 'Material', mono: true },
      { id: 'descricao', titulo: 'Descrição' },
      { id: 'un', titulo: 'UN' },
      { id: 'saldo', titulo: 'Saldo', num: true },
      { id: 'minimo', titulo: 'Mínimo', num: true },
      { id: 'caminho', titulo: 'A caminho', num: true },
      { id: 'situacao', titulo: 'Situação' },
    ],
    linhas: local
      ? itens.map((l) => ({
          id: l.codigo,
          celulas: {
            codigo: l.codigo,
            descricao: l.material,
            un: l.unidade,
            saldo: l.saldo,
            minimo: l.minimo > 0 ? l.minimo : '—',
            caminho: aCaminho(local, l.codigo, despachos),
            situacao: TEXTO_NIVEL[nivelDoItem(l)],
          },
          tom: TOM_DO_ITEM[nivelDoItem(l)],
          exibir: { janela: { tipo: 'local', codigo: local } },
        }))
      : [],
  })
}

const solicitacoes: Montagem = (_, { poderes, solicitacoes }) => {
  const acoes: Acao[] = []
  if (poderes.bases.length) acoes.push({ rotulo: 'Nova solicitação', alvo: { janela: { tipo: 'novaSolicitacao' } } })
  acoes.push({ rotulo: 'Histórico de solicitações', alvo: { janela: { tipo: 'historico' } } })
  return tela({
    titulo: 'Solicitações de material',
    acoes,
    vazio: 'Nenhuma solicitação na fila.',
    colunas: [
      { id: 'numero', titulo: 'Documento', mono: true },
      { id: 'base', titulo: 'Base' },
      { id: 'aberta', titulo: 'Aberta', data: true },
      { id: 'materiais', titulo: 'Materiais', num: true },
      { id: 'atendimento', titulo: 'Atendimento' },
      { id: 'situacao', titulo: 'Situação' },
    ],
    linhas: filaDoCargo(solicitacoes, poderes).map((s) => {
      const cap = capacidade(s)
      return {
        id: s.id,
        celulas: {
          numero: s.numero,
          base: nomeLocal(s.base),
          aberta: s.aberta,
          materiais: s.itens.length,
          atendimento: TEXTO_CAPACIDADE[cap],
          situacao: s.devolucao ? 'Devolvida pelo 211' : ROTULO_SITUACAO[s.situacao],
        },
        busca: s.itens.map((i) => `${i.codigo} ${i.material}`).join(' '),
        tom: s.devolucao ? 'alerta' : s.situacao === 'aprovada' || cap === 'completo' ? 'ok' : cap === 'parcial' ? 'atencao' : 'alerta',
        exibir: { janela: { tipo: 'analise', id: s.id } },
      }
    }),
  })
}

const LISTAS_DE_DESPACHO = [{ id: 'local', rotulo: 'Retirada no local' }, { id: 'bases', rotulo: 'Para bases' }]

const retiradasNoLocal = ({ poderes, retiradas, equipes, colaboradores }: ContextoTela) =>
  tela({
    titulo: 'Despachos',
    acoes: [
      ...(poderes.opera211 || poderes.bases.length ? [{ rotulo: 'Nova retirada', alvo: { janela: { tipo: 'novaRetirada' as const } } }] : []),
      { rotulo: 'Histórico de retiradas', alvo: { janela: { tipo: 'historicoRetiradas' } } },
    ],
    vazio: 'Nenhuma retirada no local.',
    colunas: [
      { id: 'numero', titulo: 'Documento', mono: true },
      { id: 'equipe', titulo: 'Equipe' },
      { id: 'retirado', titulo: 'Retirado por' },
      { id: 'local', titulo: 'Local' },
      { id: 'data', titulo: 'Data', data: true },
      { id: 'materiais', titulo: 'Materiais', num: true },
      { id: 'guia', titulo: 'Guia' },
    ],
    linhas: retiradas.map((r) => ({
      id: r.id,
      celulas: {
        numero: r.numero,
        equipe: equipes.find((e) => e.id === r.equipe)?.codigo ?? '—',
        retirado: colaborador(r.retiradoPor, colaboradores)?.nome ?? r.retiradoPorNome ?? r.retiradoPor,
        local: nomeLocal(r.local),
        data: r.data,
        materiais: r.itens.length,
        guia: r.canceladoEm ? 'Estornada' : r.guiaAssinada ? 'Anexada' : 'Falta',
      },
      busca: [r.retiradoPor, ...r.itens.map((i) => `${i.codigo} ${i.material}`)].join(' '),
      tom: !r.canceladoEm && !r.guiaAssinada ? 'atencao' : undefined,
      exibir: { janela: { tipo: 'retirada', retirada: r } },
      guia: { tipo: 'retirada', retirada: r },
    })),
  })

const despachosParaBases = ({ poderes, despachos }: ContextoTela) =>
  tela({
    titulo: 'Despachos',
    acoes: poderes.opera211 && RECURSOS.despachoAvulso ? [{ rotulo: 'Novo despacho para base', alvo: { janela: { tipo: 'novoDespacho' } } }] : [],
    vazio: 'Nenhum despacho para base nos últimos 90 dias.',
    colunas: [
      { id: 'numero', titulo: 'Documento', mono: true },
      { id: 'destino', titulo: 'Destino' },
      { id: 'saida', titulo: 'Saída', data: true },
      { id: 'veiculo', titulo: 'Veículo', mono: true },
      { id: 'materiais', titulo: 'Materiais', num: true },
      { id: 'guia', titulo: 'Guia' },
      { id: 'status', titulo: 'Status' },
    ],
    linhas: despachos.map((d) => ({
      id: d.id,
      celulas: {
        numero: d.numero,
        destino: nomeLocal(d.base),
        saida: d.saida,
        veiculo: d.veiculo || '—',
        materiais: d.itens.length,
        guia: d.guiaAssinada ? 'Anexada' : 'Falta',
        status: d.alerta ? 'Divergência' : d.recebidoPor ? 'Recebido' : 'Em trânsito',
      },
      busca: d.itens.map((i) => `${i.codigo} ${i.material}`).join(' '),
      tom: d.alerta ? 'alerta' : d.recebidoPor ? 'ok' : 'atencao',
      exibir: { janela: { tipo: 'despacho', despacho: d } },
      guia: { tipo: 'despacho', despacho: d },
    })),
  })

const despachos: Montagem = (pedida, ctx) => {
  const opcao = escolher(pedida, LISTAS_DE_DESPACHO)
  return { ...(opcao === 'bases' ? despachosParaBases(ctx) : retiradasNoLocal(ctx)), rotuloOpcao: 'Lista', opcoes: LISTAS_DE_DESPACHO, opcao }
}

const VISOES_DA_SEPARACAO = [{ id: 'solicitacao', rotulo: 'Por solicitação' }, { id: 'material', rotulo: 'Por material' }]

const porSolicitacao = (fila: Solicitacao[]) =>
  tela({
    titulo: 'Separação no 211',
    vazio: 'Nada aprovado esperando despacho.',
    colunas: [
      { id: 'numero', titulo: 'Documento', mono: true },
      { id: 'base', titulo: 'Base' },
      { id: 'aberta', titulo: 'Aberta', data: true },
      { id: 'materiais', titulo: 'Materiais', num: true },
      { id: 'situacao', titulo: 'Situação' },
    ],
    linhas: [...fila]
      .sort((a, b) => Number(b.situacao === 'aprovada') - Number(a.situacao === 'aprovada'))
      .map((s) => ({
        id: s.id,
        celulas: {
          numero: s.numero,
          base: nomeLocal(s.base),
          aberta: s.aberta,
          materiais: s.itens.filter((i) => i.aprovado > 0).length,
          situacao: s.situacao === 'aprovada' ? 'Separar' : 'Aguardando aprovação',
        },
        busca: s.itens.map((i) => `${i.codigo} ${i.material}`).join(' '),
        tom: s.situacao === 'aprovada' ? 'ok' : 'atencao',
        exibir: { janela: { tipo: 'analise', id: s.id } },
      })),
  })

const porMaterial = (fila: Solicitacao[]) =>
  tela({
    titulo: 'Separação no 211',
    vazio: 'Nada aprovado esperando despacho.',
    colunas: [
      { id: 'codigo', titulo: 'Material', mono: true },
      { id: 'descricao', titulo: 'Descrição' },
      { id: 'un', titulo: 'UN' },
      { id: 'total', titulo: 'Total', num: true },
      { id: 'bases', titulo: 'Bases' },
    ],
    linhas: consolidarSeparacao(fila).map((m) => ({
      id: m.codigo,
      celulas: { codigo: m.codigo, descricao: m.material, un: m.unidade, total: m.total, bases: m.bases.map((b) => `${b.base} ${b.qtd.toLocaleString('pt-BR')}`).join(' · ') },
      busca: m.bases.map((b) => b.numero).join(' '),
    })),
  })

const separacao: Montagem = (pedida, { poderes, solicitacoes }) => {
  const opcao = escolher(pedida, VISOES_DA_SEPARACAO)
  const fila = filaDoCargo(solicitacoes, poderes)
  return {
    ...(opcao === 'material' ? porMaterial(fila) : porSolicitacao(fila)),
    acoes: [{ rotulo: 'Estoque por local', alvo: { janela: { tipo: 'estoqueLocais' } } }],
    rotuloOpcao: 'Ver',
    opcoes: VISOES_DA_SEPARACAO,
    opcao,
  }
}

const MONTAGENS: Partial<Record<CodigoTransacao, Montagem>> = { ZWF01: estoque, ZWF02: solicitacoes, ZWF03: despachos, ZWF04: separacao }

export function montarTela(codigo: CodigoTransacao, opcao: string | null, ctx: ContextoTela): Tela {
  const montagem = MONTAGENS[codigo]
  if (!montagem) throw new Error(`Transação ${codigo} sem tela.`)
  return montagem(opcao, ctx)
}
