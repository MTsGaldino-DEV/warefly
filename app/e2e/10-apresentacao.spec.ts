import { expect, test, type Page } from '@playwright/test'
import { entrar, sair, sql, type Quem } from './apoio'

// Ajustes da apresentação de 19/10: separação do operador do 211, foto do material
// despachado, motivo padrão de cancelamento, reserva arquivada, histórico de cada
// documento e a aba Logs da Administração.
// Vinícius supervisiona RSP; Carlos é a gestora; Gil (gestao) é o operador do 211.

const MATERIAL = 'PARAFUSO E2E LOG'

// PNG de 1×1 pixel: o Storage confere o tipo, não a imagem.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test.describe.configure({ mode: 'serial' })

test.beforeAll(() => {
  sql(`
    insert into materiais (codigo_sap, descricao, unidade) values ('880010', '${MATERIAL}', 'PC') on conflict do nothing;
    select set_config('request.jwt.claims', json_build_object('sub', (select id from perfis where email = 'carlos@warefly.test'), 'role', 'authenticated')::text, false);
    select rpc_registrar_ajuste((select id from almoxarifados where codigo = '211'), 'inventario', 'E2E apresentação',
      jsonb_build_array(jsonb_build_object('material_id', (select id from materiais where codigo_sap = '880010'), 'qtd_contada', 50)));
    select rpc_importar_reservas('[{"linha":2,"reserva":"4500777","codigo_sap":"880010","qtd_autorizada":20,"qtd_retirada":5}]'::jsonb);
  `)
})

async function trocar(page: Page, quem: Quem) {
  await sair(page)
  await entrar(page, quem)
}

async function abrirMenu(page: Page, nome: string) {
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: nome }).click()
}

/** Supervisor pede o material ao 211 e devolve o número SOL-. */
async function pedir(page: Page, qtd: number) {
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: 'Nova solicitação ao 211' }).click()
  const nova = page.getByRole('dialog', { name: 'nova solicitação' })
  await page.getByLabel('Buscar material para pedir').fill('parafuso e2e log')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
  await nova.getByLabel(`Quantidade de ${MATERIAL}`).fill(String(qtd))
  await nova.getByRole('button', { name: 'Enviar solicitação ao 211' }).click()
  await expect(nova.getByText(/Solicitação SOL-\d{4}-\d{5} enviada/)).toBeVisible()
  return sql(`select p.codigo from pedidos p join pedido_itens i on i.pedido_id = p.id join materiais m on m.id = i.material_id where m.codigo_sap = '880010' order by p.codigo desc limit 1;`)
}

test('operador do 211 vê a separação, gera o despacho e fotografa o material', async ({ page }) => {
  await entrar(page, 'vinicius')
  // Supervisor não tem a lista de separação.
  await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: 'Separação' })).toHaveCount(0)
  const numero = await pedir(page, 8)

  await trocar(page, 'carlos')
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: `Resplendor · ${numero}` }).click()
  const analise = page.getByRole('dialog', { name: numero })
  await expect(analise.getByText(/manda para a Separação do 211/)).toBeVisible()
  await analise.getByRole('button', { name: 'Aprovar', exact: true }).click()
  // Histórico da solicitação: criada e aprovada, com quem fez.
  await expect(analise.getByRole('region', { name: 'Histórico' }).getByText('Solicitação criada', { exact: true })).toBeVisible()
  await expect(analise.getByRole('region', { name: 'Histórico' }).getByText(/Carlos 211/)).toBeVisible()

  await trocar(page, 'gestao')
  await abrirMenu(page, 'Separação')
  const gaveta = page.getByRole('dialog', { name: 'Separação no 211' })
  await expect(gaveta.getByText(numero, { exact: true })).toBeVisible()
  await gaveta.getByRole('button', { name: /Por material/ }).click()
  await expect(gaveta.getByText(`RSP 8`)).toBeVisible()

  // Estoque de cada local lado a lado.
  await gaveta.getByRole('button', { name: 'Estoque de cada local, lado a lado' }).click()
  const matriz = page.getByRole('dialog', { name: 'estoque por local' })
  await matriz.getByLabel('Buscar material').fill('parafuso e2e log')
  await expect(matriz.getByRole('row', { name: new RegExp(MATERIAL) }).getByRole('cell').first()).toHaveText('50')
  await matriz.getByRole('button', { name: 'Fechar' }).click()

  await gaveta.getByRole('button', { name: /Por solicitação/ }).click()
  await gaveta.getByRole('button', { name: `Gerar despacho de ${numero}` }).click()
  const janela = page.getByRole('dialog', { name: numero })
  await janela.getByLabel('Veículo do despacho (placa)').fill('RTA2B09')
  await janela.getByRole('button', { name: 'Gerar despacho' }).click()
  const guia = page.getByRole('dialog', { name: /Guia de despacho DSP-\d{4}-\d{5}/ })
  await guia.getByRole('button', { name: 'Fechar' }).click()
  await expect(guia).toHaveCount(0)

  const despacho = page.getByRole('dialog', { name: /^DSP-\d{4}-\d{5}$/ })
  await despacho.getByLabel(/Fotos do material do despacho DSP-/).setInputFiles({ name: 'material.png', mimeType: 'image/png', buffer: PNG })
  await expect(despacho.getByRole('img', { name: /Foto 1 do material do despacho/ })).toBeVisible()
  const historico = despacho.getByRole('region', { name: 'Histórico' })
  await expect(historico.getByText('Despacho gerado', { exact: true })).toBeVisible()
  await expect(historico.getByText('Foto do material', { exact: true })).toBeVisible()
  expect(sql(`select count(*) from remessa_fotos f join remessas r on r.id = f.remessa_id join pedidos p on p.id = r.pedido_id where p.codigo = '${numero}';`)).toBe('1')
})

