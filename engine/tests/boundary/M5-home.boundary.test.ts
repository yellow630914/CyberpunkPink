// 邊界測試：家園（DOWNTIME 7.1～7.7、7.10；dev/work/M5-plan.md「審查與測試的重點」夾值與邊界、「home 擺放出界與壓門口」）。
// cpp-tester-boundary 寫的。已有白箱的隨機長串（M5-home-walk.whitebox：守恆、重疊、大門口、容量不超載）；這一份補數值的邊界表與規格寫明的每一個原因句。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 擺放的座標 | 版面內的地板格；(x, y) 出界、牆、門、走廊、小數、NaN、Infinity、2^31 | DOWNTIME 7.4「擺放的原因」 | (−1, 1)、(1, −1)、(13, 1)、(0, 0)、(12, 6)、大門 E、連接門、走廊、1.5、NaN、Infinity、1e9：每一個都是 ActionBlocked、原因是規格列的那幾句之一、狀態不動 |
// | 2 | 轉向 | 0、90、180、270 | DOWNTIME 7.4 | 45、−90、360、1.5：擋下 |
// | 3 | 整件家具的範圍 | 整件在同一間房、不壓牆、不出界；轉 90 度寬高對調 | DOWNTIME 7.4 | 床 1×2 在房間最下一排（會伸進走廊）、轉向前後的邊界；沙發 2×1 在右牆邊 |
// | 4 | 家具位 | 房間自己寫的 slots（沒寫 6）；固定設備不算 | DOWNTIME 7.1、7.4 | 主室 6：第 6 件可以、第 7 件擋（「主室的家具位滿了（6／6）」）；浴廁 2：第 3 件擋；固定設備不佔位 |
// | 5 | 大門口與出入口 | 不能擋；放下之後從大門走得到的地板仍要走得到（相對判斷，本來就走不到的不算） | DOWNTIME 7.4 | 大門 E、大門口 (4,1)、連接門 (7,3)；一排家具封住主室的最後一格：「會把路堵死」，差一格就可以 |
// | 6 | 儲物的容量（種） | 置物箱 12、衣櫃 20、鐵皮櫃 30、倉庫貨架 50、保險箱 6、暗格 4；倉庫用途 +25% 各自捨去（12→15、20→25、30→37、50→62），保險箱與暗格沒有加成 | DOWNTIME 7.7 | 容量表逐列；裝到 容量−1、容量、容量+1 種；同一種再放多少個都不佔新的一種；數量 0、−1、1.5、比身上多 1 |
// | 7 | 舒適度三段 | 6 睡得好、12 精神飽滿、20 安穩（取最高的一段）；總分可以是負的 | DOWNTIME 7.6 | 總分 −100～100 全部：5、6、11、12、19、20、21；每一個總分取到的段、離下一段差多少 |
// | 8 | 舒適度的各項 | 家具合計＋套組（同風格 4 件 +2）＋住處自帶（−20～20）＋住戶與家務 − 擁擠（每多一人 −2，沒有床的住處 −2） | DOWNTIME 7.6 | 同風格 3、4、8 件；床位 0、1、2、人數多於床位；總分 = 各項的和；家具舒適 −20～50、住處舒適 −20～20 的資料驗證（含 ±1） |
// | 9 | 上門的機率 | max(0, 最高的敵對值 − 30 − 隱蔽 × 8 − 看門的 15)，曝光 ×2，夾在 0～100；隱蔽上限 6；敵對值 80 以上擲兩次 | DOWNTIME 7.10 | 敵對值 0、29、30、31、38、79、80、100；隱蔽 0～10；曝光；性質：任意組合 0 ≤ 機率 ≤ 100、整數、對得上式子；同分取 id 排前面的勢力 |
// | 10 | 資料的範圍 | 隱蔽 0～6、儲物 0～200、床 0～10、座位 0～20、大小 1～12、家具位 0～100 | 資料驗證 | 下限−1、下限、上限、上限+1 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { ContentPack, GameState } from '../../src'
import { ActionBlocked, clone, meterOf } from '../../src'
import {
  comfortOf, concealOf, enterDraft, homeRules, moveDraft, pickUpDraft, placeBlock, placeDraft, readHome, rotateDraft, setRoomUseDraft, stashPutDraft, stashView, visitOddsFor,
} from '../../src/features/home'
import { furnProblems } from '../../src/features/home/furn'
import { residenceProblems, ruleProblems } from '../../src/features/home/model'
import { tierFor } from '../../src/features/home/comfort'
import { HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, giveItem, walkTo } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 120_000 })

// ---------------------------------------------------------------------------------------------
// 假資料：不佔家具位的固定設備、一批小東西（儲物的種數）、一批同風格的小家具、一件大的床

