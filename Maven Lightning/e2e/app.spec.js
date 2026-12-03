import { test, expect } from '@playwright/test'

let dialogs
let pageErrors

test.beforeEach(async ({ page }) => {
  dialogs = []
  pageErrors = []
  page.on('dialog', async (d) => {
    dialogs.push(d.message())
    await d.dismiss()
  })
  page.on('pageerror', (e) => pageErrors.push(e.message))
  await page.goto('/')
})

test.afterEach(() => {
  // House rules: no alert boxes, no uncaught errors.
  expect(dialogs).toEqual([])
  expect(pageErrors).toEqual([])
})

const nav = (page, name) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name })

test('token warning strip sits on the page and reconnect clears it', async ({ page }) => {
  const strip = page.getByTestId('strip-token')
  await expect(strip).toContainText('expires in 5 days')
  await strip.getByRole('button', { name: 'Reconnect' }).click()
  await expect(strip).toBeHidden()
  await expect(page.getByTestId('toast').filter({ hasText: 'Reconnected' })).toBeVisible()
})

test('compose, preview with caption truncation, and submit for approval', async ({ page }) => {
  await expect(page.getByTestId('badge-queue')).toHaveText('1')
  await page.getByRole('button', { name: 'Patio', exact: true }).click()
  const caption = 'Patio season is not over yet. Grab a blanket, grab a cortado, and come sit in the last of the autumn sun with us this weekend. #patio'
  await page.getByTestId('caption').fill(caption)

  const preview = page.getByTestId('preview')
  await expect(preview.getByTestId('preview-caption')).not.toContainText('#patio')
  await preview.getByRole('button', { name: 'more' }).click()
  await expect(preview.getByTestId('preview-caption')).toContainText('#patio')
  await expect(page.getByTestId('tile-ghost')).toBeVisible()

  await page.getByTestId('submit').click()
  await expect(page.getByTestId('toast').filter({ hasText: 'Sent for approval' })).toBeVisible()
  await expect(page.getByTestId('tile-ghost')).toHaveCount(0)
  await expect(page.getByTestId('badge-queue')).toHaveText('2')

  await nav(page, 'Queue').click()
  const row = page.locator('.q-row', { hasText: 'Patio' }).filter({ hasText: 'Needs approval' })
  await expect(row).toBeVisible()
})

test('invalid posts show errors on the page, not in a dialog', async ({ page }) => {
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('form-errors')).toContainText('Choose media')

  await page.getByRole('button', { name: 'Cold brew', exact: true }).click()
  const tags = Array.from({ length: 31 }, (_, i) => `#tag${i}`).join(' ')
  await page.getByTestId('caption').fill(tags)
  await expect(page.getByTestId('caption-count')).toHaveClass(/over/)
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('form-errors')).toContainText('31 hashtags')
  await expect(page.getByTestId('badge-queue')).toHaveText('1')
})

test('dragging one upcoming tile onto another swaps their publish times', async ({ page }) => {
  const a = page.getByTestId('tile-p-up-1')
  const b = page.getByTestId('tile-p-up-2')
  const aTime = await a.getAttribute('data-scheduled')
  const bTime = await b.getAttribute('data-scheduled')
  await a.dragTo(b)
  await expect(page.getByTestId('toast').filter({ hasText: 'Swapped publish times' })).toBeVisible()
  await expect(page.getByTestId('tile-p-up-1')).toHaveAttribute('data-scheduled', bTime)
  await expect(page.getByTestId('tile-p-up-2')).toHaveAttribute('data-scheduled', aTime)
})

test('best-time scheduling uses engagement history', async ({ page }) => {
  await expect(page.getByTestId('best-time')).toContainText('avg engagement')
  await page.getByRole('button', { name: 'Bean close-up', exact: true }).click()
  await page.getByTestId('mode-best').check()
  await page.getByTestId('role').selectOption('approver')
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('toast').filter({ hasText: 'Scheduled' })).toBeVisible()
})

test('only approvers can approve pending posts', async ({ page }) => {
  await nav(page, 'Queue').click()
  const row = page.getByTestId('q-p-up-3')
  await expect(row.getByRole('button', { name: 'Approve' })).toBeDisabled()
  await expect(row).toContainText('Approver only')

  await page.getByTestId('role').selectOption('approver')
  await row.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByTestId('toast').filter({ hasText: 'Approved' })).toBeVisible()
  await expect(page.getByTestId('q-p-up-3').getByTestId('status-chip')).toHaveText(/Scheduled/)
})