test('cancelamento com motivo padrão', async ({ page }) => {
  await entrar(page, 'vinicius')
  const numero = await pedir(page, 3)
  // O operador do 211 só vê o que a gestão aprovou: quem cancela a aguardando é a gestora.
  await trocar(page, 'gestao')
  await abrirMenu(page, 'Solicitações')
  await expect(page.getByRole('button', { name: `Resplendor · ${numero}` })).toHaveCount(0)
  await trocar(page, 'carlos')
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: `Resplendor · ${numero}` }).click()
  const analise = page.getByRole('dialog', { name: numero })
  await analise.getByRole('button', { name: 'Cancelar solicitação' }).click()
  await analise.getByLabel('Motivo do cancelamento').selectOption('Outro')
  await analise.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(analise.getByText(/precisa de explicação/)).toBeVisible()
  await analise.getByLabel('Motivo do cancelamento').selectOption('Solicitação duplicada')
  await analise.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await expect(analise).toHaveCount(0)
  expect(sql(`select motivo_cancelamento from pedidos where codigo = '${numero}';`)).toBe('Solicitação duplicada')
})

test('reserva que saiu do GDIS é arquivada pela gestora; o operador do 211 só consulta', async ({ page }) => {
  await entrar(page, 'gestao')
  await abrirMenu(page, 'Reservas')
  await page.getByRole('button', { name: /4500777/ }).click()
  await expect(page.getByRole('dialog', { name: '4500777' }).getByText(/Só consulta/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Arquivar (saiu do GDIS)' })).toHaveCount(0)

  await trocar(page, 'carlos')
  await abrirMenu(page, 'Reservas')
  await page.getByRole('button', { name: /4500777/ }).click()
  const gaveta = page.getByRole('dialog', { name: '4500777' })
  await gaveta.getByRole('button', { name: 'Arquivar (saiu do GDIS)' }).click()
  await expect(gaveta.getByLabel('Motivo do arquivamento')).toHaveValue('Reserva retirada do GDIS')
  await gaveta.getByRole('button', { name: 'Confirmar arquivamento' }).click()
  await expect(gaveta.getByText(/Arquivada em .* por Carlos 211: Reserva retirada do GDIS/)).toBeVisible()
  await expect(gaveta.getByRole('region', { name: 'Histórico' }).getByText('Reserva arquivada', { exact: true })).toBeVisible()
  expect(sql(`select motivo_arquivamento from reservas where numero = '4500777';`)).toBe('Reserva retirada do GDIS')

  await gaveta.getByRole('button', { name: 'Voltar para Reservas CEMIG' }).click()
  const lista = page.getByRole('dialog', { name: 'Reservas CEMIG' })
  await expect(lista.getByRole('button', { name: /4500777/ })).toHaveCount(0)
  await lista.getByRole('button', { name: /Arquivadas/ }).click()
  await expect(lista.getByRole('button', { name: /4500777/ })).toContainText('Reserva retirada do GDIS')
})

test('gestora pesquisa no log e baixa a planilha', async ({ page }) => {
  await entrar(page, 'carlos')
  await page.goto('/admin/logs')
  await expect(page.getByRole('heading', { name: 'Histórico', level: 1 })).toBeVisible()
  await page.getByLabel('Tipo').selectOption('solicitacao')
  await page.getByLabel('Buscar').fill('parafuso e2e log')
  await page.getByRole('button', { name: 'Pesquisar' }).click()
  const registros = page.getByRole('list', { name: 'Registros do log' })
  await expect(registros.getByText('Solicitação cancelada', { exact: true })).toBeVisible()
  await expect(registros.getByText('Aprovada e separada', { exact: true })).toBeVisible()
  await registros.getByRole('button', { name: /Ver 1 item/ }).first().click()
  await expect(registros.getByRole('table', { name: 'Itens do evento' }).first()).toContainText(MATERIAL)

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar planilha (CSV)' }).click()
  expect((await download).suggestedFilename()).toMatch(/^warefly-log-.*\.csv$/)

  // Motivos padrão na Administração.
  await page.getByRole('navigation', { name: 'Administração' }).getByRole('link', { name: 'Motivos' }).click()
  await page.getByRole('button', { name: 'Cancelamento da solicitação' }).click()
  await expect(page.getByLabel('Nome do motivo Solicitação duplicada')).toBeVisible()
})

test('histórico de inventários do local', async ({ page }) => {
  await entrar(page, 'carlos')
  await abrirMenu(page, 'Estoque')
  await page.getByRole('dialog', { name: 'Estoque por local' }).getByRole('button', { name: /Estoque central/ }).click()
  await page.getByRole('button', { name: 'Histórico de inventários' }).click()
  const janela = page.getByRole('dialog', { name: 'inventários de 211 Geral' })
  await expect(janela.getByText(/Inventário lançado em 211/).first()).toBeVisible()
})
