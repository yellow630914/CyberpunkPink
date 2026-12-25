// 不變式 3216～3228（dev/work/0ik-b.md 第三節）。
// 0ik B 半（dev/work/0ik-b.md 第三節）：batch8 驗出來的畫面端項目 ⑤⑥⑧⑨⑩⑫。純函式與元件原始碼的結構檢查，加一條接引擎的帳單倒數。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { DefeatViewInfo } from '@engine/src/features/defeat'
import type { CreationDraft } from '@engine/src/features/creation'
import { PACK_JSON } from './0ik-pack'
import { PLAYED_NOTE, PLAYING_NOTE, consequences } from '../../src/lib/afterBattleView'
import { bracketRule } from '../../src/lib/diveView'
import { tidyTitle } from '../../src/lib/displayName'
import { itemInfoOf, itemTagName, modelSuffixNote, type InfoNames } from '../../src/lib/itemInfo'
import { plainNotice } from '../../src/lib/scene/sceneView'
import { descWithoutAlias, nameWithAlias, toyAlias, toyUses } from '../../src/lib/toyView'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { bagEntry } from '../../src/lib/gearView'

const SRC = join(__dirname, '../../src')
const src = (p: string): string => readFileSync(join(SRC, p), 'utf8')
const NAMES: InfoNames = { attr: (i) => i, skill: (i) => i, status: () => undefined, brand: (b) => b, content: (k, i) => (k === 'tendency_tag' ? ({ tg_bind: '綁縛', tg_dom: '主導' } as Record<string, string>)[i] : undefined), partType: (t) => t }
const toy = (id: string): Record<string, unknown> => PACK_JSON.items.find((i) => i.id === id) as never

describe('⑥ 成人道具：叫法、標籤、說明、剩幾次', () => {
  it('叫法是說明開頭那一句：晚安→眼罩、暖流→按摩油、小蜜蜂→跳蛋；寫效果的開頭不當叫法', () => {
    expect(toyAlias(toy('it_toy_eye_mask') as never)).toBe('眼罩')
    expect(toyAlias(toy('it_toy_massage_oil') as never)).toBe('按摩油')
    expect(toyAlias(toy('it_toy_vibrating_egg') as never)).toBe('跳蛋')
    expect(toyAlias(toy('it_toy_pulse_ring') as never)).toBeNull() // 說明開頭就是「用出：基準」
    expect(toyAlias({ category: 'tool', desc: '眼罩。', name: 'x' })).toBeNull() // 只有成人道具
    expect(nameWithAlias('晚安', toy('it_toy_eye_mask') as never)).toBe('晚安（眼罩）')
    expect(nameWithAlias('鎖具', { category: 'toy', name: '鎖具', desc: '鎖具。鎖上。' })).toBe('鎖具') // 叫法和名字一樣不重複
  })
  it('說明拿掉開頭的叫法（標題已寫）；拿掉會變空就原樣', () => {
    expect(descWithoutAlias(toy('it_toy_eye_mask') as never)).toBe('狀態「看不見」。戴上：對方感載 +1d6，契合 +4。')
    expect(descWithoutAlias({ category: 'toy', name: 'x', desc: '眼罩。' })).toBe('眼罩。')
  })
  it('整包成人道具：每一件的詳細說明不露程式代號、有叫法的說明不重複開頭（整句只有叫法的除外）', () => {
    const bad: string[] = []
    for (const it of PACK_JSON.items) {
      const info = itemInfoOf({ item: it as never }, NAMES)!
      for (const t of info.tags) if (/^[a-z0-9_:]+$/i.test(t)) bad.push(`${it.id}:${t}`)
      if (info.alias && info.desc.startsWith(info.alias) && info.desc !== `${info.alias}。`) bad.push(`${it.id}:desc`)
      expect(info.plain).toBe(false)
    }
    expect(bad).toEqual([])
  })
  it('標籤：bondage_gear 寫束具、collar 寫項圈、傾向標籤查內容、沒有名字的代號不顯示', () => {
    expect(itemTagName('bondage_gear')).toBe('束具')
    expect(itemTagName('collar')).toBe('項圈')
    expect(itemTagName('tg_bind', (id) => ({ tg_bind: '綁縛' } as Record<string, string>)[id])).toBe('綁縛')
    expect(itemTagName('tg_unknown_thing')).toBeNull()
    expect(itemTagName('acc:neck')).toBe('頸部飾品')
    const rope = itemInfoOf({ item: toy('it_toy_hemp_rope') as never }, NAMES)!
    expect(rope.tags).toEqual(['束具', '綁縛'])
    expect(rope.typeName).toBe('成人道具')
  })
  it('可以用幾次的道具：說明有「剩下的次數」，一次就沒的與不是消耗品的不寫；用一次記進計數器就少一次', () => {
    const oil = toy('it_toy_massage_oil') as never
    expect(toyUses(oil, {})).toEqual({ total: 5, left: 5 })
    expect(toyUses(oil, { 'use:it_toy_massage_oil': 2 })).toEqual({ total: 5, left: 3 })
    expect(toyUses(toy('it_toy_eye_mask') as never, {})).toBeNull() // 不是消耗品
    const withUses = itemInfoOf({ item: oil, usesLeft: { left: 3, total: 5 } }, NAMES)!
    expect(withUses.rows.find((r) => r.key === 'uses_left')?.value).toBe('3／5 次')
    expect(itemInfoOf({ item: toy('it_toy_eye_mask') as never }, NAMES)!.rows.find((r) => r.key === 'consumable')?.value).toBe('可重複使用')
  })
  it('背包與商店：名字旁加叫法；商店的分類寫成人道具；道具清單空了有原因；詳細說明讀剩幾次', () => {
    const look = { blueprint: () => undefined, item: (id: string) => PACK_JSON.items.find((i) => i.id === id) as never, part: () => undefined, quickBlock: () => null } as never
    expect(bagEntry(look, { id: 'it_toy_eye_mask', qty: 1 }).name).toBe('晚安（眼罩）')
    expect(src('dialogs/ShopDialog.vue')).toContain("'成人道具'")
    expect(src('dialogs/ShopDialog.vue')).toContain('nameWithAlias(')
    const act = src('components/scene/SceneActions.vue')
    expect(act).toContain('data-pop-empty')
    expect(act).toContain('function emptyWhy')
    expect(act).toContain('usesOf(c)')
    expect(src('components/ItemInfo.vue')).toContain("toyUses(eng.gear.look.item(props.id), eng.state.counters)")
  })
})

