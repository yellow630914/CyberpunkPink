// 測試：dev/work/fix-v016.md「S2 戰敗與紀錄」的畫面部分。
//   戰敗頁右欄的預告（B 檔 4、5）、整場戰鬥那一則不放擲骰卡與沒名字的骰（B 檔 6）、變更列的顏色照好壞（B 檔 7）。
//   事件結果卡在有 AI 正文時留下結算句（L9⑥）在 0kz-live-text-stays.test.ts。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { DefeatViewInfo } from '@engine/src/features/defeat'
import { ASK_LINES, SKIPPED_LINES, consequences, foldLines } from '../../src/lib/afterBattleView'
import { changeChip, logEntryOf } from '../../src/lib/engineView'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')
type Rec = Record<string, unknown>
const roll = (o: Rec = {}): Rec => ({ actor: 'pc', attr: 'intellect', natural: 12, parts: [], dc: 14, total: 12, degree: 'fail', purpose: 't', tags: [], ...o })
const report = (action: string, timeline: Rec[]) => ({ id: 'r1', kind: 'combat', action, time: { start: 0, end: 0 }, location: { district: 'x' }, party: [], changes: [], timeline, outcome: { result: 'surrender', summary: '你們投降了。' } }) as never

describe('不變式（待編號）：戰敗頁的預告', () => {
  const lines = ['時間過去 6 小時。', '療養費 +1000 C$', '敵對值 −3', '療養費 +1000 C$']
  const view = (step: string, skipped: boolean, l = lines): DefeatViewInfo => ({
    battle: 'b', outcome: 'surrender', step, setting: 'ask', skipped, event: { id: 'e', name: 'E', kind: 'generic', version: 'default', adult: false, tier: null, angel: false }, entry: null, net: false, tethered: false, located: false, inner: null, choices: [],
    accept: { fails_commission: false, money_max: 0, gear_taken: false, lines: l, companions: [] }, played: null,
  } as unknown as DefeatViewInfo)
  it('一樣的行併成一行，寫幾次，排在第一次出現的地方', () => {
    expect(foldLines(lines)).toEqual(['時間過去 6 小時。', '療養費 +1000 C$（×2）', '敵對值 −3'])
    expect(consequences(view('ask', false), null).now.lines).toEqual(['時間過去 6 小時。', '療養費 +1000 C$（×2）', '敵對值 −3'])
  })
  it('還能看事件時標明是「不看事件」的結果；不演的才寫「接受的話會發生」；沒有行就沒有小標', () => {
    expect(consequences(view('ask', false), null).now.linesTitle).toBe(ASK_LINES)
    expect(ASK_LINES).toContain('不看事件的話')
    expect(consequences(view('played', true), null).now.linesTitle).toBe(SKIPPED_LINES)
    expect(consequences(view('ask', false, []), null).now.linesTitle).toBeUndefined()
    expect(consequences(view('playing', false), null).now.linesTitle).toBeUndefined()
    const panel = src('components/combat/DefeatPanel.vue')
    expect(panel).toContain('cons.now.linesTitle')
    expect(panel).not.toContain('>接受的話會發生<')
  })
})

describe('不變式（待編號）：紀錄的擲骰卡', () => {
  const hit = { layer: 'meat', actor: 'pc', tag: 'hit', text: '打中了。', roll: roll({ parts: [{ label: '手槍', value: 5, source: 'weapon' }] }) }
  it('時間軸是整場戰鬥的那一則（battle.end、battle.abort）不放擲骰卡，別的照放', () => {
    expect(logEntryOf(report('battle.end', [hit]))).not.toHaveProperty('roll')
    expect(logEntryOf(report('battle.abort', [hit]))).not.toHaveProperty('roll')
    expect(logEntryOf(report('battle.act', [hit])).roll?.skill).toBe('命中')
  })
  it('0 級的基本功被濾掉、也沒有屬性那一項時，寫檢定自己記的基本功', () => {
    const aux = (o: Rec) => logEntryOf(report('commission.stage', [{ layer: 'net', actor: 'npc_a', tag: 'aux', text: '輔助。', roll: roll({ parts: [{ label: '路數', value: 1, source: 'situation' }], ...o }) }])).roll?.skill
    expect(aux({ skill: 'interface' })).toBe('介面')
    expect(aux({})).toBe('')
  })
})

describe('不變式（待編號）：變更列的顏色照好壞，不照正負號', () => {
  it('漲了是壞事的反過來；其餘照舊；沒有正負號的不上色', () => {
    for (const t of ['警備局敵對值 +14', '警戒 +2', '追蹤度 +5', '感載 +10', '餘韻 +1', '沉溺 +2', '白霧成癮 +1']) {
      expect(changeChip(t), t).toEqual({ text: t, kind: 'minus' })
      expect(changeChip(t.replace('+', '−')).kind, t).toBe('plus')
    }
    for (const t of ['現金 +300', '警備局好感 +2', '感載上限 +10', '負重 +1', '追蹤 +40']) expect(changeChip(t).kind, t).toBe('plus')
    expect(changeChip('帳戶 −200').kind).toBe('minus')
    expect(changeChip('拿到：開鎖工具')).toEqual({ text: '拿到：開鎖工具' })
  })
  it('紀錄與成人戰報卡用同一個函式', () => {
    expect(logEntryOf({ ...(report('free', []) as Rec) } as never, () => ['緋櫻家敵對值 +4']).changes).toEqual([{ text: '緋櫻家敵對值 +4', kind: 'minus' }])
    expect(src('lib/scene/sceneView.ts')).toContain('.map(changeChip)')
  })
})
