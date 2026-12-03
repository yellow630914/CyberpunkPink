/** 待處理（UI 3.3 節）：引擎還沒有事件佇列查詢，現在新局是空的；型別留給 PendingDialog 用。 */
export interface PendingItem { id: string; kind: '帳單' | '人情' | '名冊' | '頻道' | '委託' | '戰敗' | '契約'; title: string; body: string; due?: string; blocking?: boolean; action?: { label: string; dialog?: string; props?: Record<string, unknown>; route?: string } }
