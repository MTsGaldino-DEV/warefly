import { expect, test, type Page } from '@playwright/test'
import { entrar, sql, USUARIOS } from './apoio'

// Início ligado ao Supabase local: o que a tela mostra vem do banco e o que ela grava volta para ele.
// Carlos é o responsável do 211 (gestora): aprova, despacha e atende retirada.

test.describe.configure({ mode: 'serial' })

test.beforeAll(() => {
  // Material com saldo inicial no 211 e em Resplendor, uma equipe com integrante de matrícula 52210
  // e uma solicitação de Resplendor ao 211 esperando análise.
  sql(`
    insert into materiais (codigo_sap, descricao, unidade) values ('880001', 'FITA ISOLANTE E2E', 'RL') on conflict do nothing;
    do $$
    declare
      v_carlos uuid := (select id from perfis where email = '${USUARIOS.carlos.email}');
      v_vini uuid := (select id from perfis where email = '${USUARIOS.vinicius.email}');
      v_mat uuid := (select id from materiais where codigo_sap = '880001');
      v_211 uuid := (select id from almoxarifados where codigo = '211');
      v_rsp uuid := (select id from almoxarifados where codigo = 'RSP');
      v_aju uuid;
      v_eq uuid;
      v_ped uuid;
    begin
      insert into ajustes (almox_id, tipo, justificativa, data_ocorrencia, registrado_por) values (v_211, 'implantacao', 'E2E', fn_hoje(), v_carlos) returning id into v_aju;
      insert into movimentacoes (almox_id, material_id, quantidade, tipo, data_ocorrencia, ajuste_id, criado_por) values (v_211, v_mat, 50, 'saldo_inicial', fn_hoje(), v_aju, v_carlos);
      insert into ajustes (almox_id, tipo, justificativa, data_ocorrencia, registrado_por) values (v_rsp, 'implantacao', 'E2E', fn_hoje(), v_carlos) returning id into v_aju;
      insert into movimentacoes (almox_id, material_id, quantidade, tipo, data_ocorrencia, ajuste_id, criado_por) values (v_rsp, v_mat, 5, 'saldo_inicial', fn_hoje(), v_aju, v_carlos);

      insert into equipes (codigo_zeus, nome, grupo_id, integrantes, frota, ativa)
      select 99001, 'MOTO E2E', id, 'Victor', 'RTA2B09', true from grupos where nome = 'Kesia' returning id into v_eq;
      insert into equipe_locais (equipe_id, almox_id, liberado_por) values (v_eq, v_211, v_carlos);
      update perfis set matricula = '52210' where email = '${USUARIOS.victor.email}';
      insert into equipe_membros (equipe_id, colaborador_id, vinculado_por) select v_eq, id, v_carlos from perfis where email = '${USUARIOS.victor.email}';

      insert into pedidos (solicitante_id, status, criado_por, solicitado_em) values (v_rsp, 'solicitado', v_vini, now()) returning id into v_ped;
      insert into pedido_itens (pedido_id, material_id, qtd_solicitada) values (v_ped, v_mat, 10);
    end $$;
  `)
})

async function saldo211(): Promise<number> {
  return Number(sql(`select coalesce(sum(quantidade), 0) from movimentacoes m join materiais x on x.id = m.material_id join almoxarifados a on a.id = m.almox_id where x.codigo_sap = '880001' and a.codigo = '211';`))
}

async function abrirMenu(page: Page, nome: string) {
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: nome }).click()
}

test('voltar só aparece dentro de uma base e leva ao mapa geral', async ({ page }) => {
  await entrar(page, 'carlos')
  const voltar = page.getByRole('button', { name: 'Voltar ao mapa geral' })
  await expect(page.getByText(/11 sub-bases em 4 grupos/)).toBeVisible()
  await expect(voltar).toHaveCount(0)

  await page.locator('.react-flow__node-base', { hasText: 'Resplendor' }).click()
  await expect(page.locator('.barra-base-titulo')).toContainText('RSP · Resplendor')
  // Um voltar no cabeçalho, ao lado do título, e o da barra da base.
  await expect(page.locator('.armazem-titulo').getByRole('button', { name: 'Voltar ao mapa geral' })).toBeVisible()
  await page.locator('.armazem-titulo').getByRole('button', { name: 'Voltar ao mapa geral' }).click()
  await expect(voltar).toHaveCount(0)
  await expect(page.locator('.react-flow__node-base', { hasText: 'Resplendor' })).toBeVisible()
})