describe('⑧ 誘惑沒進場景要說、場景結算的提醒換成看得懂的話', () => {
  it('互動留下的提醒用提示列再說一次', () => {
    const t = src('dialogs/TalkDialog.vue')
    expect(t).toContain('function sayNotices')
    expect(t).toMatch(/else sayNotices\(r\)/)
    expect(t).toContain('sayNotices(out)')
  })
  it('「真心…記成其他」換成白話；別的句子與對不上樣子的原樣', () => {
    const raw = '「真心」是往回拉的，方向和給的 +2 對不上，這一筆記成「其他」。'
    const plain = plainNotice(raw)
    expect(plain).toContain('只會把人往回拉')
    expect(plain).toContain('往下陷 2')
    expect(plain).toContain('改標成「其他」')
    expect(plain).not.toContain('對不上')
    expect(plainNotice('「被迫」是往下推的，方向和給的 -3 對不上，這一筆記成「其他」。')).toContain('往回拉 3')
    expect(plainNotice('「交易」不動沉溺，這一筆記成 0。')).toBe('「交易」不動沉溺，這一筆記成 0。')
    expect(src('lib/scene/sceneView.ts')).toContain('plainNotice(c.notice)')
  })
})

describe('⑤ 戰敗頁右欄跟著事件走', () => {
  const view = (step: string, skipped = false): DefeatViewInfo => ({
    battle: 'b', outcome: 'surrender', step, setting: 'ask', skipped, event: { id: 'e', name: 'E', kind: 'generic', version: 'default', adult: false, tier: null, angel: false }, entry: null, net: false, tethered: false, located: false, inner: null, choices: [],
    accept: { fails_commission: false, money_max: 900, gear_taken: true, lines: ['第 1 段「追上那些偷你東西的人。」要擲一次檢定，結果看骰面。'], companions: [] }, played: null,
  } as unknown as DefeatViewInfo)
  it('還在問：照引擎的預告；事件演的時候與演完之後：不再列開演前的預告，改說一句', () => {
    expect(consequences(view('ask'), null).now.lines).toHaveLength(1)
    const playing = consequences(view('playing'), null).now
    expect(playing.lines).toEqual([])
    expect(playing.note).toBe(PLAYING_NOTE)
    const played = consequences(view('played'), null).now
    expect(played.lines).toEqual([])
    expect(played.note).toBe(PLAYED_NOTE)
    // 不演的版本（只列結果）：結果行照列
    const skipped = consequences(view('played', true), null).now
    expect(skipped.lines).toHaveLength(1)
    expect(skipped.note).toBeUndefined()
    // 現金與裝備那幾列是引擎照現在的狀態算的，一直在
    expect(playing.rows.find((r) => r.k === '現金')?.v).toContain('900')
    expect(src('components/combat/DefeatPanel.vue')).toContain('data-defeat-phase-note')
  })
})

