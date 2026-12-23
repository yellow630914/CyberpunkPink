// 白箱 S5b：截短字串時不把表情符號切成半個（UI 15 節、0g3 J5、PROMPTS 2.6）。只加測試、不改程式。報告：dev/reports/whitebox/S5b.md（S5b-11）。
import { describe, expect, it } from 'vitest'
import { reportLabel } from '../../src/lib/imageQueueView'
import { freshSetName } from '../../src/lib/promptStore'
import { personCells } from '../../src/lib/peopleView'
import { avatarGlyph } from '../../src/lib/avatarView'
import { imageFileName, safeFileName } from '../../src/lib/fileDownload'

/** 有沒有落單的半個代理對（畫面會是 �） */
const broken = (s: string): boolean => /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s)

describe('截短字串（S5b-11）', () => {
  const sum = '一二三四五六七八九十一二三四五😀尾巴'
  const person = { id: 'n', name: '🌸花店老闆', at: [0, 0] as [number, number], by: 'npcs', dist: 0, near: false }
  it('前提：短的不動、普通的字截得好好的、頭像照碼位取第一個字', () => {
    expect([reportLabel({ time: 'T', place: 'P', summary: '短😀' }), avatarGlyph(person.name), freshSetName([], '組😀')]).toEqual(['T P「短😀」', '🌸', '組😀'])
    expect(broken('😀')).toBe(false); expect(broken('😀'.slice(0, 1))).toBe(true)
  })
  it.fails('S5b-11a 地圖上的人名第一個字是表情符號：代幣不寫成半個字（頭像已經照碼位取）', () => { expect(broken(personCells([person])[0]!.label)).toBe(false) })
  it.fails('S5b-11b 生圖佇列的紀錄摘要剛好截在表情符號中間', () => { expect(broken(reportLabel({ time: 'T', place: 'P', summary: sum }))).toBe(false) })
  it.fails('S5b-11c 提示詞組的名字剛好截在表情符號中間', () => { expect(broken(freshSetName([], `${'長'.repeat(69)}😀`))).toBe(false) })
  it('檔名：不能用的字換掉、空的給預設、很長的截到 80；圖的檔名帶版次', () => {
    expect([safeFileName('a/b:c'), safeFileName(' ..'), safeFileName('', '圖'), safeFileName('長'.repeat(300)).length]).toEqual(['a-b-c', 'download', '圖', 80])
    expect([imageFileName({ kind: 'portrait', name: '露', seq: 3 }), imageFileName({ kind: 'scene', seq: 1, mime: 'image/webp' }), imageFileName({ kind: 'scene', name: ' ', seq: 1, mime: 'x' })]).toEqual(['露-立繪-v3.png', '插圖-v1.webp', '插圖-v1.png'])
  })
})
