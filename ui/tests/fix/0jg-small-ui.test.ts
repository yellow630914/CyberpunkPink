// 0jg：測試 session 重驗出來的幾個小介面問題。不變式 3636～3640。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick, ref, watch } from 'vue'
import type { LoadReport } from '@engine/src'
import { netMarked, liveParagraphs } from '../../src/lib/engineView'
import { packNames, saveNotes } from '../../src/lib/packView'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import { useEngine } from '../../src/stores/engine'
import stageSrc from '../../src/components/commission/StageDialog.vue?raw'
import pendingSrc from '../../src/dialogs/PendingDialog.vue?raw'
import saveDlgSrc from '../../src/dialogs/SaveDialog.vue?raw'

/** 沒有角色的格子讀不進來（0lm-a）：存讀檔的測試用建好的角色開局 */
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }

describe('0jg', () => {
  beforeEach(() => { setActivePinia(createPinia()) })

  it('不變式 3636：階段對話框只在「第幾段、哪一步」變了才清掉選好的路（回傳新陣列的來源每次重算都算變了）', async () => {
    expect(stageSrc).toContain("watch(() => `${v.value?.stage ?? ''}|${v.value?.step ?? ''}`")
    expect(stageSrc).not.toMatch(/watch\(\(\) => \[v\.value\?\.stage, v\.value\?\.step\]/)
    // 同樣的字串來源：view 重算（正文寫到一半）但段與步沒變，不會觸發
    const view = ref({ stage: 1, step: 'branch', text: 'a' })
    let fired = 0
    watch(() => `${view.value.stage}|${view.value.step}`, () => { fired++ })
    view.value = { stage: 1, step: 'branch', text: 'ab' }
    await nextTick()
    expect(fired).toBe(0)
    view.value = { stage: 1, step: 'face', text: 'ab' }
    await nextTick()
    expect(fired).toBe(1)
  })

  it('不變式 3637：待處理中間人指名那一列寫中間人在哪一區（中間人資料的 district 名字）', () => {
    expect(pendingSrc).toContain("e.fixer.entry(p.who)?.district")
    expect(pendingSrc).toContain('data-pending-area')
  })

  it('不變式 3638：網內標記只留一個，字不動', () => {
    expect(netMarked('〔網〕〔網〕他連上線。')).toBe('〔網〕他連上線。')
    expect(netMarked('<net>〔網〕他連上線。</net>')).toBe('〔網〕他連上線。')
    expect(netMarked('〔網〕〔網〕甲\n〔網〕乙')).toBe('〔網〕甲\n〔網〕乙')
    expect(liveParagraphs('〔網〕〔網〕甲\n〔網〕乙')).toEqual(['〔網〕甲', '〔網〕乙'])
    expect(netMarked('岸上。\n〔網〕\n〔網〕下一行')).toBe('岸上。\n〔網〕\n〔網〕下一行')
  })

  it('不變式 3639：世界包提示與報告都用世界包的名字（沒有名字才用 id），句子是白話', () => {
    const report = { packs: [{ id: 'mine', name: '我的世界包', version: 2, role: 'player', status: 'ok', applied: 1, excluded: [], problems: [] }], warnings: [] } as unknown as LoadReport
    const nm = packNames(report, [{ id: 'old', name: '舊包' }])
    expect(nm).toEqual({ old: '舊包', mine: '我的世界包' })
    const notes = saveNotes({ missing: [{ id: 'gone', version: 1 }], changed: [{ id: 'mine', from: 1, to: 2 }] }, id => nm[id] ?? id)
    expect(notes[0]).toBe('這份存檔用過的世界包「gone」現在找不到，這次照原版內容讀進來；已寫在紀錄裡的字不會改。')
    expect(notes[1]).toContain('「我的世界包」')
    expect(notes[1]).toContain('v1')
    expect(notes[1]).toContain('v2')
    expect(notes.join('')).not.toContain('照現在載得到的資料讀')
  })

  it('不變式 3640：從讀檔畫面讀完關窗之後也打開載入報告（和 F9 一樣）', async () => {
    expect(saveDlgSrc).toMatch(/ui\.closeAll\(\)[\s\S]*sv\.reopenPackReport\(\)/) // 0ji：標題畫面讀的等換頁完成才打開
    const sv = useSaves()
    await sv.whenReady
    const ui = useUi()
    const e = useEngine()
    sv.reopenPackReport()
    expect(ui.stack.some(d => d.name === 'packs')).toBe(false) // 沒有要提醒的：不開
    e.usePacks([{ format: 'cpp-worldpack', id: 'p1', name: '包一', version: 1, role: 'player', content: {} } as never])
    e.newGame({ seed: 5, draft: DRAFT })
    const raw = sv.pack('手動').raw
    e.usePacks([])
    expect(sv.loadRaw(raw)).toBeNull()
    ui.closeAll() // 讀檔對話框的 landed()
    sv.reopenPackReport()
    expect(ui.stack.some(d => d.name === 'packs')).toBe(true)
  })
})
