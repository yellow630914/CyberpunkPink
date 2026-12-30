// 長局修正 T7（dev/work/fix-long.md；cpp-ui）：錢包圖示、只收現金、結算後讀上一週、代名詞、重傷寫在骰面與角色頁、委託等級 NaN、不露代號、灰掉的原因、戰利品同一種併成一格。
import { describe, expect, it, vi } from 'vitest'
import type { Report } from '@engine/src'
import { FORMAL_BASE } from '../../src/data/formal'
import { gradeOf } from '@engine/src/features/fixer'
import { favorsOf } from '@engine/src/features/favors'
import { makeActor } from '@engine/src/testkit'
import { gradeRoman, mapCell } from '../../src/lib/commissionView'
import { SCENERY_CELL } from '../../src/lib/worldView'
import { effectText } from '../../src/lib/bodyView'
import { tierOf } from '../../src/lib/logTier'
import { billPayHint, moneyKind } from '../../src/lib/lifeView'
import { awayMoneyKind } from '../../src/lib/awayView'
import { defeatStory, defeatStoryId, spoilsOf } from '../../src/lib/afterBattleView'
import { logEntryOf } from '../../src/lib/engineView'
import { favorRows } from '../../src/lib/peopleView'
import { woundRow } from '../../src/lib/conditionRows'
import ConditionRows from '../../src/components/ConditionRows.vue'
import awayMenuSrc from '../../src/components/away/AwayMenu.vue?raw'
import awayLastSrc from '../../src/components/away/AwayLast.vue?raw'
import commissionSrc from '../../src/screens/CommissionScreen.vue?raw'
import fixerSrc from '../../src/dialogs/FixerDialog.vue?raw'
import takeSrc from '../../src/components/commission/TakePanel.vue?raw'
import liveSrc from '../../src/dialogs/LiveDialog.vue?raw'
import leadSrc from '../../src/components/quest/LeadJournal.vue?raw'
import opinionSrc from '../../src/screens/OpinionScreen.vue?raw'
import stageSrc from '../../src/components/commission/StageDialog.vue?raw'
import gridSrc from '../../src/components/GridMap.vue?raw'
import { createPinia, setActivePinia } from 'pinia'
import { Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { joinChanges } from '@engine/src/features/roster'
import AwayMenu from '../../src/components/away/AwayMenu.vue'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../whitebox/S5a-helper'
import { html, setup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const rep = (o: object): Report => ({ id: 'r', kind: 'combat', action: 'battle.end', time: { start: { day: 1, hour: 0, minute: 0 }, end: { day: 1, hour: 0, minute: 0 } }, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'win', summary: 'x' }, ...o }) as unknown as Report

describe('T7 43：委託等級寫成羅馬數字的不變 NaN', () => {
  it('內容寫 I～IV、產生的寫數字，都換得出羅馬數字；兩個畫面都走引擎的 gradeOf', () => {
    for (const [g, t] of [['I', 'I'], ['III', 'III'], [2, 'II'], [undefined, 'I']] as const) expect(gradeRoman(gradeOf({ grade: g } as never))).toBe(t)
    for (const s of [commissionSrc, fixerSrc]) { expect(s).toContain('gradeRoman(gradeOf('); expect(s).not.toMatch(/Number\([^)]*commission\.grade/) }
  })
})

describe('T7 22、30：錢包', () => {
  it('派工的錢照引擎規則的 pool 畫圖示', async () => {
    const s = await setup({ begin: false })
    expect(s.e.away.pool()).toBe('cred')
    expect([awayMoneyKind('cred'), awayMoneyKind('cash')]).toEqual([moneyKind('cred'), moneyKind('cash')])
    for (const x of [awayMenuSrc, awayLastSrc]) expect(x).not.toContain('kind="cash"')
  })
  it('帳單那一格：可以換、只收現金、不收現金各一句', () => {
    expect(billPayHint({ cashOk: true, pool: 'cred' })).toContain('換成另一種錢')
    expect(billPayHint({ cashOk: false, pool: 'cash' })).toBe('只收現金')
    expect(billPayHint({ cashOk: false, pool: 'cred' })).toBe('這一項不收現金')
  })
})

describe('T7：派工的打工選項分做法列（T6 的 work:<工作>:<做法>）', () => {
  it('人偶館一種做法一列，名字帶做法、有價錢、沒有「當 0」；每一列各自選得到', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.pickWorld('formal')
    const sg = e.creation.suggested(DRAFT as never)
    expect(e.newGame({ seed: 7, draft: { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as never, world: 'formal' })).toEqual([])
    expect(e.commit({ summary: '進名冊', changes: [{ op: 'actor.add', actor: makeActor({ id: 'r_ann', name: '安', role: 'npc', skills: { perform: 1 } }) }] as never })).toBeNull()
    expect(e.commit({ summary: '進名冊', changes: joinChanges(new Game({ features: allFeatures(), content: [CORE_PACK] }).k, e.state, 'r_ann', {}) })).toBeNull()
    const jobs = e.away.view().rows.find((r) => r.who === 'r_ann')!.jobs.filter((j) => j.id.startsWith('work:jb_hanmu_doll'))
    expect(jobs.map((j) => j.id)).toEqual(['work:jb_hanmu_doll:chip', 'work:jb_hanmu_doll:awake'])
    const h = await html(pinia, AwayMenu, { who: 'r_ann' })
    for (const j of jobs) { expect(j.name).toContain('（'); expect(h).toContain(j.name); expect(h).toContain(`data-away-pick="${j.id}:`); expect(j.rows.every((r) => r.pay > 0)).toBe(true) }
    expect(h).not.toContain('當 0')
    expect(h).not.toContain('NaN')
  })
})

describe('T7 37：重傷', () => {
  const part = (label: string, value: number, source: string) => ({ label, value, source })
  it('骰面帶出身體狀況扣的那幾項；沒有就沒有這個欄位', () => {
    const roll = (parts: object[]) => ({ natural: 10, total: 9, dc: 12, degree: 'fail', parts })
    const r = (parts: object[]) => logEntryOf(rep({ action: 'x', timeline: [{ layer: 'meat', text: '', roll: roll(parts) }] })).roll!
    expect(r([part('潛行', 1, 'skill'), part('重傷', -2, 'condition')])).toMatchObject({ mod: -1, hurt: ['重傷 −2'] })
    expect(r([part('潛行', 1, 'skill'), part('睡得好', 1, 'condition')])).toMatchObject({ hurt: ['睡得好 +1'] })
  })
  it('不變式 5205：檢定卡寫檢定的那一項基本功（0 級也是），不寫成加值的名字；其他加減一項一項寫出來，屬性與基本功不重複', () => {
    const roll = { natural: 4, total: 8, dc: 13, degree: 'fail', skill: 'perform', attr: 'charm', parts: [part('魅力', 2, 'attr'), part('演技派', 2, 'skill'), part('名媛共鳴', 2, 'skill'), part('超重', -2, 'gear')] }
    const card = (r: object) => logEntryOf(rep({ action: 'x', timeline: [{ layer: 'meat', text: '', roll: r }] })).roll!
    expect(card(roll)).toMatchObject({ skill: '表演', mod: 4, hurt: ['演技派 +2', '名媛共鳴 +2', '超重 −2'] })
    expect(card({ ...roll, parts: [part('表演', 3, 'skill'), part('演技派', 2, 'skill')] })).toMatchObject({ skill: '表演', mod: 5, hurt: ['演技派 +2'] })
    expect(card({ ...roll, parts: [part('魅力', 2, 'attr'), part('表演', 3, 'skill')] })).not.toHaveProperty('hurt')
  })
  it('角色頁的暫時狀態：生命低於一半才多一列', async () => {
    const s = await setup({ begin: false })
    expect(s.e.contract.wound()).toBeNull()
    expect(woundRow(null)).toBeNull()
    expect(await html(s.pinia, ConditionRows, {})).not.toContain('data-condition="wounded"')
    const pc = s.e.state.pc!
    expect(s.e.commit({ summary: '受傷', changes: [{ op: 'actor.track', id: pc, track: 'hp', delta: -((s.e.state.actors[pc]!.hp as number) - 1) }] as never })).toBeNull()
    expect(s.e.contract.wound()).toBe(-2)
    const h = await html(s.pinia, ConditionRows, {})
    expect(h).toContain('data-condition="wounded"')
    expect(h).toContain('檢定 −2')
  })
})

describe('T7 35、39、40：代名詞與代號', () => {
  it('中間人的代名詞用引擎的 pronoun；直播標籤、線索、連動用名字', () => {
    expect(takeSrc).toContain('board.value.pronoun')
    expect(takeSrc.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && l.includes('她'))).toEqual([])
    expect(liveSrc).toContain('tags.map(tagName)')
    expect(leadSrc).not.toContain('?? r.from')
    for (const id of ['idol.guard', 'event', 'shop_lesson', 'shop_guest', 'shop_blueprint']) expect(leadSrc).toContain(id)
    expect(opinionSrc).toContain('link_names?.[i]')
  })
  it('臨時人物離場後，人情寫記下時的名字，不寫 tmp_ 代號', async () => {
    const s = await setup({ begin: false })
    const f = { id: 'fv1', who: 'tmp_19_a', size: 'small', name: '小林', at: s.e.state.time }
    const favors = { ...favorsOf(s.e.state), owed_to_pc: [f] } as never
    expect(favorRows(favors, 'owed_to_pc', s.e.people.favorName)[0]!.whoName).toBe('小林')
  })
  it('離場的人在別處（隊伍、輿論戰……）也用紀錄裡的名字', async () => {
    const s = await setup({ begin: false })
    expect(s.e.commit({ summary: '來', changes: [{ op: 'actor.add', actor: makeActor({ id: 'tmp_1_a', name: '過客' }) }] as never })).toBeNull()
    expect(s.e.commit({ summary: '走', changes: [{ op: 'actor.remove', id: 'tmp_1_a' }] as never })).toBeNull()
    expect(s.e.state.actors.tmp_1_a).toBeUndefined()
    expect(s.e.fixer.actorName('tmp_1_a')).toBe('過客')
  })
})

