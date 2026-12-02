# 韓文天國 TOPIK 1級 → 6級（韓語階梯）

一款零後端、可完整離線使用的 PWA 韓語學習網站。從 **TOPIK 1 級入門一路爬到 6 級精通**，與 [日文天國](https://bigjasonbigbig.github.io/jlpt-ladder/)、[英文天國](https://bigjasonbigbig.github.io/english-ladder/) 組成同系列三語學習工具。

## 核心特色

- **六階 TOPIK 課程（1級 → 6級）**：精選 **720 個跨級零重複單字**（100% 附 `[實際發音]` 變音標示＋羅馬拼音、詞性、常用搭配與 `【】` 雙語例句）＋ **168 項韓語文法句型**（100% 附接續規則、雙語例句與台灣學習者易錯提醒）。
- **真正 SM-2 智慧記憶曲線**：四階記憶評分（忘了／困難／記得／超熟）動態排程；「忘了」會立刻排到本輪 4 張後重考。
- **韓文自然語音 ＋ 0.7x 慢速跟讀**：自動優先挑選 Edge `SunHi / InJoon`、iOS `Yuna` 加強版、Google 韓語語音，並支援男女聲切換與 `0.7x` 慢速跟讀。
- **12 種高鑑別度測驗**：🎧 聽力辨字、⌨️ 韓文聽寫（逐字差異標紅）、📝 同詞性例句填空、🔗 搭配表達、🔤 四十音辨識、文法填空，以及**精準記憶原題型的錯題本**。
- **✍️ 描紅練習（含發音）**：照著淡色範本用手指或滑鼠描寫 40 個字母與各級短單字，每題自動播放發音（另有 0.7x 慢速與子音名稱），按「檢查」即時評分並以紅色標出漏描處，熟練後可切換「默寫」隱藏範本；單字預設「逐字描」，一格一個音節，描完自動換下一個字並唸出整個單字。
- **完整韓語工具箱（補充資料）**：可點聽四十音表（40 字母）、收尾音（받침）7 大代表音、6 大發音變化規則（連音／鼻音／硬音／激音／流音／ㅎ脫落）、敬語與終結語尾 4 階、7 大不規則活用表、固有數詞 vs 漢字數詞與量詞、TOPIK 1–6 級分數對照。
- **真正離線 PWA ＋ iPhone 專屬精裝圖示**：內建 `sw.js` 離線快取全部教材，加入 iPhone 主畫面後沒網路也能流暢背單字。

## 部署到 GitHub Pages
1. 打開 **GitHub Desktop** → **File → Add local repository** → 選擇 `korean-ladder` → **create a repository**。
2. 按 **Publish repository**（取消勾選 `Keep this code private` 設為公開）。
3. 前往 GitHub 網頁 **Settings → Pages** → Branch 選 `main` / `/(root)` → **Save**。
4. 1～2 分鐘後即可開啟 `https://bigjasonbigbig.github.io/korean-ladder/` 並從 iPhone Safari「加入主畫面」。

## 更新與離線

- 網頁本體與程式採「網路優先」：推送到 GitHub 後，使用者下次開啟就是新版；離線或 3 秒連不上時改用快取。
- 教材 JSON 採「先快取、背景更新」，下次開啟生效。
- 每次發布請把 `sw.js` 的 `CACHE_NAME` 與 `app.js` 的 `SW_CACHE` 一起 +1。

## 字體授權

- 描紅的「手寫體」範本使用 NAVER **나눔바른펜**（YoonDesign 設計）Bold 的精簡版 `fonts/kl-pen.woff2`，只保留韓文字母與教材用到的 885 個音節（約 125 KB），並更名為「KoreanLadder Pen」。依 SIL Open Font License 1.1 授權，全文見 `fonts/OFL.txt`。
- 若教材新增了原本沒有的音節，手寫體會缺字並自動改用 Noto Sans KR 顯示；請重新產生精簡字體。