const item = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const furn = (id: string, name: string, f: Record<string, unknown>) => item(id, name, { furniture: { comfort: 0, function: 'decor', size: [1, 1], ...f } })
const JUNK = Array.from({ length: 80 }, (_, i) => `it_bt_junk${String(i).padStart(2, '0')}`)
const EXTRA: ContentPack = {
  id: 'home_boundary_pack',
  content: {
    item: [
      furn('it_bt_fixed', '固定的浴缸', { fixed: true, comfort: 1 }),
      furn('it_bt_neon', '霓虹小燈', { comfort: 1, style: 'neon' }),
      furn('it_bt_deco', '小擺飾', { comfort: 1 }),
      furn('it_bt_lux', '豪華的沙發', { comfort: 50, size: [1, 1] }),
      furn('it_bt_junk_box', '大鐵櫃', { function: 'storage', storage: 30, size: [1, 1] }),
      furn('it_bt_wardrobe', '衣櫃', { function: 'storage', storage: 20, size: [1, 1], comfort: 1 }),
      ...JUNK.map((id) => item(id, `小東西${id.slice(-2)}`)),
    ],
  } as ContentPack['content'],
}

type Base = ReturnType<typeof readHome>['bases'][string]
const baseOf = (g: Game): Base => readHome(g.state).bases[HOME_RESIDENCE]!
/** 家的畫面（二級版面 13×8，大門 E 在 (4,0)，主室 a x1..6 y1..4，浴廁 b x8..11 y1..4，走廊 y5..6；連接門 (7,3)） */
function home(o: { bare?: boolean; noLodger?: boolean } = {}): Game {
  const { game } = HOME_SETUPS.furnished({ noLodger: true, bare: true, content: [EXTRA], ...o })
  for (const id of ['it_bt_fixed', 'it_bt_neon', 'it_bt_deco', 'it_bt_lux', 'it_bt_junk_box', 'it_bt_wardrobe', ...Object.values(HOME_ITEMS)]) giveItem(game, id, 12)
  for (const id of JUNK) giveItem(game, id, 5)
  game.commit(enterDraft(game.k, game.state))
  return game
}
const why = (g: Game, req: Parameters<typeof placeBlock>[2]): string | null => placeBlock(g.k, g.state, req)
const put = (g: Game, item: string, x: number, y: number, rot?: 0 | 90 | 180 | 270): void => void g.commit(placeDraft(g.k, g.state, { item, x, y, ...(rot !== undefined ? { rot } : {}) }))

/** 設計書 7.4 節列的擺放原因（一條一個句子；有名字、有數字的用模式） */
const REASONS: RegExp[] = [
  /^不能擋住門。$/, /^不能擋住出入口。$/, /^不能擺在這裡。$/, /^壓到牆了。$/, /^走廊不能擺家具。$/, /^整件要放在同一間房裡。$/, /^和「.+」重疊。$/, /^有人站在那裡。$/,
  /^.+的家具位滿了（\d+／\d+）。$/, /^只能放在放得下機甲的房間（車庫）。$/, /^只能放在倉庫或店面的後場。$/, /^超出地圖。$/, /^施工中，新的區域還不能擺。$/, /^沒畫好版面，不能擺設。$/, /^會把路堵死。$/,
  // 版面以外的入口原因（不是設計書 7.4 的擺放原因，是別的條件）
  /^轉向只能是 0、90、180、270 度。$/, /^這不是家具。$/, /^背包裡沒有這件家具。$/,
]
const isReason = (s: string): boolean => REASONS.some((r) => r.test(s))

// ---------------------------------------------------------------------------------------------
// 1～5. 擺放

