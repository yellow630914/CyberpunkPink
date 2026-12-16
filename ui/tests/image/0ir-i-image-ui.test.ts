// 驗收測試：dev/work/0ir-i.md 第三節（cpp-ui）。0ip 小抽驗返工（生圖）：失敗列的「知道了」、沒設服務的舊失敗列隱藏、下載檔名用 v 序號、
// 變高的插圖列獨佔一行。畫面規則不在元件裡：判斷在 lib/imageView，元件只編排（原始碼檢查）。
import { describe, expect, it } from 'vitest'
import { imageFileName } from '../../src/lib/fileDownload'
import { isStaleNoService, versionNumber } from '../../src/lib/imageView'

const ALL = import.meta.glob(['../../src/**/*.{ts,vue}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const src = (suffix: string): string => Object.entries(ALL).find(([f]) => f.endsWith(suffix))![1]

describe('0ir-I 生圖失敗列與下載檔名', () => {
  it('單張失敗列有「知道了」，呼叫 clearJob，不用 disabled 屬性', () => {
    const v = src('components/image/ImageVersions.vue')
    expect(v).toMatch(/data-job-ack[^>]*@click="ack\(failed\.id\)">知道了/)
    expect(v).toMatch(/eng\.images\.clearJob\(id\)/)
    expect(v).not.toMatch(/:disabled=|\sdisabled[\s>=]/)
  })

  it('沒設服務的舊失敗：路由接得上就是過期的；其他原因（含 HTTP 500）不受影響', () => {
    const no = { error: '還沒有設定生圖服務。到「設定 → 生圖來源」加一個。', text: '' }
    const adult = { error: '第 1／2 張：成人場景沒有設定生圖服務。到「設定」…', text: '' }
    const http = { error: '服務回 HTTP 500', text: '' }
    expect(isStaleNoService(no, () => true)).toBe(true)
    expect(isStaleNoService(no, () => false)).toBe(false)
    expect(isStaleNoService(adult, (a) => a)).toBe(true)
    expect(isStaleNoService(adult, (a) => !a)).toBe(false)
    expect(isStaleNoService(http, () => true)).toBe(false)
  })

  it('兩處失敗列都用 isStaleNoService 過濾（SceneStatus、ImageVersions），判斷不寫在元件裡', () => {
    for (const f of ['components/image/ImageVersions.vue', 'components/image/SceneStatus.vue']) {
      expect(src(f)).toMatch(/isStaleNoService\(/)
      expect(src(f)).not.toMatch(/還沒有設定生圖服務/)
    }
  })

  it('下載檔名用該版在清單裡的順位 v{序號}，不是時間戳', () => {
    const vs = [{ version: 'img:p~1765900000001' }, { version: 'img:p~1765900000999' }] as any
    expect(versionNumber(vs, 'img:p~1765900000999')).toBe(2)
    expect(imageFileName({ kind: 'portrait', name: '露', seq: versionNumber(vs, 'img:p~1765900000999') })).toBe('露-立繪-v2.png')
    for (const f of ['components/image/ImageVersions.vue', 'components/image/ImageStudio.vue']) expect(src(f)).toMatch(/seq: versionNumber\(/)
  })

  it('有工作或面板展開的插圖列標 data-wide，LogView 讓它獨佔一行', () => {
    expect(src('components/image/IllustrateBar.vue')).toMatch(/:data-wide="wide \? '' : undefined"/)
    expect(src('components/LogView.vue')).toMatch(/\.tools > \[data-wide\] \{ flex: 1 1 100%; \}/)
  })
})
