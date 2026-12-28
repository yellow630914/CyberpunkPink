/**
 * 系列設計（任務設計師第二版；dev/adr/0141）的入口開不開。v0.1.7 發版之前關著：清單上沒有「請 AI 起草一個系列」，其他地方都不受影響。
 * 打開時一起拿掉引擎的兩處 unlisted：shell/ai/seriesDesigner.ts 的任務、shell/ai/questDesigner.ts 的 series 段（AI 工坊與模型設定才會列出來）。
 */
export const SERIES_DESIGN_OPEN: boolean = false
