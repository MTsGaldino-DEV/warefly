import { expect, test, type Page } from '@playwright/test'
import { entrar, sair, sql, USUARIOS, xlsx, type Quem } from './apoio'

// Passo 2 do MVP no Início: solicitação da base com separado, despacho sem solicitação,
// contagem de inventário, reservas CEMIG e base de origem da equipe.
// Vinícius supervisiona RSP e AIM; Carlos é a gestora (responsável do 211); Gil é o operador do 211.

const MATERIAL = 'CONECTOR E2E PASSO 2'

test.describe.configure({ mode: 'serial' })

test.beforeAll(() => {
  sql(`
    insert into materiais (codigo_sap, descricao, unidade) values ('880002', '${MATERIAL}', 'PC') on conflict do nothing;
    do $$
    declare
      v_carlos uuid := (select id from perfis where email = '${USUARIOS.carlos.email}');
      v_aju uuid;
    begin
      insert into ajustes (almox_id, tipo, justificativa, data_ocorrencia, registrado_por)
      values ((select id from almoxarifados where codigo = '211'), 'implantacao', 'E2E passo 2', fn_hoje(), v_carlos) returning id into v_aju;
      insert into movimentacoes (almox_id, material_id, quantidade, tipo, data_ocorrencia, ajuste_id, criado_por)
      values ((select id from almoxarifados where codigo = '211'), (select id from materiais where codigo_sap = '880002'), 30, 'saldo_inicial', fn_hoje(), v_aju, v_carlos);
    end $$;
  `)
})

const disponivel = () => Number(sql(`select interno.fn_disponivel((select id from almoxarifados where codigo = '211'), (select id from materiais where codigo_sap = '880002'));`))
const saldo = (local: string) =>
  Number(sql(`select coalesce(sum(quantidade), 0) from movimentacoes where almox_id = (select id from almoxarifados where codigo = '${local}') and material_id = (select id from materiais where codigo_sap = '880002');`))

/** Sai e entra como outra pessoa. */
async function trocar(page: Page, quem: Quem) {
  await sair(page)
  await entrar(page, quem)
}

async function abrirMenu(page: Page, nome: string) {
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: nome }).click()
}

async function adicionarMaterial(page: Page, rotuloBusca: string) {
  await page.getByLabel(rotuloBusca).fill('conector e2e')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
}

test('supervisor pede ao 211; a gestora aprova e separa, depois despacha com o veículo', async ({ page }) => {
  await entrar(page, 'vinicius')
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: 'Nova solicitação ao 211' }).click()
  const nova = page.getByRole('dialog', { name: 'nova solicitação' })
  await expect(nova.getByLabel('Base que está pedindo')).toHaveValue('RSP')
  await adicionarMaterial(page, 'Buscar material para pedir')
  await nova.getByLabel(`Quantidade de ${MATERIAL}`).fill('12')
  await nova.getByRole('button', { name: 'Enviar solicitação ao 211' }).click()
  await expect(nova.getByText(/Solicitação SOL-\d{4}-\d{5} enviada/)).toBeVisible()
  // Supervisor acompanha, mas não aprova.
  await nova.getByRole('button', { name: /Abrir SOL-/ }).click()
  const analiseBase = page.getByRole('dialog', { name: /^SOL-\d{4}-\d{5}$/ })
  await expect(analiseBase.getByText('Aguardando a aprovação da gestão do almoxarifado.')).toBeVisible()
  await expect(analiseBase.getByRole('button', { name: 'Aprovar', exact: true })).toHaveCount(0)

  const numero = sql(`select codigo from pedidos where status = 'solicitado' order by codigo desc limit 1;`)
  await trocar(page, 'carlos')
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: `Resplendor · ${numero}` }).click()
  const analise = page.getByRole('dialog', { name: /^SOL-\d{4}-\d{5}$/ })
  await expect(analise.getByLabel(`Quantidade aprovada de ${MATERIAL} (até 12)`)).toHaveValue('12')
  await analise.getByRole('button', { name: 'Aprovar', exact: true }).click()
  await expect(analise.getByText('Aprovada e separada', { exact: true }).first()).toBeVisible()
  expect(disponivel()).toBe(18)
  expect(saldo('211')).toBe(30)

  await analise.getByLabel('Veículo do despacho (placa)').fill('qxp4e21')
  await analise.getByRole('button', { name: 'Gerar despacho' }).click()
  const guia = page.getByRole('dialog', { name: /Guia de despacho DSP-\d{4}-\d{5}/ })
  await expect(guia).toBeVisible()
  await guia.getByRole('button', { name: 'Fechar' }).click()
  await expect(guia).toHaveCount(0)
  expect(saldo('211')).toBe(18)
  expect(disponivel()).toBe(18)
  expect(sql(`select veiculo from remessas where codigo = (select max(codigo) from remessas);`)).toBe('QXP4E21')
})

