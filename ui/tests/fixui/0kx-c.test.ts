// 0kx-C：r41 重驗的介面錯誤。引擎用真的（正式世界）；畫面的部分用原始碼與純函式檢查。
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyUiLanguage, flushUiConversion } from '../../src/i18n/uiScript'
import { FElement, FText, installFakeDom } from '../i18n/fakeDom'
import { kindOf, kindVariants, withKind } from '../../src/lib/kindPick'
import { startGame } from '../helpers/gapsWorld'
import eventSrc from '../../src/components/EventBody.vue?raw'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import guidesSrc from '../../src/lib/useGuides.ts?raw'
import talkSrc from '../../src/dialogs/TalkDialog.vue?raw'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'
import fieldSrc from '../../src/components/editor/FieldRow.vue?raw'

describe('0kx-C 第 2b 項：簡體切來切去，切回繁體要全部換回', () => {
  let dom: ReturnType<typeof installFakeDom>
  beforeEach(() => { dom = installFakeDom() })
  afterEach(() => { applyUiLanguage('zh-Hant'); dom.restore() })
  it('繁→簡→繁→簡→繁：第二輪轉的節點也要換回原文', () => {
    const a = new FElement('span', { title: '儲存遊戲' }); a.append(new FText('設定'))
    dom.body.append(a)
    const t = a.children[0] as FText
    applyUiLanguage('zh-Hans'); flushUiConversion()
    expect(t.nodeValue).toBe('设定')
    applyUiLanguage('zh-Hant')
    expect(t.nodeValue).toBe('設定')
    applyUiLanguage('zh-Hans'); flushUiConversion()
    expect(t.nodeValue).toBe('设定')
    expect(a.getAttribute('title')).toBe('保存游戏')
    applyUiLanguage('zh-Hant')
    expect(t.nodeValue).toBe('設定')
    expect(a.getAttribute('title')).toBe('儲存遊戲')
  })
})

describe('0kx-C 第 2c 項：事件結果框的摘要是介面文字，只有 AI 正文不轉字', () => {
  it('結果段落與開頭正文只在 AI 寫的時候帶 data-no-convert', () => {
    expect(eventSrc).toMatch(/:data-no-convert="result\.hasText \? '' : undefined"/)
    expect(eventSrc).toMatch(/:data-no-convert="bodyIsAi \? '' : undefined"/)
  })
})

describe('0kx-C 第 3 項：招募灰鈕與在隊上的地點', () => {
  it('招募的原因補上引擎的 nearBlock；在隊上的人不再寫「現在在別處」', async () => {
    expect(rosterSrc).toContain('?? r.info.far')
    expect(rosterSrc).toMatch(/inParty\) return null/)
    const { e } = startGame({})
    const id = Object.keys(e.state.actors).find((x) => x !== e.state.pc && e.people.npc(x))
    expect(id).toBeTruthy()
    const info = e.people.recruitInfo(id!)
    expect('far' in info).toBe(true)
  })
})

describe('0kx-C 第 5 項：任務開頭的種類選單', () => {
  const node = { oneOf: [
    { type: 'object', properties: { kind: { const: 'auto' }, requires: {} }, 'x-cpp': { label: 'auto：條件成立就開始' } },
    { type: 'object', properties: { kind: { const: 'npc' }, npc: {}, requires: {} }, 'x-cpp': { label: 'npc：和那位 NPC 談那件事' } },
  ] }
  it('列出每一種與它的欄位；換種類留下共有的欄位', () => {
    const v = kindVariants(node)
    expect(v.map((x) => x.kind)).toEqual(['auto', 'npc'])
    expect(v[1]!.label).toContain('NPC')
    expect(withKind({ kind: 'npc', npc: 'x', requires: { a: 1 } }, v, 'auto')).toEqual({ kind: 'auto', requires: { a: 1 } })
    expect(kindOf({ kind: 'npc' })).toBe('npc')
  })
  it('不是「種類不同」的 oneOf（字串或陣列）不當成選單', () => {
    expect(kindVariants({ oneOf: [{ type: 'string' }, { type: 'array' }] })).toEqual([])
  })
  it('FieldRow 在 json 格上面加選單；設定的「遊戲」頁有這一局的世界包', () => {
    expect(fieldSrc).toContain('data-kind-pick')
    expect(settingsSrc).toContain('WorldPackSwap')
  })
})

describe('0kx-C 第 6 項：標題畫面看過的指南記在瀏覽器', () => {
  it('沒有一局時按「知道了」記下，之後不再跳', () => {
    expect(guidesSrc).toContain('cpp-guides-title-seen-v1') // 舊的鍵還讀（0lc-D 起新鍵是 cpp-guides-seen-v1）
    expect(guidesSrc).toMatch(/const done = seenSet\(\)/)
    expect(guidesSrc).toMatch(/function markSeen\(id: string\) \{ rememberSeen\(id\)/)
  })
})

describe('0kx-C 第 1 項：做法面板', () => {
  it('問做法接 askBigOptions；AI 沒過檢查時寫引擎的原因', () => {
    expect(talkSrc).toMatch(/@click="askBig"/)
    expect(talkSrc).toContain('data-big-problems')
  })
})

describe('0kx-C 追加：快駭程式的說明與等級', () => {
  it('info 帶得出說明；等級與價錢取最低一級；背包與商店的等級來源認得快駭', () => {
    const { e } = startGame({})
    const id = 'cs_loop_camera'
    const info = e.gear.info(id)
    expect(info).not.toBeNull()
    expect(info!.desc).toContain('攝影機')
    expect(info!.grade).toBe(1)
    expect(e.deck.program(id)).toMatchObject({ grade: 1, legal: 'register' })
  })
})

describe('0kx-C 追加：戰敗後果的說明、戰敗地點標籤、感載飄字', () => {
  const view = (fails: boolean, step: string) => ({ step, skipped: false, accept: { fails_commission: fails, money_max: 0, gear_taken: false, companions: [], lines: ['x'] }, choices: [] }) as never
  it('委託會失敗時，演完／演到一半的說明寫收回與留下的；不失敗照舊', async () => {
    const m = await import('../../src/lib/afterBattleView')
    const inC = { name: '某委託' }
    expect(m.consequences(view(true, 'played'), inC).now.note).toBe(m.PLAYED_FAIL_NOTE)
    expect(m.consequences(view(true, 'playing'), inC).now.note).toBe(m.PLAYING_FAIL_NOTE)
    expect(m.PLAYED_FAIL_NOTE).toContain('性經歷')
    expect(m.PLAYED_FAIL_NOTE + m.PLAYING_FAIL_NOTE).not.toContain('記憶')
    expect(m.consequences(view(false, 'played'), inC).now.note).toBe(m.PLAYED_NOTE)
    expect(m.consequences(view(true, 'played'), null).now.note).toBe(m.PLAYED_NOTE)
    expect(m.consequences(view(true, 'ask'), inC).kept.rows.map((r) => r.k)).toContain('性經歷')
  })
  it('感載飄字：正數 +N、負數 −N', async () => {
    const { loadText } = await import('../../src/fx/battle')
    expect(loadText(3)).toBe('感載 +3')
    expect(loadText(-1)).toBe('感載 −1')
  })
  it('battlePlace 沒有副本時問引擎的 report.where 標籤', async () => {
    const src = (await import('../../src/stores/engine.ts?raw')).default
    expect(src).toContain('reportLabelOf(game.k, game.state)')
  })
})
