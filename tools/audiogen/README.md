# 緋夜城聲音生成工具（ACE-Step 1.5 ＋ Stable Audio Open 1.0 ＋ ComfyUI）

用自己電腦上的 ComfyUI，替遊戲的每一個聲音槽（[AUDIO](../../docs/art/AUDIO.md) 第 2 節）生成音樂、音效、介面音與環境音，挑一個匯出成遊戲讀得到的檔，再寫成一個世界包。

- **音樂**（`bgm_`，83 槽）用 **ACE-Step 1.5**。
- **音效**（`sfx_`，41 槽）、**介面音**（`ui_`，6 槽）、**環境音**（`amb_`，20 槽）用 **Stable Audio Open 1.0**。

工具照 elondia-moss（形象圖工具）的寫法：只用 Node 內建模組（Node 18 以上），不必 `npm install`。所有生成都在自己的機器上跑，工具不連外面的服務。

## 檔案

| 檔案 | 內容 |
|---|---|
| `serve.mjs` | 本機伺服器：網頁、轉 ComfyUI、存成品、後製、寫世界包 |
| `lib.mjs` | 共用的程式（工作流轉換、送 ComfyUI、ffmpeg 後製、世界包） |
| `index.html` | 網頁 |
| `workflows/music-ace-step-1.5.json` | 音樂的 ComfyUI 工作流（一般格式），照官方範本 `audio_ace_step_1_5_checkpoint`：turbo AIO 模型、8 步、CFG 1、euler／simple、shift 3 |
| `workflows/sfx-stable-audio-open.json` | 音效與環境音的工作流（一般格式），照官方範本 `audio_stable_audio_example`，另外接上 `ConditioningStableAudio`（告訴模型這一段要幾秒）：100 步、CFG 7、dpmpp_3m_sde_gpu／exponential |
| `prompts/music.json` | 每一首音樂的描述、BPM、調、拍號、長度、循環接縫 |
| `prompts/sfx.json` | 每一個音效與介面音的描述、長度，以及原本的合成音 |
| `prompts/amb.json` | 每一個環境音的描述、長度、循環接縫 |
| `提示詞指導.md` | 提示詞怎麼寫、怎麼改 |
| `out/<槽>/` | 成品（`.flac`）與旁邊的 `.json`（提示詞、種子、採樣設定）；手改的提示詞存在 `out/<槽>/prompt.json`。只在本機，不進 repo |

匯出的檔放在 `ui/public/audio/`（也不進 repo，AUDIO 第 5 節：音檔不放 repo）：

| 檔 | 內容 |
|---|---|
| `ui/public/audio/<頻道>/<槽>.ogg`、`.mp3` | 遊戲用的檔（頻道是 `bgm`、`sfx`、`ui`、`amb`）。播放層先試 ogg，播不了換 mp3 |
| `ui/public/audio/audiogen.json` | 匯出紀錄：每一槽用了哪個成品、哪幾個檔 |
| `ui/public/audio/audiogen-pack.json` | 「寫出世界包」寫的世界包（只有 `audio_asset`） |

## 準備 ComfyUI

要用**新版的 ComfyUI**（內建 ACE-Step 1.5 的節點 `TextEncodeAceStepAudio1.5`、`EmptyAceStep1.5LatentAudio`，以及 `SaveAudioAdvanced`）。兩個模型都是 ComfyUI 內建支援，不必裝自訂節點。

| 模型 | 放在 | 下載 |
|---|---|---|
| `ace_step_1.5_turbo_aio.safetensors`（模型、文字編碼器、VAE 一包） | `models/checkpoints/` | https://huggingface.co/Comfy-Org/ace_step_1.5_ComfyUI_files（`checkpoints/`） |
| `stable-audio-open-1.0.safetensors` | `models/checkpoints/` | https://huggingface.co/Comfy-Org/stable-audio-open-1.0_repackaged |
| `t5-base.safetensors` | `models/text_encoders/` | https://huggingface.co/ComfyUI-Wiki/t5-base |

想換成分開的檔（`acestep_v1.5_turbo.safetensors`＋兩個 Qwen 文字編碼器＋`ace_1.5_vae.safetensors`）或 XL 版：在 ComfyUI 打開官方範本（Templates → Audio），改好之後存成一般的工作流 JSON，用 `--music-workflow` 指定（見「換工作流」）。

**ffmpeg**（選用，建議裝）：匯出時用它做循環接縫、去頭尾靜音、統一音量，並轉成 ogg＋mp3。沒有 ffmpeg 也能用，只是匯出時照原檔（flac）複製。Windows 可以用 `winget install ffmpeg`，或用 `--ffmpeg C:\path\to\ffmpeg.exe` 指定。

## 啟動

1. 啟動 ComfyUI（預設在 http://127.0.0.1:8188）。
2. 在這個資料夾執行：
   ```bat
   node serve.mjs
   ```
   看到「緋夜城聲音生成工具：http://127.0.0.1:8191」就是啟動了，視窗不要關。
   - ComfyUI 不在 8188：加 `--comfy http://127.0.0.1:8000`
   - 換這個工具的連接埠：加 `--port 8192`
   - 匯出到別的地方：加 `--export D:\cpp-audio`（預設是 repo 的 `ui/public/audio/`）