describe('邊界 DOWNTIME 7.4：擺放的座標、轉向、整件範圍', () => {
  it('座標逐一：出界、牆、大門、大門口、連接門、走廊——每一個都擋下，原因是規格列的那幾句之一', () => {
    const g = home()
    const cases: Array<[number, number, string]> = [
      [-1, 1, '超出地圖。'], [1, -1, '超出地圖。'], [13, 1, '超出地圖。'], [1, 8, '超出地圖。'], [13, 7, '超出地圖。'], [12, 8, '超出地圖。'], [-1, -1, '超出地圖。'],
      [0, 0, '壓到牆了。'], [0, 3, '壓到牆了。'], [12, 6, '壓到牆了。'], [12, 7, '壓到牆了。'], [7, 1, '壓到牆了。'], [5, 7, '壓到牆了。'],
      [4, 0, '不能擋住門。'], [7, 3, '不能擋住門。'],
      [4, 1, '會把路堵死。'], [3, 5, '走廊不能擺家具。'], [11, 6, '走廊不能擺家具。'], [1, 6, '走廊不能擺家具。'],
    ]
    for (const [x, y, want] of cases) expect(why(g, { item: 'it_bt_deco', x, y }), `(${x}, ${y})`).toBe(want)
    // 版面內的地板格都可以：四個角（主室 (1,1)、(6,4)；浴廁 (8,1)、(11,4)）
    for (const [x, y] of [[1, 1], [6, 4], [8, 1], [11, 4]] as const) expect(why(g, { item: 'it_bt_deco', x, y }), `(${x}, ${y})`).toBeNull()
  })

  it('性質：任意的座標（含小數、NaN、Infinity、2^31、負的）與轉向——要嘛可以擺、要嘛 ActionBlocked 而且原因是規格列的句子；不丟別種錯、不改狀態；擺得下的座標一定是版面內的整數格', () => {
    const g = home()
    const snap = JSON.stringify(g.state)
    const coord = fc.oneof(fc.integer({ min: -3, max: 16 }), fc.double({ min: -3, max: 16, noNaN: true }), fc.constantFrom(Number.NaN, Infinity, -Infinity, 2 ** 31, -(2 ** 31), 1e300, 2 ** 53))
    const rotArb = fc.constantFrom<number | undefined>(undefined, 0, 90, 180, 270, 45, -90, 360, 1.5, Number.NaN)
    const itemArb = fc.constantFrom('it_bt_deco', HOME_ITEMS.bed, HOME_ITEMS.sofa, HOME_ITEMS.bench, 'it_bt_fixed')
    fc.assert(fc.property(itemArb, coord, coord, rotArb, (it, x, y, rot) => {
      let reason: string | null
      try { reason = placeBlock(g.k, g.state, { item: it, x, y, ...(rot !== undefined ? { rot: rot as never } : {}) }) } catch (e) { expect(e, `(${x}, ${y}) rot ${rot} 丟了不是 ActionBlocked 的錯`).toBeInstanceOf(ActionBlocked); return }
      if (reason === null) {
        expect(Number.isInteger(x) && Number.isInteger(y), `(${x}, ${y}) 擺得下卻不是整數格`).toBe(true)
        expect(x >= 1 && y >= 1 && x <= 11 && y <= 6, `(${x}, ${y}) 擺得下卻在版面外`).toBe(true)
        expect(rot === undefined || [0, 90, 180, 270].includes(rot)).toBe(true)
      } else expect(isReason(reason), `(${x}, ${y}) rot ${rot}：「${reason}」不是規格列的原因`).toBe(true)
      expect(JSON.stringify(g.state)).toBe(snap)
    }), { numRuns: 500 })
  })

  it('轉向：0、90、180、270 可以；45、−90、360、1.5 擋下（原因是一句話、狀態不動）', () => {
    const g = home()
    for (const rot of [0, 90, 180, 270]) expect(why(g, { item: 'it_bt_deco', x: 1, y: 1, rot: rot as never }), `rot ${rot}`).toBeNull()
    for (const rot of [45, -90, 360, 1.5]) expect(why(g, { item: 'it_bt_deco', x: 1, y: 1, rot: rot as never }), `rot ${rot}`).toBe('轉向只能是 0、90、180、270 度。')
  })

  it('整件的範圍：床 1×2 在主室最下一排（y=4）會伸進走廊→擋；轉 90 度（2×1）在 (5,4) 可以、在 (6,4) 壓到牆；沙發 2×1 在 (5,1) 可以、(6,1) 壓到牆；轉 90 度的沙發在 (6,3) 變 1×2 可以、(6,4) 伸進走廊', () => {
    const g = home()
    expect(why(g, { item: HOME_ITEMS.bed, x: 3, y: 4 })).toBe('走廊不能擺家具。')
    expect(why(g, { item: HOME_ITEMS.bed, x: 3, y: 3 })).toBeNull()
    expect(why(g, { item: HOME_ITEMS.bed, x: 5, y: 4, rot: 90 })).toBeNull()
    expect(why(g, { item: HOME_ITEMS.bed, x: 6, y: 4, rot: 90 })).toBe('壓到牆了。')
    expect(why(g, { item: HOME_ITEMS.sofa, x: 5, y: 1 })).toBeNull()
    expect(why(g, { item: HOME_ITEMS.sofa, x: 6, y: 1 })).toBe('壓到牆了。')
    expect(why(g, { item: HOME_ITEMS.sofa, x: 6, y: 3, rot: 90 })).toBeNull()
    expect(why(g, { item: HOME_ITEMS.sofa, x: 6, y: 4, rot: 90 })).toBe('走廊不能擺家具。')
  })

  it('重疊：同一格擺兩件；兩件的角相碰（不重疊）可以；站著的人腳下（大門口）不能擺', () => {
    const g = home()
    put(g, 'it_bt_deco', 2, 2)
    expect(why(g, { item: 'it_bt_deco', x: 2, y: 2 })).toBe('和「小擺飾」重疊。')
    expect(why(g, { item: 'it_bt_deco', x: 3, y: 3 })).toBeNull()
    expect(why(g, { item: HOME_ITEMS.sofa, x: 1, y: 2 })).toBe('和「小擺飾」重疊。')
    expect(why(g, { item: HOME_ITEMS.sofa, x: 0, y: 2 })).toBe('壓到牆了。')
  })
})

