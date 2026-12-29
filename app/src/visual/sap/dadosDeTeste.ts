/** Dados fixos dos testes da visão SAP. Nada aqui vai para a tela. */
import type { Poderes } from '../DadosArmazem'
import type { ItemSolicitacao, SituacaoSolicitacao, Solicitacao } from '../modelo'
import type { ContextoTela } from './telas'

export const poderes = (p: Partial<Poderes> = {}): Poderes => ({
  opera211: false, aprova: false, gestao: false, bases: [], locais: [], veReservas: false,
  importaReservas: false, veDivergencias: false, ehEquipe: false, supervisiona: [], ehAdmin: false, ...p,
})
export const ADMIN = poderes({ opera211: true, aprova: true, gestao: true, bases: ['ITN'], locais: ['211', 'ITN'], veReservas: true, importaReservas: true, veDivergencias: true, ehAdmin: true })
export const OPERADOR_211 = poderes({ opera211: true, locais: ['211'], veReservas: true, veDivergencias: true })
export const OPERADOR_BASE = poderes({ bases: ['ITN'], locais: ['ITN'] })
export const EQUIPE = poderes({ ehEquipe: true, locais: ['ITN'] })

const item = (aprovado: number): ItemSolicitacao => ({
  materialId: 'm1', material: 'Cabo de alumínio', codigo: '100234', unidade: 'M', solicitado: 10, disponivel: 10,
  consumo90: 0, saldoBase: 0, decisao: 'Aprovado', aprovado, separadoPara: [],
})
const solicitacao = (id: string, numero: string, situacao: SituacaoSolicitacao, aprovado: number): Solicitacao => ({
  id, numero, base: 'ITN', situacao, aberta: '28/12/2026 09:00', itens: [item(aprovado)],
})

export function ctxDeTeste(p: Partial<ContextoTela> = {}): ContextoTela {
  return {
    poderes: ADMIN,
    estoques: {
      '211': [
        { codigo: '100234', material: 'Cabo de alumínio', unidade: 'M', saldo: 4200, minimo: 1000 },
        { codigo: '100981', material: 'Conector perfurante', unidade: 'UN', saldo: 38, minimo: 50 },
      ],
      ITN: [{ codigo: '103310', material: 'Elo fusível', unidade: 'UN', saldo: 5, minimo: 0 }],
    },
    solicitacoes: [
      solicitacao('s1', 'PED-000001', 'aguardando', 10),
      solicitacao('s2', 'PED-000002', 'aprovada', 4),
      solicitacao('s3', 'PED-000003', 'enviada', 10),
    ],
    despachos: [{
      id: 'd1', numero: 'REM-000001', base: 'ITN', solicitacao: '', situacao: 'Teste', conferido: 0, saida: '28/12/2026 09:00',
      enviadoPor: 'Teste', veiculo: 'ABC1D23', ativo: true, itens: [{ material: 'Cabo de alumínio', codigo: '100234', unidade: 'M', qtd: 6 }],
    }],
    retiradas: [{
      id: 'r1', numero: 'SAI-000001', equipe: 'e1', local: '211', retiradoPor: '123', atendidoPor: 'Teste', data: '29/12/2026 10:00',
      itens: [{ material: 'Cabo de alumínio', codigo: '100234', unidade: 'M', qtd: 2 }],
    }],
    equipes: [{ id: 'e1', codigo: 'GV-01', tipo: 'Moto', supervisor: 'Teste', integrantes: ['123'], bases: ['ITN'], placa: '', origem: 'ITN' }],
    colaboradores: [{ matricula: '123', nome: 'Pessoa Teste', supervisor: 'Teste' }],
    divergencias: [{ id: 'v1', despacho: 'REM-000001', base: 'ITN', material: 'Cabo de alumínio', motivo: 'Falta', qtd: '2 M', dias: 1 }],
    reservas: [{ numero: '900001', aberta: '01/12/2026', dias: 28, itens: [{ material: 'Cabo de alumínio', codigo: '100234', unidade: 'M', autorizado: 100, retirado: 25 }] }],
    reservasArquivadas: [],
    contagens: [],
    ...p,
  }
}