describe('⑨ 內海的畫面端', () => {
  it('新手組：館方借比賽版構裝，不必先裝；沒有 deck 的用自己的甲板', () => {
    const row = { id: 'rookie', own: false, maxGrade: 1 } as never
    expect(bracketRule(row)).toContain('不用先裝')
    expect(bracketRule(row)).not.toContain('要先裝好')
    expect(bracketRule(row)).toContain('甲板用自己的')
    expect(bracketRule({ id: 'rookie', own: false, maxGrade: 1, deck: 'd' } as never)).toContain('甲板都由館方借')
    expect(bracketRule({ id: 'open', own: true, maxGrade: 2 } as never)).toContain('II 級以下')
  })
  it('狀態列的區名用引擎說的（內海不在舊的示意區表裡，不再退回第一區寫蜂巢）', () => {
    expect(src('stores/game.ts')).toContain('where.value.district?.name ?? district.value.name')
    expect(src('components/StatusBar.vue')).toContain('g.districtName')
    expect(src('components/StatusBar.vue')).not.toContain('g.district.name')
  })
  it('在網內開地圖：區域頁列網內的去處，不畫現實的區', () => {
    const c = src('dialogs/CityDialog.vue')
    expect(c).toContain('data-net-region')
    expect(c).toContain('<NetPlaces />')
    expect(c).toMatch(/inNet = computed\(.*atBody/s)
    const n = src('components/NetPlaces.vue')
    expect(n).toContain('data-net-places')
    expect(n).toContain('e.dive.view()')
  })
})

describe('⑩ 畫面雜項', () => {
  it('到頂的「警戒 +0」說明到頂', () => {
    expect(tidyTitle('在接待區的監視器底下走了 2 格（警戒 +0）')).toBe('在接待區的監視器底下走了 2 格（警戒已到上限，沒有再增加）')
    expect(tidyTitle('走了 3 格（警戒 +2）')).toBe('走了 3 格（警戒 +2）')
    expect(tidyTitle('警戒 +10')).toBe('警戒 +10')
  })
  it('名字尾巴的「-200」說明是型號叫法不是價錢', () => {
    expect(modelSuffixNote('通用手槍框-200', 2)).toContain('型號')
    expect(modelSuffixNote('通用手槍框-200', 2)).toContain('II 級')
    expect(modelSuffixNote('急救凝膠', 1)).toBeNull()
    expect(src('components/ItemInfo.vue')).toContain('data-iinfo-model')
  })
  it('選路預覽的地圖和主畫面同一套：別的 T、& 畫成地板、圖例說明記號', () => {
    const s = src('components/commission/StageDialog.vue')
    expect(s).toContain('runCellKind(')
    expect(s).toContain('pvLegend')
    expect(s).toContain('data-pv-legend')
  })
  it('右欄「看得到的守衛」所在的格子不被迷霧蓋住，地圖上有標', () => {
    const m = src('screens/MainScreen.vue')
    expect(m).toContain('guardCells')
    expect(m).toMatch(/runFog = .*guardCells\.value\.has/)
  })
  it('「任務等待中」徽章不蓋右欄：放畫面下方正中（窄畫面排在頁面最底下，見 fix-v015b-R2）', () => {
    const q = src('dialogs/QuestDialog.vue')
    const badge = q.split('\n').find((l) => l.startsWith('.qbadge {'))!
    expect(badge).toContain('left: 50%')
    expect(badge).not.toMatch(/right: var\(--space-5\)/)
    expect(q).toMatch(/@media \(--bp-battle-phone\) \{[\s\S]*?\.qbadge \{ position: static; transform: none/)
  })
  it('帳單倒數看引擎說的下一次結算：週一 06:00 之前是 0 天（今天），結過之後才是 7 天', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.pickWorld('formal')
    e.newGame({ seed: 11, run: 'r', draft: { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] } as unknown as CreationDraft, world: 'formal' })
    const g = useGame()
    const toMin = (t: { day: number; hour: number; minute: number }): number => (t.day - 1) * 1440 + t.hour * 60 + t.minute
    const at = (): number => toMin(e.bills.preview().at)
    const now = (): number => toMin(e.state.time)
    expect(g.billIn).toBe(e.bills.preview().at.day - e.state.time.day)
    expect(g.billIn).toBe(6) // 第 1 天起算，第 7 天週一 06:00 收租
    // 走到結算前 4 分鐘：還沒結，倒數是 0（以前只看星期，會寫成 7 天）
    g.advance(at() - now() - 4)
    expect(at() - now()).toBe(4)
    expect(g.billIn).toBe(0)
    // 結算那一刻的星期（週一）和以前一樣算 0：舊算法在這時寫 7；新算法看引擎的下一次結算還沒到
    expect(e.clock.daysToMonday).toBe(0)
    expect(src('components/StatusBar.vue')).toContain("g.billIn === 0 ? '今天'")
  })
})

describe('⑫ 建角寫清楚授權鎖每週要付授權費', () => {
  it('第 6 步：帶授權鎖的義體那一件寫提醒，右欄列出已經選了的', () => {
    const s = src('components/creation/CyberStep.vue')
    expect(s).toContain('LICENSE_TRAIT')
    expect(s).toContain('data-license-note')
    expect(s).toContain('data-license-picked')
    expect(s).toContain('每週帳單要付授權費')
    expect(s).toMatch(/licensedIds = computed/)
  })
})