describe('T7 34：灰掉寫原因', () => {
  it('出發鈕：選好的那條路現在不能走（剛倒下、還在燒傷）時寫引擎的原因', () => {
    expect(stageSrc).toContain('sel ? (selBlock ?? opPrep?.prep.block ??')
  })
})

describe('T7：地圖棋子不攔點擊（子網巡邏站在通道上）', () => {
  it('點棋子等於點它站的那一格；沒有只發、沒人接的 token 事件', () => {
    expect(gridSrc).toMatch(/class="tok"[^>]*@click\.stop="t\.kind !== 'me' && emit\('cell', \{ x: t\.x, y: t\.y \}\)"/)
    expect(gridSrc).not.toContain("'token'")
  })
})

describe('T7：T6、T8 給的欄位接上', () => {
  it('正式內容的每一位中間人，看板都帶代名詞；委託地圖的擺設走得過去', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.pickWorld('formal')
    const got = (FORMAL_BASE.content as Record<string, Array<{ id: string }>>).fixer!.map((f) => e.fixer.board(f.id).pronoun)
    expect(got.length).toBeGreaterThan(0)
    for (const p of got) expect(['她', '他', '對方']).toContain(p)
    expect(got.some((p) => p !== '對方')).toBe(true)
    expect(mapCell('scenery')).toEqual(SCENERY_CELL)
  })
  it('單一基本功的加值寫技能名，不寫 skill_ 代號', async () => {
    await setup({ begin: false })
    const t = effectText({ stat: 'skill_stealth', amount: 1 } as never, { attr: (x) => x, skill: (x) => x })
    expect(t).not.toContain('skill_')
    expect(t).toMatch(/\+1$/)
  })
  it('戰敗的開頭寫在 defeat.view 時，日誌分層和 defeat.pending 一樣是正文', () => {
    expect(tierOf({ action: 'defeat.view', outcome: { result: 'defeat' } }, null)).toBe(tierOf({ action: 'defeat.pending' }, null))
    expect(tierOf({ action: 'defeat.view', outcome: { result: 'view' } }, null)).toBe(2)
  })
})

describe('T7 戰鬥之後', () => {
  it('同一種成品掉兩件（各一筆變更）併成一格，id 不重複', () => {
    const s = spoilsOf([rep({ changes: [{ op: 'item', id: 'gun', qty: 1 }, { op: 'item', id: 'med', qty: 2 }, { op: 'item', id: 'gun', qty: 1 }] })])!
    expect(s.items).toEqual([{ id: 'gun', qty: 2 }, { id: 'med', qty: 2 }])
  })
  it('戰敗的開頭留到 defeat.view 才寫時，讀那一份；只寫「你選擇看」的不算', () => {
    const pend = rep({ id: 'p', action: 'defeat.pending', outcome: { result: 'defeat', summary: '你輸了。' } })
    const held = rep({ id: 'v', action: 'defeat.view', outcome: { result: 'defeat', summary: '醒來時……' } })
    const plain = rep({ id: 'w', action: 'defeat.view', outcome: { result: 'view', summary: '你選擇看完戰敗事件。' } })
    expect([defeatStory([pend, held]), defeatStoryId([pend, held])]).toEqual(['醒來時……', 'v'])
    expect([defeatStory([pend, plain]), defeatStoryId([pend, plain])]).toEqual(['你輸了。', 'p'])
  })
})
