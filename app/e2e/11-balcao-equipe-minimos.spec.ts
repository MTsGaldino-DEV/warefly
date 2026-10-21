import { expect, test, type Page } from '@playwright/test'
import { entrar, sql } from './apoio'

// Fim do passo 2: retirada do supervisor no balcão do 211 (spec 4.1), cadastro de
// equipe pela tela nova e mínimos (estoque mínimo do local e kit do carro).
// Vinícius supervisiona RSP e AIM; Carlos é a gestora; Gil (gestao) é o operador do 211.

const MATERIAL = 'LUVA E2E BALCAO'

test.describe.configure({ mode: 'serial' })

test.beforeAll(() => {
  sql(`
    insert into materiais (codigo_sap, descricao, unidade) values ('880020', '${MATERIAL}', 'PC') on conflict do nothing;
    select set_config('request.jwt.claims', json_build_object('sub', (select id from perfis where email = 'carlos@warefly.test'), 'role', 'authenticated')::text, false);
    select rpc_registrar_ajuste((select id from almoxarifados where codigo = '211'), 'inventario', 'E2E balcão',
      jsonb_build_array(jsonb_build_object('material_id', (select id from materiais where codigo_sap = '880020'), 'qtd_contada', 40)));
    select set_config('request.jwt.claims', '', false);
    insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'colab.e2e@warefly.test',
            '{"nome":"Colaborador E2E"}', '{"nome":"Colaborador E2E"}');
    update perfis set matricula = '58001', matricula_cemig = 'e58001' where email = 'colab.e2e@warefly.test';
  `)
})

async function abrirMenu(page: Page, nome: string) {
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: nome }).click()
}

const saldo = (local: string) =>
  Number(sql(`select coalesce(sum(quantidade), 0) from movimentacoes where almox_id = (select id from almoxarifados where codigo = '${local}') and material_id = (select id from materiais where codigo_sap = '880020');`))

test('supervisor retira no balcão do 211: entra direto na base e fica até a guia', async ({ page }) => {
  await entrar(page, 'gestao')
  await page.getByRole('tab', { name: /Para bases/ }).click()
  await page.getByRole('button', { name: 'Novo despacho para base' }).click()
  const janela = page.getByRole('dialog', { name: 'novo despacho' })
  await janela.getByRole('button', { name: 'Supervisor leva no balcão' }).click()
  await janela.getByLabel('Base de destino').selectOption('RSP')
  await janela.getByLabel('Quem leva (supervisor ou operador de base)').selectOption({ label: 'Vinícius' })
  await janela.getByPlaceholder('Adicionar material: digite nome ou código').fill('luva e2e balcao')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
  await janela.getByLabel(`Quantidade de ${MATERIAL}`).fill('6')
  await janela.getByRole('button', { name: /Lançar retirada e imprimir guia/ }).click()

  const guia = page.getByRole('dialog', { name: /Guia de despacho DSP-\d{4}-\d{5}/ })
  await guia.getByRole('button', { name: 'Fechar' }).click()
  await expect(guia).toHaveCount(0)
  expect(saldo('211')).toBe(34)
  expect(saldo('RSP')).toBe(6)
  expect(sql(`select status from remessas where portador_id is not null order by codigo desc limit 1;`)).toBe('encerrada')

  const despacho = page.getByRole('dialog', { name: /^DSP-\d{4}-\d{5}$/ })
  await expect(despacho.getByText('Retirado no balcão', { exact: true })).toBeVisible()
  await expect(despacho.locator('.linha-tempo').getByText(/Vinícius levou/)).toBeVisible()
  await expect(despacho.getByText('Falta anexar', { exact: true })).toBeVisible()
  await despacho.getByRole('button', { name: 'Fechar' }).click()
  // Sem a guia, fica no painel; não é caminhão a caminho.
  await expect(page.getByRole('tabpanel', { name: 'Para bases' }).getByText('Balcão · falta guia')).toBeVisible()
})