3. 打開 http://127.0.0.1:8191。

## 用法

1. 左邊上方切換「音樂／音效／介面音／環境音」（後面是「匯出了幾槽／共幾槽」），點一槽。
2. 中間是這一槽的提示詞，可以直接改：
   - 按「生成」時，改過的提示詞會先存成 `out/<槽>/prompt.json`（以後都照它），清單上標「改」。「改回內建的提示詞」丟掉手改的。
   - 「看送出的工作流」顯示要送給 ComfyUI 的 API 格式。
3. 右邊是生成設定（每一種模型一份，存在瀏覽器）：步數、CFG、採樣器、排程；音樂另有 shift、LM 的 CFG、LM 溫度、要不要用 LM 產生音訊碼；音效有共用的負面提示詞。
   - **種子**：固定（由槽的 id 算出來；一次生成好幾個時，偏移照已經有的成品數往上加，不會重複）、隨機、手動。
   - 「每一首都接在描述後面的字」「音效、介面音接在後面的字」「環境音接在後面的字」：想整批加風格詞時用。
   - 「恢復工作流預設」換回工作流檔裡的設定。
4. 生成的成品列在下面，可以直接聽。「選這個」就匯出：
   - 音效、介面音：去掉頭尾的靜音、結尾淡出、峰值拉到 −1 dBFS。
   - 音樂、環境音：把結尾和開頭疊在一起做成**無縫循環**（疊幾秒照這一槽的「循環接縫」，0 不做；長度會少掉那幾秒），響度拉到音樂 −18 LUFS、環境音 −26 LUFS。
   - 數字可以在右邊「匯出的後製」改；不勾「用 ffmpeg 後製」就照原檔複製。
5. 匯出好想要的槽之後，按右上角「**寫出世界包**」，寫成 `ui/public/audio/audiogen-pack.json`。

## 放進遊戲

1. 用開發伺服器開遊戲（`cd ui && npm run dev`）。`ui/public/audio/` 裡的檔會在 `/audio/` 底下。
2. 世界編輯器 → 「匯入與匯出」→ 匯入 `audiogen-pack.json`。
3. 開新局時在「世界」頁勾選「本機生成的聲音」。
4. 設定 → 「聲音素材」可以看每一槽現在用什麼，按試聽。

世界包裡每一槽的 `src` 是 `[ "<頻道>/<槽>.ogg", "<頻道>/<槽>.mp3" ]`；音效與介面音最後再接原本的合成音（例 `synth:hit`），檔讀不到時退回合成音。只匯出一部分也可以：沒匯出的槽照舊（音效是合成音，音樂與環境音安靜）。

**單一槽的快速試聽**不必寫世界包：遊戲的設定 →「聲音素材」可以把任何一槽換成自己的檔（AUDIO 第 4 節，存在瀏覽器）。

## 換工作流

用 ComfyUI 存成一般的工作流 JSON（**不是** API 格式），放在 `workflows/` 底下，啟動時用 `--music-workflow` 或 `--sfx-workflow` 指定。程式會：

- 找取樣器（有 `seed` 與 `positive` 的節點），改種子、步數、CFG、採樣器、排程；有 `ModelSamplingAuraFlow` 的改 shift。
- 音樂：找有 `tags` 與 `lyrics` 的節點（`TextEncodeAceStepAudio1.5`），改描述、歌詞、BPM、調、拍號、長度、種子與 LM 的設定；空 latent 的 `seconds` 改成同一個長度。
- 音效：從取樣器的 positive、negative 往上找到 `CLIPTextEncode`（中間經過 `ConditioningStableAudio` 也行），改正負提示詞；`EmptyLatentAudio` 的 `seconds` 與 `ConditioningStableAudio` 的 `seconds_total` 改成這一槽的長度。
- 存檔節點（`SaveAudio…`）的 `filename_prefix` 改成 `cyberpunkpink/<槽>`。
- 停用的節點拿掉；bypass 的照同型別的輸入接過去；`Reroute` 接過去；`PrimitiveNode`（官方範本拿來共用種子與長度）換成它的值；`Note` 不送。需要新版 ComfyUI 存出來的 `widgets_values_named`。

## 授權（暫定）

AUDIO 第 5 節要求內建素材寫授權，AI 生成的照那個服務的條款寫。世界包裡每一槽的 `license` 目前寫：

- 音樂：「AI 生成（ACE-Step 1.5）」，出處是模型頁。
- 音效與環境音：「AI 生成（Stable Audio Open 1.0；Stability AI Community License）」，出處是模型頁。

Stable Audio Open 1.0 用的是 Stability AI Community License（商用有營收門檻，詳見模型頁的條款）；ACE-Step 1.5 的授權請看它的模型頁。要正式放進內建資料或發行之前，請再確認兩邊的條款，必要時改 `lib.mjs` 的 `LICENSES`。
