// 0ll-a：r46 新手局回報的介面錯誤，與 r44／r45 留下的介面項。畫面用原始碼掃描（和 0iu-c 同一個做法），能抽成純函式的走純函式。
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyUiLanguage, flushUiConversion } from '../../src/i18n/uiScript'
import { FElement, FText, installFakeDom } from '../i18n/fakeDom'
import { useLabel } from '../../src/lib/peopleView'
import logSrc from '../../src/components/LogView.vue?raw'
import homePaneSrc from '../../src/components/home/HomeMapPane.vue?raw'
import restSrc from '../../src/dialogs/RestDialog.vue?raw'
import adultSrc from '../../src/dialogs/character/AdultTab.vue?raw'
import bridgeTabSrc from '../../src/dialogs/character/BridgeTab.vue?raw'
import bridgePanelSrc from '../../src/components/body/BridgePanel.vue?raw'
import portraitSrc from '../../src/components/image/PortraitFrame.vue?raw'
import citySvg from '../../public/city-map.svg?raw'
import peopleSrc from '../../src/dialogs/PeopleDialog.vue?raw'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import fixerSrc from '../../src/dialogs/FixerDialog.vue?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import gridSrc from '../../src/components/GridMap.vue?raw'
import personRowSrc from '../../src/components/people/PersonRow.vue?raw'
import appSrc from '../../src/App.vue?raw'
import commissionSrc from '../../src/screens/CommissionScreen.vue?raw'
import stageSrc from '../../src/components/commission/StageDialog.vue?raw'
import saveSrc from '../../src/dialogs/SaveDialog.vue?raw'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'

