// v0.1.7 F23：對手開價收買的卡，「接受／拒絕」靠左，右上角的選單打開時蓋不到（dev/reports/retest-r58.md 第 2 組第 13 條）。不變式 4948。
// 真的按不按得到在瀏覽器量過（1280×800、1440×900，選單開著）；這裡查樣式。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')

it('收買卡的兩個按鈕在靠左的那一列裡，卡片自己的樣式沒有改回靠右', () => {
  const card = src('components/opinion/OpBribe.vue')
  const row = card.slice(card.indexOf('class="go left"'))
  expect(row).toContain('data-bribe-accept')
  expect(row).toContain('data-bribe-decline')
  expect(card.slice(card.indexOf('<style'))).not.toMatch(/justify-content/)
  expect(src('styles/base.css')).toMatch(/\.go\.left \{ justify-content: flex-start; \}/)
})