test('operador do 211 despacha para a base sem solicitação e anexa a guia assinada', async ({ page }) => {
  await entrar(page, 'gestao')
  await page.getByRole('tab', { name: /Para bases/ }).click()
  await page.getByRole('button', { name: 'Novo despacho para base' }).click()
  const janela = page.getByRole('dialog', { name: 'novo despacho' })
  await janela.getByLabel('Base de destino').selectOption('AIM')
  await janela.getByPlaceholder('Adicionar material: digite nome ou código').fill('conector e2e')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
  await janela.getByLabel(`Quantidade de ${MATERIAL}`).fill('5')
  await janela.getByRole('button', { name: /Gerar despacho e imprimir guia/ }).click()

  const guia = page.getByRole('dialog', { name: /Guia de despacho DSP-\d{4}-\d{5}/ })
  await expect(guia).toBeVisible()
  await guia.getByRole('button', { name: 'Fechar' }).click()
  await expect(guia).toHaveCount(0)
  expect(saldo('211')).toBe(13)
  expect(sql(`select tipo from remessas where codigo = (select max(codigo) from remessas);`)).toBe('despacho')

  const despacho = page.getByRole('dialog', { name: /^DSP-\d{4}-\d{5}$/ })
  await despacho.getByLabel(/Arquivo da guia assinada da DSP-/).setInputFiles({ name: 'guia.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]) })
  await expect(despacho.getByText(/Foto anexada por Gil Gestão/)).toBeVisible()
})

test('contagem de inventário: só a gestora conta; o supervisor só consulta', async ({ page }) => {
  const abrirContagem = async () => {
    await abrirMenu(page, 'Estoque')
    await page.getByRole('dialog', { name: 'Estoque por local' }).getByRole('button', { name: /Resplendor/ }).click()
    await page.getByRole('dialog', { name: 'Resplendor' }).getByRole('button', { name: /Contagem/ }).click()
    return page.getByRole('dialog', { name: 'contagem de Resplendor' })
  }

  await entrar(page, 'carlos')
  let janela = await abrirContagem()
  await janela.getByRole('button', { name: 'Abrir contagem de Resplendor' }).click()
  await expect(janela.getByText('Contagem aberta.')).toBeVisible()

  await trocar(page, 'vinicius')
  janela = await abrirContagem()
  await expect(janela.getByRole('heading', { name: /Contagem INV-\d{4}-\d{5}/ })).toBeVisible()
  await expect(page.getByLabel('Adicionar material à contagem')).toHaveCount(0)
  await expect(janela.getByRole('button', { name: 'Enviar para aprovação' })).toHaveCount(0)

  await trocar(page, 'carlos')
  janela = await abrirContagem()
  await adicionarMaterial(page, 'Adicionar material à contagem')
  await janela.getByLabel(`Quantidade contada de ${MATERIAL}`).fill('4')
  await janela.getByRole('button', { name: 'Enviar para aprovação' }).click()
  await expect(janela.getByText('Contagem enviada para aprovação.')).toBeVisible()
  await janela.getByRole('button', { name: 'Aprovar e ajustar o saldo' }).click()
  await expect(janela.getByText(/Contagem aprovada/)).toBeVisible()
  expect(saldo('RSP')).toBe(4)
})

test('gestora importa a planilha de reservas do SAP; supervisor não vê reservas', async ({ page }) => {
  await entrar(page, 'carlos')
  await abrirMenu(page, 'Reservas')
  await page.getByRole('button', { name: 'Importar planilha do SAP' }).click()
  const janela = page.getByRole('dialog', { name: 'importar reservas' })
  await janela.getByLabel('Planilha de reservas').setInputFiles(
    xlsx('reservas.xlsx', [
      ['Reserva', 'Material', 'Texto breve material', 'Qtd.necessária', 'Qtd.retirada', 'UMR', 'Data necessidade'],
      [4500999, 880002, MATERIAL, 100, 40, 'PC', '01.09.2026'],
      [4500999, 880099, 'Luva isolante E2E', 10, 0, 'PC', '01.09.2026'],
    ]),
  )
  await expect(janela.getByText('materiais novos no catálogo')).toBeVisible()
  await janela.getByRole('button', { name: 'Importar 2 itens' }).click()
  await expect(janela.getByText('Reservas importadas.')).toBeVisible()
  await janela.getByRole('button', { name: 'Fechar' }).click()
  await expect(page.getByRole('button', { name: /4500999/ })).toContainText('2 de 2 materiais com saldo')
  expect(sql(`select descricao from materiais where codigo_sap = '880099';`)).toBe('LUVA ISOLANTE E2E')

  await trocar(page, 'vinicius')
  await expect(page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: 'Reservas' })).toHaveCount(0)
})

test('gestora define a base de origem da equipe', async ({ page }) => {
  await entrar(page, 'carlos')
  await abrirMenu(page, 'Equipes')
  await page.getByLabel('Buscar equipe').fill('MOTO E2E')
  await page.getByRole('button', { name: /MOTO E2E/ }).click()
  const janela = page.getByRole('dialog', { name: 'equipe' })
  await janela.getByLabel('Base de origem (onde a equipe inicia a jornada)').selectOption('211')
  await expect(janela.getByText(/base de origem 211 Geral/)).toBeVisible()
  expect(sql(`select a.codigo from equipes e join almoxarifados a on a.id = e.origem_id where e.nome = 'MOTO E2E';`)).toBe('211')
})