describe('0ll-a 1：日誌新內容進來、版面變動之後停在最新那一頭', () => {
  it('記住使用者最後是不是停在最新那頭（following），捲動容器自己的大小變了時只有停在最新的才拉回', () => {
    expect(logSrc).toContain('let following = true')
    expect(logSrc).toContain('roScroller')
    expect(logSrc).toMatch(/new ResizeObserver\(\(\) => \{ if \(following\) revealLatest\(\)/)
    expect(logSrc).toContain('function watchScroller')
  })
  it('補償內容變高那一步（restore）不重算 following，避免一次長出一大段時被誤判成「往回翻」', () => {
    expect(logSrc).toContain('takeSnap(false)')
    expect(logSrc).toMatch(/if \(refollow && !\(following && snap && tops\(sc\) >= snap\.top\)\) following = isFollowing/)
  })
  it('最新一則換了（睡醒、回家、結帳、事件選完）與剛掛上的下一格畫面，都再確認一次最新那頭看得到', () => {
    expect(logSrc).toContain('watch(() => listed.value[0]?.id')
    expect(logSrc).toMatch(/requestAnimationFrame\(\(\) => \{ if \(following\) revealLatest\(\)/)
  })
})

describe('0ll-a 4：家園說明與「家園的地圖」灰掉的原因', () => {
  it('說明和規則一致：擺設只能在家裡，家具在右欄「家具」分頁（沒有背包）', () => {
    expect(homePaneSrc).not.toContain('擺設不用站在家裡')
    expect(homePaneSrc).toContain('擺設只能在家裡')
    expect(homePaneSrc).not.toContain('右欄背包')
    expect(homePaneSrc).toContain('右欄「家具」分頁')
  })
  it('休息與住處：「家園的地圖」灰掉時，原因（引擎的 enterBlock）直接寫在畫面上', () => {
    expect(restSrc).toContain('data-home-why')
    expect(restSrc).toMatch(/v-if="homeWhy"[^>]*data-home-why/)
  })
})

describe('0ll-a 5：橋參數只留一處（橋分頁）、立繪設定一行', () => {
  it('成人分頁沒有橋參數（原本兩頁各一份）；橋分頁的橋面板仍有', () => {
    expect(adultSrc).not.toContain('data-param-value')
    expect(adultSrc).not.toContain('bridgeParams')
    expect(adultSrc).not.toContain('<p class="h">橋參數')
    expect(bridgePanelSrc).toContain('data-bridge-params')
    expect(bridgeTabSrc).toContain('BridgePanel')
  })
  it('立繪的控制列（生成、成人路由、原因）排成一行', () => {
    expect(portraitSrc).toMatch(/\.pf-ctl \{ display: flex; flex-wrap: wrap;/)
  })
})

describe('0ll-a 7：全城圖的區名只有名牌一份', () => {
  it('底圖不再畫大字區名（名牌已經有）；荒地的小字說明不動', () => {
    expect(citySvg).not.toMatch(/<text class="name"/)
    for (const n of ['玻璃岸', '冠冕區', '四十二番街', '鏽帶']) expect(citySvg).not.toMatch(new RegExp(`<text class="name"[^>]*>${n}</text>`))
    expect(citySvg).toContain('荒地')
  })
})

describe('0ll-a 9：名冊卡片的「關係」切到關係頁簽，不再疊開第二個人脈視窗', () => {
  it('人脈視窗提供 peopleShowRelations，名冊用它；單獨開名冊時才另開', () => {
    expect(peopleSrc).toContain("provide('peopleShowRelations'")
    expect(peopleSrc).toContain("tab.value = 'relations'")
    expect(rosterSrc).toContain("inject<((npcId: string) => void) | null>('peopleShowRelations', null)")
    expect(rosterSrc).toMatch(/showRelations \? showRelations\(m\.id\) : ui\.open\('relations'/)
  })
})

describe('0ll-a 10：接案之後的「踩點」指南不被關掉', () => {
  it('接案後離開中間人的店時，關掉別的視窗但留指南（closeAll(true)）', () => {
    expect(fixerSrc).toMatch(/function open\(jobId\?: string\) \{[\s\S]*?ui\.closeAll\(true\)/)
  })
})

describe('0ll-a 12：商店', () => {
  it('今天的優惠放進車之後按鈕寫「已放進車」並灰掉，函式也不再放第二次', () => {
    expect(shopSrc).toContain('const dealInCart')
    expect(shopSrc).toContain("'已放進車'")
    expect(shopSrc).toMatch(/function addDeal\(item: string\) \{\s*if \(dealInCart\(item\)\) return/)
  })
  it('引擎沒給價的那一列（現金晶片付不了登記類）退回貨架價，不顯示「—」', () => {
    expect(shopSrc).toContain('const shelfFallback')
    expect(shopSrc).toContain('data-line-fallback')
  })
  it('拿掉的正是右邊在看的那一樣：詳情換成車裡剩下的最後一樣，空車就收起來', () => {
    expect(shopSrc).toMatch(/function remove\(r: CartRow\) \{[\s\S]*?focus\.value = last \?/)
  })
})

describe('0ll-a 16：圖例', () => {
  it('任務回報的顏色不是人的顏色（--b）：地圖、清單、圖例都換掉', () => {
    expect(gridSrc).toMatch(/\.qm\.q-report \{[^}]*var\(--ram\)/)
    expect(mainSrc).toMatch(/\.lg\.qr \{ background: var\(--ram\)/)
    expect(mainSrc).not.toMatch(/\.lg\.qr \{ background: var\(--b\)/)
  })
  it('圖例說明人頭外的粉紅外圈（附近的人）', () => {
    expect(mainSrc).toContain('data-legend-near')
    expect(mainSrc).toContain('附近的人（粉紅外圈）')
  })
  it('狀態列沒有六個時段色塊（指南的圖說是沒做的示意）：元件不掛，這裡不補', async () => {
    const status = (await import('../../src/components/StatusBar.vue?raw')).default as string
    expect(status).not.toContain('時段')
  })
})

describe('0ll-a 困惑：人已經在店裡，不再寫「進店」', () => {
  it('useLabel：在店裡把「進店：○○」改寫成「買賣：○○」，其他字不動', () => {
    expect(useLabel('進店：阿蓮雜貨', true)).toBe('買賣：阿蓮雜貨')
    expect(useLabel('進店：阿蓮雜貨', false)).toBe('進店：阿蓮雜貨')
    expect(useLabel('洗錢（攤）', true)).toBe('洗錢（攤）')
  })
  it('附近的人與「這裡」的項目都用它', () => {
    expect(personRowSrc).toContain('useLabel(u.name, inRoom)')
    expect(mainSrc).toContain('useLabel(i.name, !!w.value.room)')
  })
})

describe('0ll-a r44 錯 2（簡體切回繁體）', () => {
  let dom: ReturnType<typeof installFakeDom>
  beforeEach(() => { dom = installFakeDom() })
  afterEach(() => { applyUiLanguage('zh-Hant'); dom.restore() })
  it('r44 錯 2：有記錄、但畫面值不是記錄裡的轉換結果時，切回繁體仍照對照表換回', async () => {
    const A = '錄影開著：打開素材與剪片'
    const B = '錄影關著：關著的時候發生的事不會留下素材'
    const a = new FElement('button', { title: A }); a.append(new FText('錄影'))
    dom.body.append(a)
    applyUiLanguage('zh-Hans'); flushUiConversion()
    expect(a.getAttribute('title')).toBe('录影开着：打开素材与剪片')
    a.setAttribute('title', B); await Promise.resolve(); flushUiConversion()
    // 記錄停在 B，畫面卻被寫回 A 的簡體（沒經過轉換）
    a.attrs.set('title', '录影开着：打开素材与剪片')
    applyUiLanguage('zh-Hant')
    expect(a.getAttribute('title')).toBe(A)
  })
})

describe('0ll-a r44／r45 的介面項', () => {
  it('r44 錯 4：結算頁沒有中間人的入帳時，右上不退回「現在看的那一件」', () => {
    expect(commissionSrc).toContain("const shown = computed(() => (tab.value === 'settle' ? settled.value : job.value))")
  })
  it('r44：連動名字的小標籤之間有間距', () => {
    expect(stageSrc).toContain('[data-prev-links] .tag { margin-left: var(--space-2); }')
  })
  it('r44 E2：從標題讀到場景進行中的局，場景結束後回主畫面，不「回」標題', () => {
    expect(appSrc).toMatch(/from\.path === '\/title' \|\| from\.path === '\/newgame' \? '\/' : from\.fullPath/)
  })
  it('r45：標題畫面（沒有角色）時，存檔框與設定的「存到這裡」灰掉並說原因', () => {
    expect(saveSrc).toContain('noSaveWhy')
    expect(saveSrc).toMatch(/<ReasonButton sm :reason="noSaveWhy" data-save-slot @go="save\(i\)">存到這裡<\/ReasonButton>/)
    expect(settingsSrc).toMatch(/:class="\{ 'is-unavailable': !eng\.hasCharacter \}"[^>]*data-save-slot/)
  })
  it('r45：自由行動被擋下或遇到 busy，打的字放回去並說原因', () => {
    expect(mainSrc).toContain("(r.status as string) === 'refused' || (r.status as string) === 'busy'")
  })
})
