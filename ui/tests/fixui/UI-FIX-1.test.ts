// 驗收：工單 UI-FIX-1（一批排隊的 UI 小修）。每一項至少一條：GF2 句與筆、事件視窗 4 位登場角色、mirror_foe 一個或一串的編輯、
// 區的規矩（customs）、輿論開場預覽的對手合計、特質的被動效果與 grant 編輯、收入加成與認床的拍子、DD5（冷卻、延後中）、UISND-1／2。
// 規則（價格、冷卻怎麼算、能不能做）全是引擎的；這裡只確認畫面照引擎給的東西畫、編輯元件寫出的值形狀對。
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleState } from '@engine/src'
import { formModel } from '@engine/src'
import { FIELD_TABLES } from '@engine/data/schemas'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { cooldownKey, cooldownOf, cooldownSkipKey } from '@engine/src/features/abilities/use'
import { descCountOf, descUnitOf } from '../../src/lib/descView'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import EventBody from '../../src/components/EventBody.vue'
import CityMap from '../../src/components/CityMap.vue'
import ReasonButton from '../../src/components/ReasonButton.vue'
import { customsOf, cityMapView } from '../../src/lib/worldView'
import { faceTotalLines } from '../../src/lib/opinionView'
import { isOneOrMany, modeOf, moveAt, setAt, switchMode } from '../../src/lib/oneOrMany'
import { blankPassive, kindOfPassive, patchRow, splitList, withAmountMode, withKind } from '../../src/lib/passiveEdit'
import { stepLine, restBeats } from '../../src/lib/lifeView'
import { useLine } from '../../src/lib/skillView'
import { battleView, cooldownOf as viewCooldownOf, cooldownTag } from '../../src/lib/battleView'
import { slotFor } from '../../src/lib/uiSound'

let pinia = createPinia()
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
async function html(comp: unknown, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp({ render: () => h(comp as never, props) })
  app.use(pinia)
  return renderToString(app)
}
const fieldOf = (kind: string, ...path: string[]) => {
  let fs = formModel(FIELD_TABLES[kind]!)!.fields
  let f = fs[0]!
  for (const k of path) { f = fs.find((x) => x.key === k)!; fs = f.fields ?? [] }
  return f
}

describe('GF2 句數的單位：一筆是物件寫「筆」，字串寫「句」', () => {
  it('認識的人（人＋一句關係）是「筆」、台詞是「句」', () => {
    const knows = fieldOf('npc', 'knows'), lines = fieldOf('npc', 'lines')
    expect(descUnitOf(knows)).toBe('筆')
    expect(descUnitOf(lines)).toBe('句')
    const v = descCountOf(knows, [{ npc: 'a', rel: '同事' }, { npc: 'b', rel: '舊識' }], undefined)!
    expect(v.text).toBe(`2／建議 ${knows.listSuggest} 筆`)
    expect(descCountOf(lines, ['一', '二'], undefined)!.text).toBe(`2／建議 ${lines.listSuggest} 句`)
  })
})

describe('事件視窗放得下 4 位登場角色', () => {
  it('cast 有 4 位時全部畫出來，各帶角色代號', async () => {
    const e = useEngine()
    e.newGame({ seed: 7 })
    const view = { event: 'x', title: 't', text: '四個人在場。', cast: ['a', 'b', 'c', 'd'].map((r) => ({ role: r, name: `人${r}` })), options: [], version: 'default' }
    ;(e.event as { view: () => unknown }).view = () => view
    const out = await html(EventBody)
    expect(out).toContain('data-cast="4"')
    for (const r of ['a', 'b', 'c', 'd']) expect(out).toContain(`data-cast-role="${r}"`)
    expect(out).toContain('人d')
  })
})

