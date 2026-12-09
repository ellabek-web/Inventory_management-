import { expect, test, type Page } from '@playwright/test'

const email = process.env.E2E_EMAIL ?? 'elias@gmail.com'
const password = process.env.E2E_PASSWORD
const businessName = process.env.E2E_BUSINESS ?? 'Elias Plc'

async function signInAsAdmin(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password').fill(password!)
  await page.getByLabel('Business').fill(businessName)
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL(/\/$/)
}

test('unauthenticated users see the login screen', async ({ page }) => {
  await page.goto('/')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test.describe('authenticated admin workspace', () => {
  test('admin can sign in and navigate core modules', async ({ page }) => {
    test.skip(!password, 'Set E2E_PASSWORD to run authenticated tests.')

    await signInAsAdmin(page)
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await expect(page.getByText('Inventory value')).toBeVisible()

    const modules = [
      ['Products', 'Products'],
      ['Warehouses', 'Warehouses'],
      ['Purchases', 'Purchases'],
      ['Sales', 'Sales'],
      ['Stock control', 'Stock control'],
      ['Reports', 'Reports'],
      ['Users', 'Users'],
    ] as const

    for (const [linkName, headingName] of modules) {
      await page.getByRole('link', { name: linkName }).click()
      await expect(page.locator('.topbar h1')).toHaveText(headingName)
    }
  })

  test('admin can open the sale payment form', async ({ page }) => {
    test.skip(!password, 'Set E2E_PASSWORD to run authenticated tests.')

    await signInAsAdmin(page)
    await page.getByRole('link', { name: 'Sales' }).click()

    await expect(page.locator('.topbar h1')).toHaveText('Sales')
    const paymentButton = page.getByRole('button', { name: 'Payment' }).first()
    if (await paymentButton.count()) {
      await paymentButton.click()
      await expect(page.getByRole('heading', { name: 'Record payment' })).toBeVisible()
    } else {
      await expect(page.getByText('No sales found')).toBeVisible()
    }
  })

  test('admin can complete multi-item purchase, sale, payment, transfer, and stock adjustment workflow', async ({ page }) => {
    test.skip(!password, 'Set E2E_PASSWORD to run authenticated tests.')
    test.setTimeout(60000)

    const suffix = String(Date.now()).slice(-6)
    const wh1Code = `W1-${suffix}`
    const wh2Code = `W2-${suffix}`
    const wh1Name = `Main E2E ${suffix}`
    const wh2Name = `Branch E2E ${suffix}`
    const sku1 = `SKU1-${suffix}`
    const sku2 = `SKU2-${suffix}`
    const prod1Name = `Item One ${suffix}`
    const prod2Name = `Item Two ${suffix}`
    const poRef = `PO-E2E-${suffix}`
    const soRef = `SO-E2E-${suffix}`
    const customerPhone = '0911556677'
    const adjNote = `Cycle count verification ${suffix}`

    await signInAsAdmin(page)

    // 1. Create two warehouses
    await page.getByRole('link', { name: 'Warehouses' }).click()
    await expect(page.locator('.topbar h1')).toHaveText('Warehouses')

    for (const [name, code] of [[wh1Name, wh1Code], [wh2Name, wh2Code]] as const) {
      await page.getByRole('button', { name: '+ Add warehouse' }).click()
      await page.getByLabel('Warehouse name').fill(name)
      await page.getByLabel('Code').fill(code)
      await page.getByRole('button', { name: 'Save warehouse' }).click()
      await expect(page.getByText(name)).toBeVisible()
    }

    // 2. Create two products
    await page.getByRole('link', { name: 'Products' }).click()
    await expect(page.locator('.topbar h1')).toHaveText('Products')

    for (const [name, sku, cost, price] of [
      [prod1Name, sku1, '10', '20'],
      [prod2Name, sku2, '15', '30'],
    ] as const) {
      await page.getByRole('button', { name: '+ Add product' }).click()
      await page.getByLabel('Product name').fill(name)
      await page.getByLabel('SKU').fill(sku)
      await page.getByLabel('Unit cost').fill(cost)
      await page.getByLabel('Selling price').fill(price)
      await page.getByRole('button', { name: 'Save product' }).click()
      await expect(page.getByText(name)).toBeVisible()
    }

    // 3. Create multi-item purchase draft & receive into Warehouse 1
    await page.getByRole('link', { name: 'Purchases' }).click()
    await expect(page.locator('.topbar h1')).toHaveText('Purchases')

    await page.getByRole('button', { name: '+ New purchase' }).click()
    await page.getByLabel('Reference').fill(poRef)
    await page.getByLabel('Supplier name').fill('E2E Supplier Ltd')

    await page.getByRole('button', { name: '+ Add item' }).click()
    const purchaseRows = page.locator('.create-form .line-item-row')
    await expect(purchaseRows).toHaveCount(2)

    await purchaseRows.nth(0).getByLabel('Product').selectOption({ label: `${prod1Name} · ${sku1}` })
    await purchaseRows.nth(0).getByLabel('Quantity').fill('10')
    await purchaseRows.nth(0).getByLabel('Unit cost').fill('10')

    await purchaseRows.nth(1).getByLabel('Product').selectOption({ label: `${prod2Name} · ${sku2}` })
    await purchaseRows.nth(1).getByLabel('Quantity').fill('10')
    await purchaseRows.nth(1).getByLabel('Unit cost').fill('15')

    await page.getByRole('button', { name: 'Save draft' }).click()

    const purchaseRow = page.locator('tbody tr', { hasText: poRef })
    await expect(purchaseRow).toBeVisible()
    await purchaseRow.locator('select').selectOption({ label: wh1Code })
    await purchaseRow.getByRole('button', { name: 'Receive' }).click()
    await expect(purchaseRow.getByText('Received')).toBeVisible()

    // 4. Create multi-item sale draft with customerPhone, verify details, complete & pay
    await page.getByRole('link', { name: 'Sales' }).click()
    await expect(page.locator('.topbar h1')).toHaveText('Sales')

    await page.getByRole('button', { name: '+ New sale' }).click()
    await page.getByLabel('Reference').fill(soRef)
    await page.getByLabel('Customer name').fill('E2E Customer')
    await page.getByLabel('Customer phone').fill(customerPhone)
    await page.locator('.create-form').getByLabel('Warehouse').selectOption({ label: `${wh1Name} · ${wh1Code}` })

    await page.getByRole('button', { name: '+ Add item' }).click()
    const saleRows = page.locator('.create-form .line-item-row')
    await expect(saleRows).toHaveCount(2)

    await saleRows.nth(0).getByLabel('Product').selectOption({ label: `${prod1Name} · ${sku1}` })
    await saleRows.nth(0).getByLabel('Quantity').fill('2')
    await saleRows.nth(0).getByLabel('Unit price').fill('20')

    await saleRows.nth(1).getByLabel('Product').selectOption({ label: `${prod2Name} · ${sku2}` })
    await saleRows.nth(1).getByLabel('Quantity').fill('1')
    await saleRows.nth(1).getByLabel('Unit price').fill('30')

    await page.getByRole('button', { name: 'Save draft' }).click()

    const saleRow = page.locator('tbody tr', { hasText: soRef })
    await expect(saleRow).toBeVisible()

    // Verify customerPhone appears in Sale detail modal
    await saleRow.getByRole('button', { name: 'Details' }).click()
    await expect(page.getByRole('dialog')).toContainText(customerPhone)
    await page.getByRole('button', { name: 'Close details' }).click()

    // Complete sale and record full payment
    await saleRow.getByRole('button', { name: 'Complete' }).click()
    await expect(saleRow.getByText('Completed')).toBeVisible()

    await saleRow.getByRole('button', { name: 'Payment' }).click()
    await expect(page.getByRole('heading', { name: 'Record payment' })).toBeVisible()
    await page.getByRole('button', { name: 'Record payment' }).click()
    await expect(saleRow.getByText('Paid')).toBeVisible()

    // 5. Transfer stock between warehouses and record stock adjustment with Note
    await page.getByRole('link', { name: 'Stock control' }).click()
    await expect(page.locator('.topbar h1')).toHaveText('Stock control')

    const transferPanel = page.locator('section.create-form', { hasText: 'Transfer between warehouses' })
    await transferPanel.getByLabel('Product').selectOption({ label: prod1Name })
    await transferPanel.getByLabel('From').selectOption({ label: wh1Name })
    await transferPanel.getByLabel('To').selectOption({ label: wh2Name })
    await transferPanel.getByLabel('Quantity').fill('3')
    await transferPanel.getByLabel('Reference').fill(`TRF-${suffix}`)
    await transferPanel.getByRole('button', { name: 'Record transfer' }).click()

    const adjustPanel = page.locator('section.create-form', { hasText: 'Adjust stock' })
    await adjustPanel.getByLabel('Product').selectOption({ label: prod1Name })
    await adjustPanel.getByLabel('Warehouse').selectOption({ label: wh2Name })
    await adjustPanel.getByLabel('Direction').selectOption('Increase')
    await adjustPanel.getByLabel('Quantity').fill('2')
    await adjustPanel.getByLabel('Reference').fill(`ADJ-${suffix}`)
    await adjustPanel.getByLabel('Note').fill(adjNote)
    await adjustPanel.getByRole('button', { name: 'Record adjustment' }).click()

    // Verify adjustment note is visible in the Movement ledger
    await expect(page.locator('.movement-panel')).toContainText(adjNote)
  })
})