describe('邊界 DOWNTIME 7.1、7.4：家具位與路堵死', () => {
  it('主室 6 個家具位：第 6 件可以、第 7 件擋（「主室的家具位滿了（6／6）。」）；收回一件又可以擺', () => {
    const g = home()
    const cells: Array<[number, number]> = [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]]
    cells.forEach(([x, y]) => put(g, 'it_bt_deco', x, y))
    expect(baseOf(g).furniture).toHaveLength(6)
    expect(why(g, { item: 'it_bt_deco', x: 5, y: 1 })).toBe('主室的家具位滿了（6／6）。')
    g.commit(pickUpDraft(g.k, g.state, baseOf(g).furniture[0]!.uid))
    expect(why(g, { item: 'it_bt_deco', x: 5, y: 1 })).toBeNull()
  })

  it('浴廁 2 個家具位：第 3 件擋；固定設備不佔家具位（浴缸擺了還可以再擺兩件）', () => {
    const g = home()
    put(g, 'it_bt_fixed', 11, 4)
    put(g, 'it_bt_deco', 8, 1)
    put(g, 'it_bt_deco', 9, 1)
    expect(why(g, { item: 'it_bt_deco', x: 10, y: 1 })).toBe('浴廁的家具位滿了（2／2）。')
    // 固定設備再擺一件：仍然不佔位
    expect(why(g, { item: 'it_bt_fixed', x: 11, y: 3 })).toBeNull()
  })

  it('路堵死是相對判斷（放下之後，從大門走得到的地板仍要走得到）：主室與浴廁有連接門 (7,3)，所以要先擺 (6,3) 把門口封住，再用最下一排封住通往走廊的缺口——最後一件封死的擋「會把路堵死。」、差一格的可以', () => {
    const g = home()
    put(g, 'it_bt_deco', 6, 3)          // 擋住連接門的出口：浴廁還能從走廊繞進去，所以可以
    put(g, HOME_ITEMS.sofa, 1, 4)       // y=4 的 x1..2
    put(g, HOME_ITEMS.sofa, 5, 4)       // x5..6：只剩 x3、x4 兩格的缺口
    expect(why(g, { item: HOME_ITEMS.sofa, x: 3, y: 4 }), '一次封死最後兩格').toBe('會把路堵死。')
    put(g, 'it_bt_deco', 3, 4)          // 只封一格：缺口剩 x4，可以
    expect(why(g, { item: 'it_bt_deco', x: 4, y: 4 }), '封住最後一格').toBe('會把路堵死。')
    // 擋下之後狀態沒變、別處照樣可以擺
    expect(why(g, { item: 'it_bt_deco', x: 2, y: 1 })).toBeNull()
    // 收回封口的一件，缺口回來，又可以擺回去
    g.commit(pickUpDraft(g.k, g.state, baseOf(g).furniture.find((f) => f.x === 3 && f.y === 4)!.uid))
    expect(why(g, { item: 'it_bt_deco', x: 4, y: 4 })).toBeNull()
  })

  it('性質：任意一串擺放、搬、轉、收回（含邊界座標）——任何時候擺好的家具不重疊、都在版面內、不擋大門口與連接門、每件都在同一間房裡；每個房間的家具位（固定設備不算）不超過 slots；從大門走得到浴廁', () => {
    type Step = { op: 'place' | 'move' | 'rotate' | 'pickup'; item: number; x: number; y: number; rot: number; pick: number }
    const stepArb: fc.Arbitrary<Step> = fc.record({
      op: fc.constantFrom<Step['op']>('place', 'place', 'place', 'move', 'rotate', 'pickup'), item: fc.nat(100), x: fc.integer({ min: -1, max: 13 }), y: fc.integer({ min: -1, max: 8 }), rot: fc.nat(3), pick: fc.nat(100),
    })
    const ITEMS = ['it_bt_deco', 'it_bt_fixed', HOME_ITEMS.bed, HOME_ITEMS.sofa, HOME_ITEMS.bench, HOME_ITEMS.box, HOME_ITEMS.shelf]
    fc.assert(fc.property(fc.array(stepArb, { minLength: 5, maxLength: 60 }), (steps) => {
      const g = home()
      for (const s of steps) {
        const rows = baseOf(g).furniture
        const row = rows[s.pick % Math.max(1, rows.length)]
        const rot = ([0, 90, 180, 270] as const)[s.rot]!
        const snap = JSON.stringify(g.state)
        try {
          if (s.op === 'place') g.commit(placeDraft(g.k, g.state, { item: ITEMS[s.item % ITEMS.length]!, x: s.x, y: s.y, rot }))
          else if (!row) continue
          else if (s.op === 'move') g.commit(moveDraft(g.k, g.state, { uid: row.uid, x: s.x, y: s.y, rot }))
          else if (s.op === 'rotate') g.commit(rotateDraft(g.k, g.state, row.uid, {}))
          else g.commit(pickUpDraft(g.k, g.state, row.uid))
        } catch (e) {
          expect(e, `${s.op} 丟了不是 ActionBlocked 的錯`).toBeInstanceOf(ActionBlocked)
          expect(isReason((e as Error).message) || /先把裡面|保險箱裡|這一處沒有|這件已經擺好/.test((e as Error).message), `原因：「${(e as Error).message}」`).toBe(true)
          expect(JSON.stringify(g.state)).toBe(snap)
        }
        // 不變式
        const occ = new Map<string, string>()
        const perRoom = new Map<string, number>()
        for (const f of baseOf(g).furniture) {
          const def = g.k.content.get('item', f.item) as unknown as { furniture: { size: [number, number]; fixed?: boolean } }
          const [w, h] = f.rot === 90 || f.rot === 270 ? [def.furniture.size[1], def.furniture.size[0]] : def.furniture.size
          for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) {
            const x = f.x + dx, y = f.y + dy
            expect(x >= 1 && x <= 11 && y >= 1 && y <= 4, `${f.uid}（${f.item}）在 (${x}, ${y})：只有主室與浴廁（y 1..4）能擺`).toBe(true)
            expect(x !== 7, `${f.uid} 壓到隔牆／連接門 (${x}, ${y})`).toBe(true)
            expect(!(x === 4 && y === 1), `${f.uid} 擋住大門口`).toBe(true)
            expect(occ.has(`${x},${y}`), `${f.uid} 與 ${occ.get(`${x},${y}`)} 重疊在 (${x}, ${y})`).toBe(false)
            occ.set(`${x},${y}`, f.uid)
          }
          // 整件在同一間房
          const room = f.x <= 6 ? 'a' : 'b'
          expect((f.x + w - 1 <= 6) === (f.x <= 6), `${f.uid} 跨了兩間房`).toBe(true)
          if (!def.furniture.fixed) perRoom.set(room, (perRoom.get(room) ?? 0) + 1)
        }
        expect(perRoom.get('a') ?? 0).toBeLessThanOrEqual(6)
        expect(perRoom.get('b') ?? 0).toBeLessThanOrEqual(2)
      }
    }), { numRuns: 25 })
  })
})