describe('mirror_foe：一個或一串的編輯元件', () => {
  it('認得 oneOf（字串或字串陣列）；一般的 json 欄不是', () => {
    const f = fieldOf('deep_rule', 'terrain', 'mirror_foe')
    expect(f.widget).toBe('json')
    expect(isOneOrMany(f.node)).toBe(true)
    expect(isOneOrMany(fieldOf('npc', 'knows').node)).toBe(false)
  })
  it('換形狀：一個變一項的陣列、陣列取第一項；改、移、拿掉', () => {
    expect(modeOf('a')).toBe('one'); expect(modeOf(['a'])).toBe('many')
    expect(switchMode('en_a', 'many')).toEqual(['en_a'])
    expect(switchMode(['en_a', 'en_b'], 'one')).toBe('en_a')
    expect(switchMode(['', ''], 'one')).toBeUndefined()
    expect(setAt(['a', 'b', 'c'], 1, 'x')).toEqual(['a', 'x', 'c'])
    expect(moveAt(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveAt(['a', 'b'], 0, -1)).toEqual(['a', 'b'])
  })
  it('畫面：字串畫一個輸入框，陣列一項一列（不再是 JSON 框）', async () => {
    const f = fieldOf('deep_rule', 'terrain', 'mirror_foe')
    const ed = useEditor()
    ed.setKind('deep_rule'); ed.add()
    expect(ed.canEdit).toBe(true)
    const one = await html(FieldRow, { field: f, at: ['terrain', 'mirror_foe'], value: 'en_deep_reflection', parent: {} })
    expect(one).toContain('data-one-or-many'); expect(one).toContain('data-oom-text'); expect(one).not.toContain('data-oom-row')
    const many = await html(FieldRow, { field: f, at: ['terrain', 'mirror_foe'], value: ['en_a', 'en_a', 'en_b'], parent: {} })
    expect(many.match(/data-oom-row/g)).toHaveLength(3)
    expect(many).toContain('data-oom-add')
  })
})

describe('區的規矩（customs）', () => {
  it('customsOf 只收字串；城市地圖的區帶 customs，選到的區畫一行規矩', async () => {
    expect(customsOf({ customs: ' 夜裡十點後不收現金。 ' })).toBe('夜裡十點後不收現金。')
    expect(customsOf({ customs: 3 })).toBe('')
    expect(customsOf(undefined)).toBe('')
    const graph = { districts: [{ id: 'd1', name: '一區', grade: 1, blocks: ['b1'] }], blocks: [{ id: 'b1', name: '街', kind: 'block' as const }] } as never
    const ds = cityMapView(graph, (_k, id) => (id === 'd1' ? { customs: '夜裡十點後不收現金。' } : undefined))
    expect(ds[0]!.customs).toBe('夜裡十點後不收現金。')
    const out = await html(CityMap, { districts: ds, current: 'd1', currentBlock: 'b1' })
    expect(out).toContain('data-customs'); expect(out).toContain('<details'); expect(out).toContain('夜裡十點後不收現金。')
    const none = await html(CityMap, { districts: [{ ...ds[0]!, customs: '' }], current: 'd1', currentBlock: 'b1' })
    expect(none).not.toContain('data-customs')
  })
})

describe('輿論開場預覽的對手合計（faceStartPreview 的 total）', () => {
  it('五個新欄位各寫一句；沒有加減的不列', () => {
    expect(faceTotalLines({ strength: 0, foe_pr_round: 0, foe_voice: 0, foe_cells: [], foe_cost: {} })).toEqual([])
    const lines = faceTotalLines({ strength: 1, foe_pr_round: 1, foe_voice: -2, foe_cells: ['kaleido'], foe_cost: { lawyer_letter: 1 } }, (id) => (id === 'lawyer_letter' ? '律師函' : id))
    expect(lines).toEqual(['對手強度 +1', '對手每回合少 1 點公關點', '對手的聲量 −2', '對手開場就佔著「萬華鏡」', '對手的「律師函」花 1 點'])
    expect(faceTotalLines({ strength: 0, foe_pr_round: -2, foe_voice: 0, foe_cells: [], foe_cost: {} })).toEqual(['對手每回合多 2 點公關點'])
  })
})

describe('特質的被動效果與 grant 編輯元件', () => {
  it('被動效果的整理：換一種留下條件與數字、換成依軌道值、拆字串', () => {
    expect(kindOfPassive(blankPassive())).toBe('mod')
    const r = { mod: 'hit', amount: 2, layer: 'meat', if: [{ kind: 'x' }], label: '手穩' }
    const a = withKind(r, 'stat')
    expect(a).toEqual({ stat: '', amount: 2, if: [{ kind: 'x' }], label: '手穩' })
    expect(kindOfPassive(withKind(r, 'unit_tag'))).toBe('unit_tag')
    expect(withKind(r, 'check')).toMatchObject({ check: { tags: [] }, amount: 2 })
    const per = withAmountMode(r, 'per')
    expect(per.amount).toBeUndefined(); expect(per.per).toMatchObject({ every: 10, amount: 1 })
    expect(withAmountMode(per, 'amount')).toMatchObject({ amount: 1 })
    expect(splitList('a, b、c\n d ,')).toEqual(['a', 'b', 'c', 'd'])
    expect(patchRow({ a: 1, b: 2 }, 'b', '')).toEqual({ a: 1 })
    expect(patchRow({ a: 1 }, 'tags', [])).toEqual({ a: 1 })
  })
  it('畫面：特質的 effects 與 grant 用專用元件；grant 的種類來自引擎的登錄表', async () => {
    const ed = useEditor(); const eng = useEngine()
    eng.newGame({ seed: 7 })
    expect(eng.studio.effectKinds().length).toBeGreaterThan(10)
    const id = (ed.view.kinds.perk ?? []).find((p) => Array.isArray((p as { grant?: unknown }).grant)) ?? ed.view.kinds.perk![0]!
    ed.select('perk', typeof id === 'string' ? id : id.id)
    const eff = fieldOf('perk', 'effects'), grant = fieldOf('perk', 'grant')
    const o1 = await html(FieldRow, { field: eff, at: ['effects'], value: [{ mod: 'hit', amount: 1, layer: 'meat' }, { stat: 'max_hp', per: { track: 'load', every: 10, amount: 1 } }], parent: {} })
    expect(o1).toContain('data-passive-list')
    expect(o1.match(/data-passive-row/g)).toHaveLength(2)
    expect(o1).toContain('data-passive-per-every'); expect(o1).toContain('data-passive-layer')
    const o2 = await html(FieldRow, { field: grant, at: ['grant'], value: [{ kind: 'owed', who: 'npc_lian', size: 'small' }], parent: {} })
    expect(o2).toContain('data-effect-list'); expect(o2).toContain('data-effect-row'); expect(o2).toContain('data-effect-kind')
    expect(o2).toContain('owed')
  })
})

describe('交易報價的收入加成與休息的認床', () => {
  it('income 這一步照引擎給的名字與倍率寫成一行（沿用 stepLine）', () => {
    const line = stepLine({ id: 'income', name: '收入加成', mult: 1.15, value: 115 })
    expect(line).toContain('收入加成'); expect(line).toContain('×1.15'); expect(line).toContain('+15%'); expect(line).toContain('115')
  })
  it('睡一覺的時間軸：rest.load 標成提醒，其餘照順序', () => {
    const tl = [{ tag: 'rest.sleep', text: '你睡了一覺。' }, { tag: 'rest.heal', text: '小麥回了 3 點生命。' }, { tag: 'rest.load', text: '你不是睡在自己的床上，睡得不沉，感載沒有全退。' }, { text: '' }, { tag: 'x', text: '別的' }]
    expect(restBeats({ timeline: tl } as never).map((b) => b.kind)).toEqual(['sleep', 'heal', 'load', 'other'])
    expect(restBeats(undefined)).toEqual([])
  })
})

describe('DD5：技能的冷卻與先攻條的延後中', () => {
  it('技能說明的消耗寫「冷卻 N（自己的回合）」', () => {
    expect(useLine({ use: { ap: 2, cooldown: 3 } } as never)).toContain('冷卻 3（自己的回合）')
    expect(useLine({ use: { ap: 2 } } as never)).not.toContain('冷卻')
  })
  it('冷卻倒數：引擎的 cooldownOf 轉成按鈕上的字；剛用過的標「這一回合的結束不算」', () => {
    expect(cooldownTag(null)).toBeNull()
    const u = { uses: { [cooldownKey('ab_x')]: 2, [cooldownSkipKey('ab_x')]: 1 } }
    const t = cooldownTag(cooldownOf(u, 'ab_x'))!
    expect(t.text).toBe('冷卻 2')
    expect(t.title).toBe('自己的回合還要再結束 2 次才能用（這一回合的結束不算）。')
    expect(cooldownTag(cooldownOf({ uses: { [cooldownKey('ab_x')]: 1 } }, 'ab_x'))!.title).toBe('自己的回合還要再結束 1 次才能用。')
    expect(cooldownOf({ uses: {} }, 'ab_x')).toBeNull()
    // 介面自己讀的和引擎的 cooldownOf 一致
    for (const uses of [u.uses, { [cooldownKey('ab_x')]: 1 }, {}]) expect(viewCooldownOf({ uses }, 'ab_x')).toEqual(cooldownOf({ uses }, 'ab_x'))
  })
  it('先攻條：battle.delayed 裡 round 是這一輪的人標「延後中」，下一輪才延後的不標', () => {
    const e = useEngine()
    e.newGame({ seed: 7 })
    e.startBattle(BATTLE_SETUPS.encounter())
    while (e.battleOptions()!.waiting === 'ai') e.battleNext()
    const battle = structuredClone(e.battle!) as BattleState
    const [a, b] = battle.order
    battle.delayed = [{ unit: a!, round: battle.round, prev: null }, { unit: b!, round: battle.round + 1, prev: null }]
    const v = battleView(battle, e.battleOptions()!, e.battleMode()!)
    expect(v.order.find((o) => o.id === a)!.delayed).toBe(true)
    expect(v.order.find((o) => o.id === b)!.delayed).toBeUndefined()
    delete battle.delayed
    expect(battleView(battle, e.battleOptions()!, e.battleMode()!).order.every((o) => o.delayed === undefined)).toBe(true)
  })
})

describe('UISND-1 灰按鈕用 aria-disabled、UISND-2 主按鈕指定 confirm', () => {
  class El {
    constructor(readonly attrs: Record<string, string>, readonly textContent = '') {}
    hasAttribute(n: string): boolean { return n in this.attrs }
    getAttribute(n: string): string | null { return this.attrs[n] ?? null }
    closest(): El { return this }
  }
  const el = (attrs: Record<string, string>, text = '') => new El(attrs, text) as unknown as EventTarget
  it('指定 confirm 的主按鈕：可按時只在 click 放一次確認音，灰掉時按下去放錯誤音（不放確認音）', () => {
    expect(slotFor(el({ 'data-sfx': 'confirm' }, '開戰'), 'click')).toBe('ui_confirm')
    expect(slotFor(el({ 'data-sfx': 'confirm' }, '開戰'), 'down')).toBeNull()
    expect(slotFor(el({ 'data-sfx': 'confirm', 'aria-disabled': 'true' }, '開戰'), 'down')).toBe('ui_error')
    expect(slotFor(el({ 'data-sfx': 'confirm', 'aria-disabled': 'true' }, '開戰'), 'click')).toBeNull()
    expect(slotFor(el({ 'data-sfx': 'none', 'aria-disabled': 'true' }), 'down')).toBeNull()
  })
  it('ReasonButton 灰掉時是 aria-disabled，不是 disabled（Firefox 才聽得到錯誤音）', async () => {
    const e = useEngine(); e.newGame({ seed: 7 })
    const off = await html(ReasonButton, { reason: '錢不夠。' }, )
    expect(off).toContain('aria-disabled="true"'); expect(off).not.toMatch(/\sdisabled[\s=>]/)
    const on = await html(ReasonButton, { reason: null })
    expect(on).not.toContain('aria-disabled')
  })
  it('src 裡的 <button> 沒有 disabled（只有 StageTrack 的階段節點不是行動的按鈕，照舊）', () => {
    const bad: string[] = []
    const walk = (dir: string): void => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n)
        if (statSync(p).isDirectory()) { walk(p); continue }
        if (!p.endsWith('.vue')) continue
        const s = readFileSync(p, 'utf8')
        for (const m of s.matchAll(/<button\b[^>]*?>/gs)) if (/(?<![-\w.])(:disabled|disabled)(?=[\s=>])/.test(m[0])) bad.push(p.replace(/^.*\/src\//, ''))
      }
    }
    walk(join(__dirname, '../../src'))
    expect(bad).toEqual(['components/StageTrack.vue'])
  })
})
