// 驗收：工單 UI-FIX-2（M7-DD1、DD2 留給介面的接點；B043）。每一項至少一條：
// B043 參數表不經 @engine/data/schemas/params、冷卻直接用引擎的 cooldownOf、DD1 狀態層數與紀錄新拍子、
// DD2 發動併行與剩餘次數與 hp_below 說明與 statusSelectorPhrase、GDD1-2 (a) 記號下拉只列出現過的。
// 規則（層數怎麼疊、免疫、發動幾次）全是引擎的；這裡只確認畫面照引擎給的東西畫。
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleState } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { PARAM_TABLES } from '@engine/data/schemas/params'
import { cooldownOf as engineCooldownOf } from '@engine/src/features/abilities'
import { PARAM_TABLE_LIST } from '../../src/lib/paramTables'
import { battleView, cooldownOf, statusChip } from '../../src/lib/battleView'
import { logBeats, statusBeat } from '../../src/lib/netView'
import { lanesOf, statusNeedLine, triggerLine } from '../../src/lib/skillView'
import { selectorOptions, statusTagsOf } from '../../src/lib/statusTags'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import FieldRow from '../../src/components/editor/FieldRow.vue'

let pinia = createPinia()
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
async function html(comp: unknown, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp({ render: () => h(comp as never, props) })
  app.use(pinia)
  return renderToString(app)
}
function readTree(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) readTree(p, out)
    else if (/\.(ts|vue)$/.test(n)) out[p] = readFileSync(p, 'utf8')
  }
  return out
}
const UI_SRC = join(__dirname, '../../src')