test('a failed publish shows the reason inline and can be fixed', async ({ page }) => {
  await nav(page, 'Queue').click()
  const row = () => page.getByTestId('q-p-up-4')
  await row().getByRole('button', { name: 'Publish now' }).click()
  await expect(row().getByTestId('status-chip')).toHaveText(/Failed/)
  await expect(row()).toContainText('interactive stickers')
  await expect(page.getByTestId('toast').filter({ hasText: "Couldn't publish" })).toBeVisible()

  await row().getByRole('button', { name: 'Remove sticker' }).click()
  await expect(row().getByTestId('status-chip')).toHaveText(/Scheduled/)
  await row().getByRole('button', { name: 'Publish now' }).click()
  await expect(row().getByTestId('status-chip')).toHaveText(/Published/)
})

test('inbox enforces messaging windows, the human agent tag and one private reply', async ({ page }) => {
  await nav(page, 'Inbox').click()

  // 30h-old DM: bot window closed, human agent tag required. Someone else is viewing.
  await page.getByTestId('thread-t2').click()
  await expect(page.getByTestId('collision')).toContainText('Priya')
  await expect(page.getByTestId('gate')).toContainText('Human Agent tag')
  await page.getByTestId('reply-text').fill('So sorry, Dan. Sending a replacement today.')
  await expect(page.getByTestId('send')).toBeDisabled()
  await page.getByTestId('human-tag').check()
  await page.getByTestId('send').click()
  await expect(page.getByTestId('thread-detail')).toContainText('DM · Human Agent tag')

  // 9-day-old DM: fully closed.
  await page.getByTestId('thread-t7').click()
  await expect(page.getByTestId('reply-text')).toBeDisabled()

  // 8-day-old comment: private reply window expired.
  await page.getByTestId('thread-t8').click()
  await page.getByRole('radio', { name: 'Private reply (DM)' }).click()
  await expect(page.getByTestId('gate')).toContainText('more than 7 days')

  // Fresh comment: one private reply, then blocked.
  await page.getByTestId('thread-t1').click()
  await page.getByRole('radio', { name: 'Private reply (DM)' }).click()
  await page.getByTestId('reply-text').fill('Here is the link to the holiday blend!')
  await page.getByTestId('send').click()
  await expect(page.getByTestId('gate')).toContainText('already got its one private reply')
})

test('inbox filters by sentiment', async ({ page }) => {
  await nav(page, 'Inbox').click()
  await page.getByTestId('sentiment-filter').selectOption('negative')
  await expect(page.locator('.thread-item')).toHaveCount(1)
  await expect(page.locator('.thread-item')).toContainText('dan.k')
})

test('automation simulator explains sends, gates and blocks', async ({ page }) => {
  await nav(page, 'Automations').click()
  const result = page.getByTestId('sim-result')

  await page.getByTestId('sim-run').click()
  await expect(result).toContainText('Sent')
  await expect(result).toContainText('matched “link”')

  await page.getByTestId('sim-follower').uncheck()
  await page.getByTestId('sim-run').click()
  await expect(result).toContainText('Gated')

  await page.getByTestId('sim-hours').fill('200')
  await page.getByTestId('sim-run').click()
  await expect(result).toContainText('Blocked')
  await expect(result).toContainText('more than 7 days')
})

test('new automation rules are validated on the page', async ({ page }) => {
  await nav(page, 'Automations').click()
  await page.getByTestId('new-rule').click()
  await page.getByTestId('save-rule').click()
  await expect(page.getByTestId('rule-errors')).toContainText('Give the rule a name')
  await expect(page.getByTestId('rule-errors')).toContainText('at least one keyword')

  await page.getByTestId('rule-name').fill('Menu request')
  await page.getByTestId('rule-keywords').fill('menu')
  await page.getByTestId('rule-response').fill('Here’s the menu: https://lumen.example/menu')
  await page.getByTestId('save-rule').click()
  await expect(page.locator('.rule', { hasText: 'Menu request' })).toBeVisible()

  await page.getByTestId('sim-text').fill('can I see the menu?')
  await page.getByTestId('sim-run').click()
  await expect(page.getByTestId('sim-result')).toContainText('Menu request')
})

test('analytics: heatmap tooltip, table view and CSV export', async ({ page }) => {
  await nav(page, 'Analytics').click()
  await expect(page.getByTestId('stat-followers')).toBeVisible()
  await page.getByTestId('hm-2-8').hover()
  await expect(page.getByTestId('heatmap').getByTestId('tooltip')).toContainText('Tue 8 AM')

  await page.getByTestId('followers-chart').hover()
  await expect(page.getByTestId('followers-chart').getByTestId('tooltip')).toBeVisible()

  await page.getByTestId('heatmap-toggle').click()
  await expect(page.getByTestId('heatmap-table')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByTestId('export-csv').click()
  expect((await download).suggestedFilename()).toMatch(/^gridline-posts-\d{4}-\d{2}-\d{2}\.csv$/)
})