test('gestora cadastra equipe pela tela nova com origem, placa e integrante', async ({ page }) => {
  await entrar(page, 'carlos')
  await abrirMenu(page, 'Equipes')
  await page.getByRole('button', { name: 'Nova equipe' }).click()
  const janela = page.getByRole('dialog', { name: 'nova equipe' })
  await janela.getByLabel('Código Zeus *').fill('990777')
  await janela.getByLabel('Nome ou código *').fill('MULT RSP E2E')
  await janela.getByLabel('Tipo *').selectOption('Moto/Multifuncional')
  await janela.getByLabel('Grupo (supervisor) *').selectOption('Vinícius')
  await janela.getByPlaceholder('Digite a matrícula e tecle Enter').fill('58001')
  await janela.getByPlaceholder('Digite a matrícula e tecle Enter').press('Enter')
  await expect(janela.getByText('Colaborador E2E', { exact: true })).toBeVisible()
  await janela.getByLabel('Base de origem (onde a equipe inicia a jornada) *').selectOption('RSP')
  await janela.getByLabel('Placa do veículo *').fill('rta2b09')
  await janela.getByRole('button', { name: 'Cadastrar equipe' }).click()
  await expect(janela.getByText('Equipe salva')).toBeVisible()

  expect(sql(`select a.codigo || ' ' || e.frota from equipes e join almoxarifados a on a.id = e.origem_id where e.codigo_zeus = 990777;`)).toBe('RSP RTA2B09')
  expect(sql(`select p.matricula from equipe_membros m join perfis p on p.id = m.colaborador_id join equipes e on e.id = m.equipe_id where e.codigo_zeus = 990777 and m.fim is null;`)).toBe('58001')
})

test('supervisor não vê o botão de cadastrar equipe', async ({ page }) => {
  await entrar(page, 'vinicius')
  await abrirMenu(page, 'Equipes')
  await expect(page.getByRole('button', { name: 'Nova equipe' })).toHaveCount(0)
})

test('gestora define o estoque mínimo da base e o kit do carro', async ({ page }) => {
  await entrar(page, 'carlos')
  await page.goto('/admin/minimos')
  await expect(page.getByRole('heading', { name: 'Mínimos', level: 1 })).toBeVisible()
  await page.getByLabel('Local').selectOption({ label: 'RSP · Resplendor' })
  await page.getByLabel('Adicionar material').fill('luva e2e balcao')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
  await page.getByLabel('Quantidade mínima').fill('50')
  await page.getByRole('button', { name: 'Gravar mínimos' }).click()
  await expect(page.getByText('Mínimos gravados.')).toBeVisible()
  expect(sql(`select qtd from minimos_local where almox_id = (select id from almoxarifados where codigo = 'RSP');`)).toBe('50.000')

  await page.getByLabel('O que definir').selectOption('kit')
  await page.getByLabel('Tipo de equipe').selectOption('Moto')
  await page.getByLabel('Adicionar material').fill('luva e2e balcao')
  await page.getByRole('option', { name: new RegExp(MATERIAL) }).click()
  await page.getByLabel('Quantidade mínima').fill('2')
  await page.getByRole('button', { name: 'Gravar mínimos' }).click()
  await expect(page.getByText('Mínimos gravados.')).toBeVisible()
  expect(sql(`select qtd from kit_minimo where tipo = 'moto';`)).toBe('2.000')

  // RSP tem 6 e mínimo 50: no estoque da base o material fica abaixo do mínimo.
  await page.goto('/')
  await abrirMenu(page, 'Estoque')
  await page.getByRole('dialog', { name: 'Estoque por local' }).getByRole('button', { name: /Resplendor/ }).click()
  const base = page.getByRole('dialog', { name: 'Resplendor' })
  await expect(base.locator('.linha-estoque').filter({ hasText: MATERIAL })).toContainText('mínimo 50')
})