test('estoque, equipes e solicitações vêm do banco', async ({ page }) => {
  await entrar(page, 'carlos')

  await abrirMenu(page, 'Estoque')
  await page.getByRole('dialog', { name: 'Estoque por local' }).getByRole('button', { name: /Estoque central/ }).click()
  const gaveta = page.getByRole('dialog', { name: '211 Geral' })
  await expect(gaveta.getByText('FITA ISOLANTE E2E')).toBeVisible()
  await expect(gaveta.locator('.linha-estoque', { hasText: 'FITA ISOLANTE E2E' }).locator('.saldo')).toHaveText(/^50\s*RL$/)
  await page.keyboard.press('Escape')

  await abrirMenu(page, 'Equipes')
  await page.getByLabel('Buscar equipe').fill('MOTO E2E')
  await expect(page.getByRole('button', { name: /MOTO E2E/ })).toContainText('Victor')
  await page.keyboard.press('Escape')

  await abrirMenu(page, 'Solicitações')
  await expect(page.getByRole('button', { name: /Resplendor · SOL-\d{4}-\d{5}/ })).toBeVisible()
})

test('gestora aprova a solicitação e gera o despacho; o saldo do 211 sai', async ({ page }) => {
  await entrar(page, 'carlos')
  await abrirMenu(page, 'Solicitações')
  await page.getByRole('button', { name: /Resplendor · SOL-\d{4}-\d{5}/ }).click()
  const janela = page.getByRole('dialog', { name: /^SOL-\d{4}-\d{5}$/ })
  await expect(janela.getByLabel(/Quantidade aprovada de FITA ISOLANTE E2E \(até 10\)/)).toHaveValue('10')
  // A gestora aprova; como também opera o 211, despacha em seguida o aprovado.
  await janela.getByRole('button', { name: 'Aprovar', exact: true }).click()
  await expect(janela.getByText('Aprovada e separada', { exact: true }).first()).toBeVisible()
  await janela.getByRole('button', { name: 'Gerar despacho' }).click()

  // Abre a guia do despacho para imprimir; fechando, fica a janela do despacho.
  const guia = page.getByRole('dialog', { name: /Guia de despacho DSP-\d{4}-\d{5}/ })
  await expect(guia).toBeVisible()
  await guia.getByRole('button', { name: 'Fechar' }).click()
  await expect(guia).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: /^DSP-\d{4}-\d{5}$/ })).toContainText('Resplendor')
  expect(await saldo211()).toBe(40)
  expect(sql(`select status from pedidos;`)).toBe('em_transito')
})

test('retirada no balcão grava no banco e fica pendente até anexar o termo assinado', async ({ page }) => {
  await entrar(page, 'carlos')
  await page.getByRole('tab', { name: /Retirada no local/ }).click()
  await page.getByRole('button', { name: 'Nova retirada' }).click()
  await page.getByLabel('Matrícula de quem está retirando').fill('52210')
  await expect(page.getByText(/MOTO E2E/).first()).toBeVisible()
  await page.getByPlaceholder('Adicionar material: digite nome ou código').fill('fita')
  await page.getByRole('option', { name: /FITA ISOLANTE E2E/ }).click()
  await page.getByLabel('Quantidade de FITA ISOLANTE E2E').fill('3')
  await page.getByRole('button', { name: 'Registrar e imprimir termo' }).click()

  const termo = page.getByRole('dialog', { name: /Termo de retirada DSP-\d{4}-\d{5}/ })
  await expect(termo).toBeVisible()
  await expect(termo).toContainText('Victor')
  await termo.getByRole('button', { name: 'Fechar' }).click()
  await expect(termo).toHaveCount(0)
  expect(await saldo211()).toBe(37)
  expect(sql(`select retirado_por_nome || ' ' || retirado_por_matricula from saidas;`)).toBe('Victor 52210')

  const janela = page.getByRole('dialog', { name: /^DSP-\d{4}-\d{5}$/ })
  await expect(janela.getByText('Falta anexar a guia assinada')).toBeVisible()
  await janela.getByLabel(/Arquivo da guia assinada/).setInputFiles({ name: 'termo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%e2e\n') })
  await expect(janela.getByText(/PDF anexada por Carlos 211/)).toBeVisible()
  await expect(janela.getByText('Concluída')).toBeVisible()
  expect(sql(`select count(*) from guias_assinadas;`)).toBe('1')
})