// ---------------------------------------------------------------------------------------------
// 6. 儲物的容量

describe('邊界 DOWNTIME 7.7：儲物的容量（種）', () => {
  /** 站在家裡、一個儲物家具旁邊；回傳它的 uid */
  function boxGame(item: string, extra: Array<[string, number, number]> = []): { g: Game; uid: string } {
    const g = home()
    put(g, item, 1, 1)
    for (const [it, x, y] of extra) put(g, it, x, y)
    const row = baseOf(g).furniture.find((f) => f.item === item)!
    walkTo(g, [1, 2])
    return { g, uid: row.uid }
  }
  const capOf = (g: Game, uid: string): number => stashView(g.k, g.state)!.boxes.find((b) => b.id === uid)!.capacity

  it('容量表逐列：置物箱 12、衣櫃 20、鐵皮櫃 30（假資料的大鐵櫃）、保險箱 6', () => {
    for (const [it, cap] of [[HOME_ITEMS.box, 12], ['it_bt_wardrobe', 20], ['it_bt_junk_box', 30], [HOME_ITEMS.safe, 6]] as const) {
      const { g, uid } = boxGame(it)
      expect(capOf(g, uid), it).toBe(cap)
    }
  })

  it('倉庫用途 +25% 各自捨去：12 → 15、20 → 25、30 → 37；保險箱沒有加成（兩件以上的儲物家具的房間改成倉庫）', () => {
    for (const [it, cap] of [[HOME_ITEMS.box, 15], ['it_bt_wardrobe', 25], ['it_bt_junk_box', 37]] as const) {
      const { g, uid } = boxGame(it, [[it, 3, 1], [HOME_ITEMS.safe, 5, 1]])
      g.commit(setRoomUseDraft(g.k, g.state, 'a', 'storeroom'))
      expect(capOf(g, uid), `${it} 在倉庫`).toBe(cap)
      const safe = baseOf(g).furniture.find((f) => f.item === HOME_ITEMS.safe)!
      expect(capOf(g, safe.uid), '保險箱沒有倉庫加成').toBe(6)
    }
  })

  it('裝到 容量−1、容量、容量+1 種（置物箱 12）：第 12 種可以、第 13 種擋「…放不下了（12／12 種）。」；同一種再放任何數量都可以、不佔新的一種', () => {
    const { g, uid } = boxGame(HOME_ITEMS.box)
    for (let i = 0; i < 11; i++) g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[i]!, qty: 1 }))
    expect(stashView(g.k, g.state)!.boxes[0]!.used).toBe(11)
    g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[11]!, qty: 1 }))
    expect(stashView(g.k, g.state)!.boxes[0]!.used).toBe(12)
    const snap = JSON.stringify(g.state)
    expect(() => stashPutDraft(g.k, g.state, { box: uid, item: JUNK[12]!, qty: 1 })).toThrowError(/放不下了（12／12 種）。$/)
    expect(JSON.stringify(g.state)).toBe(snap)
    // 同一種：數量不限（背包只有 5 個，放 5 個）
    g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty: 4 }))
    expect(stashView(g.k, g.state)!.boxes[0]!.used).toBe(12)
  })

  it('保險箱 6 種：第 7 種擋；數量 0、−1、1.5、比身上多 1、NaN 都擋（原因是一句話、狀態不動）；剛好全部可以', () => {
    const { g, uid } = boxGame(HOME_ITEMS.safe)
    for (let i = 0; i < 6; i++) g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[i]!, qty: 1 }))
    expect(() => stashPutDraft(g.k, g.state, { box: uid, item: JUNK[6]!, qty: 1 })).toThrowError(ActionBlocked)
    // 背包裡的小東西 00 現在剩 4 個（給了 5 個、放進去 1 個）
    for (const qty of [0, -1, 1.5, Number.NaN, 5, 1e9]) {
      const snap = JSON.stringify(g.state)
      expect(() => stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty }), `qty ${qty}`).toThrowError(ActionBlocked)
      try { stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty }) } catch (e) { expect((e as Error).message).toMatch(/[。！]$/) }
      expect(JSON.stringify(g.state)).toBe(snap)
    }
    g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty: 4 }))
    // 數量 0 的物品（背包裡已經沒有了）擋
    expect(() => stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty: 1 })).toThrowError(ActionBlocked)
  })

  it('不在箱子旁邊、不在家裡、沒有這個箱子、沒有暗格：擋下，狀態不動', () => {
    const { g, uid } = boxGame(HOME_ITEMS.box)
    expect(() => stashPutDraft(g.k, g.state, { box: 'f999', item: JUNK[0]!, qty: 1 })).toThrowError(ActionBlocked)
    expect(() => stashPutDraft(g.k, g.state, { box: 'hidden', item: JUNK[0]!, qty: 1 })).toThrowError(/沒有暗格/)
    walkTo(g, [6, 4])
    expect(() => stashPutDraft(g.k, g.state, { box: uid, item: JUNK[0]!, qty: 1 })).toThrowError(ActionBlocked)
  })

  it('性質：任意的（種類、數量）放進置物箱——用掉的種數不超過 12、同一種併成一疊、背包與箱子的總數守恆', () => {
    fc.assert(fc.property(fc.array(fc.record({ kind: fc.integer({ min: 0, max: 30 }), qty: fc.oneof(fc.integer({ min: -2, max: 7 }), fc.constant(1.5)) }), { minLength: 1, maxLength: 40 }), (puts) => {
      const { g, uid } = boxGame(HOME_ITEMS.box)
      const total = (): number => g.state.inventory.filter((s) => JUNK.includes(s.id)).reduce((n, s) => n + s.qty, 0) + (baseOf(g).stash[uid] ?? []).reduce((n, s) => n + s.qty, 0)
      const t0 = total()
      for (const p of puts) {
        try { g.commit(stashPutDraft(g.k, g.state, { box: uid, item: JUNK[p.kind]!, qty: p.qty })) } catch (e) { expect(e).toBeInstanceOf(ActionBlocked) }
        const stacks = baseOf(g).stash[uid] ?? []
        expect(stacks.length).toBeLessThanOrEqual(12)
        expect(new Set(stacks.map((s) => s.id)).size, '同一種併成一疊').toBe(stacks.length)
        expect(total()).toBe(t0)
      }
    }), { numRuns: 20 })
  })
})