describe('B043 參數表不經引擎內部檔案', () => {
  it('ui/src 沒有任何 import 指到 @engine/data/schemas/params；glob 讀到的參數表和引擎的一樣多、編輯器的效果清單照常', () => {
    const bad = Object.entries(readTree(UI_SRC)).filter(([p, t]) => !/\.test\.ts$/.test(p) && /from\s+'@engine\/data\/schemas\/params/.test(t)).map(([p]) => p)
    expect(bad).toEqual([])
    expect(PARAM_TABLE_LIST.length).toBe(PARAM_TABLES.length)
    expect(new Set(PARAM_TABLE_LIST.map((t) => `${t.of}:${t.kind}`))).toEqual(new Set(PARAM_TABLES.map((t) => `${t.of}:${t.kind}`)))
    const e = useEngine(); e.newGame({ seed: 7 })
    expect(e.studio.effectKinds().some((k) => k.params !== null)).toBe(true)
  })
})

describe('冷卻直接用引擎的 cooldownOf', () => {
  it('battleView 匯出的就是引擎的函式；ui 的程式不自己讀 cd: 鍵', () => {
    expect(cooldownOf).toBe(engineCooldownOf)
    const hit = Object.entries(readTree(UI_SRC)).filter(([p, t]) => !/\.test\.ts$/.test(p) && /`cd(_skip)?:\$\{/.test(t)).map(([p]) => p)
    expect(hit).toEqual([])
  })
})

describe('DD1 狀態層數與紀錄的新拍子', () => {
  it('小牌子：兩層以上寫「×N」，一層不寫；提示多一行「現在 N 層（最多 M 層）」', () => {
    expect(statusChip({ id: 'bleed', until: 'battle_end' } as never, '流血').text).toBe('流血')
    const c = statusChip({ id: 'bleed', until: 'battle_end', stacks: 2 } as never, '流血', { stacksMax: 3, desc: '每回合扣生命。' })
    expect(c.text).toBe('流血 ×2')
    expect(c.stacks).toBe(2)
    expect(c.title).toBe('現在 2 層（最多 3 層）\n每回合扣生命。')
  })
  it('戰鬥畫面的模型：每個狀態一張牌子，順序和 statuses 一樣；層數讀引擎的 stacks', () => {
    const e = useEngine(); e.newGame({ seed: 7 })
    e.startBattle(BATTLE_SETUPS.encounter())
    while (e.battleOptions()!.waiting === 'ai') e.battleNext()
    const battle = structuredClone(e.battle!) as BattleState
    const u = Object.values(battle.units).find((x) => x.side === 'ally' && x.slot > 0 && !x.out)!
    u.statuses = [{ id: 'bleed', until: { at: 'battle_end' }, stacks: 3 } as never, { id: 'mark', until: { at: 'battle_end' } } as never]
    const cu = battleView(battle, e.battleOptions()!, e.battleMode()!, undefined, undefined, (id) => (id === 'bleed' ? { stacksMax: 3 } : undefined)).cells.find((c) => c.unit?.id === u.id)!.unit!
    expect(cu.statusChips.map((c) => c.text)).toEqual(['bleed ×3', 'mark'])
    expect(cu.statusChips.map((c) => c.id)).toEqual(cu.statusIds)
  })
  it('紀錄的拍子分種類：上身與疊層、疊滿換、不吃、被抵掉、少一層（還在）、結束；發動不當成新給的狀態', () => {
    expect(statusBeat({ tag: 'status', data: { stacks: 2 } })).toBe('stack')
    expect(statusBeat({ tag: 'status', data: { stacks: 3, full: true, to: 'lose_turn' } })).toBe('full')
    expect(statusBeat({ tag: 'status', data: { blocked: true, immune: 'control' } })).toBe('blocked')
    expect(statusBeat({ tag: 'status.end', data: { left: 0, cancel: 'guard' } })).toBe('cancel')
    expect(statusBeat({ tag: 'status.end', data: { left: 1 } })).toBe('drop')
    expect(statusBeat({ tag: 'status.end', data: {} })).toBe('end')
    expect(statusBeat({ tag: 'status', data: { trigger: 'turn_start', charges: 1 } })).toBe('trigger')
    expect(statusBeat({ tag: 'status', data: { puppet: true } })).toBeNull()
    expect(statusBeat({ tag: 'hit' })).toBeNull()
  })
})

describe('DD2 發動併行、剩餘次數、hp_below 說明、記號的原因句', () => {
  it('「發動」那一拍和緊接的效果那一拍併成一行；效果那一拍的標籤與資料留著（上色、圖示照它）', () => {
    const lines = logBeats([
      { text: '甲 的回春發動。', tag: 'status', data: { target: 'a', status: 'mending', trigger: 'turn_start' } },
      { text: '甲 回復 3 點生命。', tag: 'heal', data: { amount: 3 } },
      { text: '乙 的流血少了 1 層（剩 1 層）。', tag: 'status.end', data: { left: 1 } },
    ])
    expect(lines.map((l) => l.text)).toEqual(['甲 的回春發動：甲 回復 3 點生命。', '乙 的流血少了 1 層（剩 1 層）。'])
    expect(lines[0]!.tag).toBe('heal')
    expect(lines[0]!.status).toBe('trigger')
    expect(lines[1]!.status).toBe('drop')
  })
  it('發動後面沒有效果、或接的是回合的分隔、另一個發動：不併，各自一行', () => {
    const t = (n: string) => ({ text: `${n}發動。`, tag: 'status', data: { trigger: 'turn_start' } })
    expect(logBeats([t('甲')]).map((l) => l.text)).toEqual(['甲發動。'])
    expect(logBeats([t('甲'), { text: '第 2 回合', tag: 'round' }]).map((l) => l.text)).toEqual(['甲發動。', '第 2 回合'])
    expect(logBeats([t('甲'), t('乙')]).map((l) => l.text)).toEqual(['甲發動。', '乙發動。'])
  })
  it('剩餘次數：狀態資料的 charges 減已經用掉的 used；用完了寫「剩 0 次」', () => {
    const rule = { charges: 3 }
    expect(statusChip({ id: 'riposte', until: 'battle_end' } as never, '反擊架式', rule)).toMatchObject({ charges: 3, text: '反擊架式（剩 3 次）' })
    const c = statusChip({ id: 'riposte', until: 'battle_end', used: 2, stacks: 2 } as never, '反擊架式', rule)
    expect(c.charges).toBe(1)
    expect(c.text).toBe('反擊架式 ×2（剩 1 次）')
    expect(c.title).toContain('這一層還能發動 1 次')
    expect(statusChip({ id: 'r', until: 'battle_end', used: 3 } as never, 'r', rule).charges).toBe(0)
    expect(statusChip({ id: 'x', until: 'battle_end', used: 3 } as never, 'x', {}).charges).toBeNull()
  })
  it('hp_below 的說明：寫 pct 照寫，沒寫是 50；hp_half 是 50；別的觸發沒有這一句', () => {
    expect(triggerLine({ trigger: { on: 'hp_below', who: 'self', pct: 25 } })).toBe('生命第一次低於 25% 時')
    expect(triggerLine({ trigger: { on: 'hp_below', who: 'self' } })).toBe('生命第一次低於 50% 時')
    expect(triggerLine({ trigger: { on: 'hp_half', who: 'self' } })).toBe('生命第一次低於 50% 時')
    expect(triggerLine({ trigger: { on: 'attacked', who: 'self' } })).toBeNull()
    expect(triggerLine({ trigger: 'ally_attacked' })).toBeNull()
    expect(triggerLine({})).toBeNull()
  })
  it('技能條件的原因句用引擎的 statusSelectorPhrase：種類寫「任何一種…類」，記號列出帶著它的狀態名；技能詳情的那一欄帶這一句', () => {
    const e = useEngine(); e.newGame({ seed: 7 })
    expect(e.skills.statusPhrase(['control', 'debuff'])).toBe('任何一種控制或減益類的狀態')
    expect(e.skills.statusPhrase(['tag:no_such'])).toBe('帶 no_such 記號的狀態')
    expect(statusNeedLine({ needs: { status_kind: 'control' } }, e.skills.statusPhrase)).toBe('要帶著任何一種控制類的狀態才能用。')
    expect(statusNeedLine({ needs: { status_kind: ['debuff', 'mark'] } }, e.skills.statusPhrase)).toBe('要帶著任何一種減益或標記類的狀態才能用。')
    expect(statusNeedLine({ needs: {} }, e.skills.statusPhrase)).toBeNull()
    expect(statusNeedLine({ needs: { status_kind: 'control' } })).toBeNull()
    const ab = { kind: 'reaction', meat: { trigger: { on: 'hp_below', who: 'self', pct: 30 }, needs: { status_kind: 'wound' } }, net: null } as never
    const meat = lanesOf(ab, undefined, e.skills.statusPhrase).find((l) => l.key === 'meat')!
    expect(meat.conds).toEqual(['生命第一次低於 30% 時', '要帶著任何一種傷勢類的狀態才能用。'])
    expect(lanesOf(ab, undefined).find((l) => l.key === 'net')!.conds).toEqual([])
  })
})

describe('GDD1-2 (a) 記號的下拉只列出現過的', () => {
  const entry = (id: string, tags?: unknown) => ({ kind: 'battle_status', id, layers: [{ pack: 'p', builtin: false, status: 'new', entry: { id, ...(tags ? { tags } : {}) } }] })
  it('statusTagsOf：生效那一層的 tags，去重排序；選項是核心的種類加 tag:<字>', () => {
    const view = { kinds: { battle_status: [entry('a', ['mind', 'fear']), entry('b', ['mind']), entry('c'), entry('d', [3, ' '])] } } as never
    expect(statusTagsOf(view)).toEqual(['fear', 'mind'])
    expect(statusTagsOf({ kinds: {} } as never)).toEqual([])
    const opts = selectorOptions(['fear', 'mind']).map((o) => o.value)
    expect(opts).toEqual(['control', 'debuff', 'buff', 'wound', 'mark', 'dot', 'tag:fear', 'tag:mind'])
    expect(selectorOptions([]).some((o) => o.value.startsWith('tag:'))).toBe(false)
  })
  it('畫面：選擇子欄位（status_kind 等）出下拉，其餘文字欄位不出', async () => {
    const ed = useEditor()
    ed.setKind('ability'); ed.add()
    const field = (key: string, widget: string) => ({ key, label: key, widget, options: [], required: false })
    const sel = await html(FieldRow, { field: field('status_kind', 'tags'), at: ['status_kind'], value: ['control'], parent: {} })
    expect(sel).toContain('data-selectors')
    expect(sel).toContain('value="control"')
    // 規則包裡狀態寫的標籤才會出現（0ic 起七個環境狀態帶 environment；0km-W1 起有 bridge_off、revealed；0km-AP 起有 spark_glow）；不會冒出規則沒有的標籤
    expect([...sel.matchAll(/value="(tag:[^"]+)"/g)].map((m) => m[1])).toEqual(['tag:bridge_off', 'tag:environment', 'tag:revealed', 'tag:spark_glow'])
    const plain = await html(FieldRow, { field: field('note', 'tags'), at: ['note'], value: [], parent: {} })
    expect(plain).not.toContain('data-selectors')
    const txt = await html(FieldRow, { field: field('kinds', 'text'), at: ['kinds'], value: 'dot', parent: {} })
    expect(txt).toContain('data-selectors')
  })
})
