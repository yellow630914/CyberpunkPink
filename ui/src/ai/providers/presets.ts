// 相容 OpenAI 的服務的預設網址（設定頁「AI 來源」的下拉選單）。網址照各家官方文件；欄位與網址參考 ElondiaRPG 的 providerInfo，沒有複製程式。

export interface CompatPreset {
  id: string
  name: string
  baseUrl: string
  /** 本機的服務（Ollama、LM Studio）：不需要金鑰，但要允許跨來源請求（CORS） */
  local?: boolean
}

export const COMPAT_PRESETS: CompatPreset[] = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com' },
  { id: 'zhipu', name: '智譜 GLM（BigModel）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { id: 'zai', name: '智譜 GLM（Z.ai 國際）', baseUrl: 'https://api.z.ai/api/paas/v4' },
  { id: 'dashscope', name: '通義千問（DashScope）', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
  { id: 'moonshot', name: 'Moonshot（Kimi）', baseUrl: 'https://api.moonshot.cn/v1' },
  { id: 'ollama', name: 'Ollama（本機）', baseUrl: 'http://localhost:11434/v1', local: true },
  { id: 'lmstudio', name: 'LM Studio（本機）', baseUrl: 'http://localhost:1234/v1', local: true },
]