// ---------------------------------------------------------------------------------------------
// 7、8. 舒適度

describe('邊界 DOWNTIME 7.6：舒適度三段與各項', () => {
  const g0 = HOME_SETUPS.furnished({ noLodger: true }).game
  const tiers = homeRules(g0.k).tiers

  it('三段的門檻 6、12、20：總分 −100、−1、0、5、6、7、11、12、13、19、20、21、100 取到的段（取最高的一段、沒到是 null）', () => {
    expect(tiers.map((t) => t.at)).toEqual([6, 12, 20])
    const want = (n: number): number | null => (n >= 20 ? 3 : n >= 12 ? 2 : n >= 6 ? 1 : null)
    for (const n of [-100, -1, 0, 5, 6, 7, 11, 12, 13, 19, 20, 21, 100]) expect(tierFor(tiers, n)?.index ?? null, `總分 ${n}`).toBe(want(n))
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), (n) => { expect(tierFor(tiers, n)?.index ?? null).toBe(want(n)) }))
  })

  it('真的家：總分對得上各項的和、段與離下一段的差對得上；沒有家具的家擁擠 −2（沒有床的住處）、總分可以是負的', () => {
    const g = home()
    let c = comfortOf(g.k, g.state, baseOf(g))
    expect([c.furniture, c.beds, c.sleepers, c.crowding, c.total, c.tier]).toEqual([0, 0, 1, 2, -2, null])
    expect(c.next).toMatchObject({ missing: 8 })
    // 床（舒適 2、2 個床位）：擁擠沒了
    put(g, HOME_ITEMS.bed, 1, 1)
    c = comfortOf(g.k, g.state, baseOf(g))
    expect([c.furniture, c.beds, c.crowding]).toEqual([2, 2, 0])
    expect(c.total).toBe(c.furniture + c.sets + c.bedrooms + c.built + c.people - c.crowding)
    // 一件舒適 50 的家具：到最高一段
    put(g, 'it_bt_lux', 2, 2)
    c = comfortOf(g.k, g.state, baseOf(g))
    expect(c.total).toBeGreaterThanOrEqual(20)
    expect(c.tier!.index).toBe(3)
    expect(c.next).toBeNull()
  })

  it('套組：同風格 3 件沒有、4 件 +2、8 件仍是 +2（每個風格算一次）', () => {
    const g = home()
    const spots: Array<[number, number]> = [[1, 1], [2, 1], [3, 1], [5, 1], [6, 1], [1, 2], [2, 2], [3, 2]]
    const sets: number[] = []
    for (const [x, y] of spots.slice(0, 6)) { put(g, 'it_bt_neon', x, y); sets.push(comfortOf(g.k, g.state, baseOf(g)).sets) }
    expect(sets).toEqual([0, 0, 0, 2, 2, 2])
    put(g, 'it_bt_neon', 8, 1)
    put(g, 'it_bt_neon', 9, 1)
    expect(comfortOf(g.k, g.state, baseOf(g)).sets).toBe(2)
  })

  it('資料驗證的邊界：家具舒適 −20～50（−21、51 擋）、大小 1～12、床 0～10、儲物 0～200、座位 0～20；住處舒適 −20～20、隱蔽 0～6', () => {
    const f = (o: Record<string, unknown>) => furnProblems({ function: 'decor', comfort: 0, size: [1, 1], ...o })
    for (const [o, ok] of [
      [{ comfort: -21 }, false], [{ comfort: -20 }, true], [{ comfort: 50 }, true], [{ comfort: 51 }, false], [{ comfort: 1.5 }, false],
      [{ size: [0, 1] }, false], [{ size: [1, 1] }, true], [{ size: [12, 12] }, true], [{ size: [13, 1] }, false], [{ size: [1] }, false],
      [{ beds: -1 }, false], [{ beds: 0 }, true], [{ beds: 10 }, true], [{ beds: 11 }, false],
      [{ storage: -1 }, false], [{ storage: 0 }, true], [{ storage: 200 }, true], [{ storage: 201 }, false],
      [{ seats: -1 }, false], [{ seats: 20 }, true], [{ seats: 21 }, false],
    ] as Array<[Record<string, unknown>, boolean]>) expect(f(o).length === 0, JSON.stringify(o)).toBe(ok)
    const r = (o: Record<string, unknown>) => residenceProblems({ name: '住處', district: 'd', block: 'b', level: 1, rent: 0, ...o })
    for (const [o, ok] of [[{ comfort: -21 }, false], [{ comfort: -20 }, true], [{ comfort: 20 }, true], [{ comfort: 21 }, false], [{ conceal: -1 }, false], [{ conceal: 0 }, true], [{ conceal: 6 }, true], [{ conceal: 7 }, false]] as Array<[Record<string, unknown>, boolean]>) {
      expect(r(o).filter((x) => /comfort|conceal/.test(x)).length === 0, JSON.stringify(o)).toBe(ok)
    }
    for (const [o, ok] of [[{ slots_default: -1 }, false], [{ slots_default: 0 }, true], [{ slots_default: 100 }, true], [{ slots_default: 101 }, false], [{ hidden_slots: 100 }, true], [{ hidden_slots: 101 }, false], [{ crowd_each: 101 }, false]] as Array<[Record<string, unknown>, boolean]>) {
      expect(ruleProblems({ id: 'default', ...o }).length === 0, JSON.stringify(o)).toBe(ok)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 9. 上門的機率

describe('邊界 DOWNTIME 7.10：上門的機率（%，0～100）', () => {
  const g = HOME_SETUPS.furnished({ noLodger: true }).game
  const k = g.k
  const rules = homeRules(k).people
  const oddsAt = (o: { hostility?: Record<string, number>; conceal?: number; fake?: boolean; exposed?: string[] }) => {
    const s: GameState = clone(g.state)
    for (const [f, v] of Object.entries(o.hostility ?? {})) k.changes.applyAll(s, [{ op: 'meter', kind: 'hostility', key: f, set: v } as never])
    const b = clone(readHome(s).bases[HOME_RESIDENCE]!)
    b.conceal = o.conceal ?? b.conceal
    if (o.fake !== undefined) b.fake_id = o.fake
    b.exposed_to = o.exposed ?? []
    return visitOddsFor(k, s, b)!
  }

  it('預設的數字：基本 30、隱蔽每點 8、曝光 ×2、80 以上擲兩次、解除 30', () => {
    expect([rules.visit_base, rules.visit_conceal, rules.visit_expose_mult, rules.visit_double, rules.visit_expose_clear]).toEqual([30, 8, 2, 80, 30])
  })

  it('敵對值 0、29、30、31、38、79、80、100（隱蔽 0）：機率 = max(0, 敵對值 − 30)，79 擲一次、80 擲兩次', () => {
    for (const h of [0, 29, 30, 31, 38, 79, 80, 100]) {
      const o = oddsAt({ hostility: { f_gang: h }, conceal: 0 })
      expect(o.chance, `敵對值 ${h}`).toBe(Math.max(0, h - 30))
      expect(o.rolls, `敵對值 ${h}`).toBe(h >= 80 ? 2 : 1)
    }
  })

  it('隱蔽 0～10：每點 −8、上限 6（7～10 與 6 一樣）；假身分 +2 也算在上限內', () => {
    for (let c = 0; c <= 10; c++) {
      const o = oddsAt({ hostility: { f_gang: 100 }, conceal: c })
      expect(o.conceal, `隱蔽 ${c}`).toBe(Math.min(6, c))
      expect(o.chance).toBe(Math.max(0, 100 - 30 - Math.min(6, c) * 8))
    }
    expect(oddsAt({ hostility: { f_gang: 100 }, conceal: 5, fake: true }).conceal).toBe(6)
    expect(oddsAt({ hostility: { f_gang: 100 }, conceal: 0, fake: true }).conceal).toBe(2)
  })

  it('曝光 ×2、上限 100：敵對值 100、隱蔽 0 → 70 × 2 = 140 夾成 100；敵對值 50 → 20 × 2 = 40；敵對值 30 曝光還是 0', () => {
    expect(oddsAt({ hostility: { f_gang: 100 }, conceal: 0, exposed: ['f_gang'] }).chance).toBe(100)
    expect(oddsAt({ hostility: { f_gang: 50 }, conceal: 0, exposed: ['f_gang'] }).chance).toBe(40)
    expect(oddsAt({ hostility: { f_gang: 30 }, conceal: 0, exposed: ['f_gang'] }).chance).toBe(0)
    // 曝光的是別的勢力：不乘
    expect(oddsAt({ hostility: { f_gang: 50 }, conceal: 0, exposed: ['f_corp'] }).chance).toBe(20)
  })

  it('來的是敵對值最高的勢力；同分取 id 排前面的（f_corp 在 f_gang 前面）', () => {
    expect(oddsAt({ hostility: { f_gang: 60, f_corp: 61 }, conceal: 0 }).faction).toBe('f_corp')
    expect(oddsAt({ hostility: { f_gang: 61, f_corp: 60 }, conceal: 0 }).faction).toBe('f_gang')
    expect(oddsAt({ hostility: { f_gang: 60, f_corp: 60 }, conceal: 0 }).faction).toBe('f_corp')
  })

  it('性質：任意的敵對值（0～100）、隱蔽、假身分、曝光——機率是 0～100 的整數、對得上式子；機率隨敵對值單調；隱蔽越高機率不會變高', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 10 }), fc.boolean(), fc.boolean(), (h, c, fake, exposed) => {
      const o = oddsAt({ hostility: { f_gang: h }, conceal: c, fake, exposed: exposed ? ['f_gang'] : [] })
      const conceal = Math.min(6, c + (fake ? 2 : 0))
      const raw = h - 30 - conceal * 8
      expect(o.chance).toBe(Math.min(100, Math.max(0, raw) * (exposed ? 2 : 1)))
      expect(Number.isInteger(o.chance) && o.chance >= 0 && o.chance <= 100).toBe(true)
      const more = oddsAt({ hostility: { f_gang: Math.min(100, h + 1) }, conceal: c, fake, exposed: exposed ? ['f_gang'] : [] })
      expect(more.chance).toBeGreaterThanOrEqual(o.chance)
      const hidden = oddsAt({ hostility: { f_gang: h }, conceal: c + 1, fake, exposed: exposed ? ['f_gang'] : [] })
      expect(hidden.chance).toBeLessThanOrEqual(o.chance)
    }), { numRuns: 300 })
    void meterOf
    void concealOf
  })
})
