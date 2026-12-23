// 0lq：錄影鈕的紅點只在真的錄得到時亮（不變式 4414）
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { choiceGroups } from '../../src/lib/afterBattleView'
const src = readFileSync(new URL('../../src/screens/MainScreen.vue', import.meta.url), 'utf8')
describe('0lq 錄影鈕', () => {
  it('紅點跟著 recording（有鏡頭在錄），不是跟著開關 rec', () => {
    const at = src.indexOf('data-rec-entry')
    const tag = src.slice(src.lastIndexOf('<button', at), src.indexOf('>', src.indexOf('@click', at)))
    expect(tag).toContain('idle: !e.media.view().recording')
    expect(tag).toContain('錄影開著，但現在沒有鏡頭在錄')
    expect(src).toContain('.rec-btn.idle .rdot { color: var(--ink-3); }')
  })
})

describe('0ls 戰敗與休息視窗', () => {
  it('「回到這個階段」等於重來時只放一顆鈕；真的有階段可回時兩顆都在（4419）', () => {
    const c = (id: string, same_as?: 'retry') => ({ id, name: id, can: true, why: null, ...(same_as ? { same_as } : {}) })
    const ids = (stage: ReturnType<typeof c>) => choiceGroups({ choices: [c('accept'), c('retry'), stage] } as never).final.map((x) => x.id)
    expect(ids(c('stage', 'retry'))).toEqual(['accept', 'retry'])
    expect(ids(c('stage'))).toEqual(['accept', 'retry', 'stage'])
  })
  it('睡醒跳出事件時，「休息與住處」收掉（4420）', () => {
    const rest = readFileSync(new URL('../../src/dialogs/RestDialog.vue', import.meta.url), 'utf8')
    expect(rest).toContain('if (e.event.view()) ui.close(props.entryId)')
  })
})
