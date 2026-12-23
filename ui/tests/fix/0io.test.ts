import { shopSlotOf } from '../../src/lib/lifeView'
// 驗收測試：dev/work/0io.md（cpp-ui）。0in A 半留給畫面接的：居民之門名單可點、背包成品效果用成品資料、品質中文名、
// 點路人寫 doing、戰鬥僵持提示行、戰鬥頁標題不重複、網內店構裝角標照等級、地標與兌換窗口的字。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { passerLine } from '../../src/lib/peopleView'
import outsideSrc from '../../src/screens/OutsideScreen.vue?raw'
import itemInfoSrc from '../../src/components/ItemInfo.vue?raw'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'
import bodySrc from '../../src/dialogs/character/BodyTab.vue?raw'
import storeSrc from '../../src/stores/engine.ts?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import subnetSrc from '../../src/screens/SubnetScreen.vue?raw'
import combatSrc from '../../src/screens/CombatScreen.vue?raw'
import battleSrc from '../../src/lib/useBattle.ts?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import launderSrc from '../../src/components/shop/ShopLaunder.vue?raw'

const cssSrc = readFileSync(join(__dirname, '../../src/styles/battle.css'), 'utf8')

describe('0io 居民的門名單', () => {
  it('名單每一位是按鈕，點了走到門邊（引擎的最短路）；站在門前時寫引擎灰掉的敲門原因', () => {
    expect(outsideSrc).toContain('data-resident-go')
    expect(outsideSrc).toContain('goResident(r)')
    expect(outsideSrc).toContain("u.id.startsWith('quest.knock') && u.block")
    expect(outsideSrc).toContain('data-resident-why')
  })
})

describe('0io 背包成品的效果與品質', () => {
  it('ItemInfo 多收 stack；成品用那一件現在的零件算（eng.craft.detail），背包把 stack 傳進去', () => {
    expect(itemInfoSrc).toContain('stack?: ItemStack')
    expect(itemInfoSrc).toContain('eng.craft.detail(props.crafted && props.stack ? props.stack')
    expect(bagSrc).toContain(':stack="sel.stack"')
  })
  it('身體分頁的品質寫中文名（QUALITY_NAME），不露 fine／flawed 原字', () => {
    expect(bodySrc).toContain('QUALITY_NAME[sel.quality]')
  })
})

describe('0io 點路人', () => {
  it('store 有 passers（引擎的 passersHere）；主畫面與網內都用 passerLine 說一句，寫 doing', () => {
    expect(storeSrc).toContain('passersHere(game.k, game.state, { people: peopleNow() })')
    expect(mainSrc).toContain('e.people.passers()')
    expect(subnetSrc).toContain('e.people.passers()')
  })
  it('passerLine：全是路人才說；有 doing 就寫；混著別的人回 null', () => {
    const m = [{ id: 'passerby:1', name: '路人甲' }]
    expect(passerLine(m, [{ id: 'passerby:1', doing: '低頭滑手機' }])).toBe('路人甲：低頭滑手機。路過的人，不會停下來和你說話。')
    expect(passerLine(m, [])).toBe('路人甲。路過的人，不會停下來和你說話。')
    expect(passerLine([...m, { id: 'npc_a', name: '阿蓮' }], [])).toBeNull()
    expect(passerLine([], [])).toBeNull()
  })
})

describe('0io 戰鬥頁', () => {
  it('僵持提示行（tag stall）有自己的樣式，不混在一般紀錄裡', () => {
    expect(battleSrc).toContain("b.tag === 'stall' ? 'stall' : ''")
    expect(cssSrc).toContain('.bt-log p.stall')
  })
  it('標題只寫一次「現實戰鬥」：沒有地點或地點就叫現實戰鬥時不加後綴', () => {
    expect(combatSrc).toContain("engine.battle?.origin.place ?? ''")
    expect(combatSrc).toContain("place.value !== '現實戰鬥'")
  })
})

describe('0io 網內店與兌換窗口', () => {
  it('構裝與 SKIN 不在物品表：貨架格子的角標用引擎給的 grade，不退成 I', () => {
    expect(shopSrc).toContain('slotOf(r.item, r.name, r.tags, r.grade)')
    // 整理搬到 lib/lifeView 的 shopSlotOf（0mb）：直接呼叫它，不比原始碼
    const look = { item: () => undefined, other: () => ({ kind: 'construct' as const, name: '光刃' }) }
    expect(shopSlotOf(look, 'cs_x', '光刃', undefined, 3).grade).toBe(3)
  })
  it('兌換窗口（exchange: true）標題與按鈕寫「兌換」，洗錢據點照舊寫洗錢', () => {
    expect(launderSrc).toContain("row.value?.exchange ? '兌換' : '洗錢'")
    expect(launderSrc).toContain("row.exchange ? '兌換' : '洗'")
  })
})

describe('0io 只是地標的設施', () => {
  it('沒有項目時：設施說明（w.facility.desc）優先，只是地標寫「這裡只是地標：名字」', () => {
    expect(mainSrc).toContain('if (f.desc) return f.desc')
    expect(mainSrc).toContain('`這裡只是地標：${f.name}。`')
    expect(mainSrc).toContain('roomNote ?? noService ??')
  })
})
