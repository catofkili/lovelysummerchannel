# LovelySummer Channel（LSC）— 摄影 · Photography

**👉 [catofkili.github.io/lovelysummerchannel](https://catofkili.github.io/lovelysummerchannel/)**

街头 · 旅行 · 风光。雾中的威尼斯、四国的慢车、川西的经幡、清迈的僧人、东京的日常……

联系：[lovelysummerchannel@outlook.com](mailto:lovelysummerchannel@outlook.com)

---

以下是维护说明。

## 本地预览

```sh
cd site && python3 -m http.server 8000   # 打开 http://localhost:8000
```

## 验收

改完照片清单或代码后：

```sh
python3 tools/build.py && python3 tools/check.py   # 出图 + 检查（数据、去 EXIF、无外链、无孤儿图、headless Chrome 双尺寸零报错）
```

## 页面结构

单页，加一个系列浮层路由：

1. **Hero**：名字 `LSC` 是页眉；取景框 HUD、跟随鼠标的图片轨迹（从全部照片按系列轮流随机抽取，老系列和新系列机会一样，鼠标静止 2.5 秒或触屏时自动沿李萨如曲线播放）。左下角显示最近一张图所属系列，如「雾中城 — Venezia, 2026」。
2. **陈述**：`index.html` 的 `.manifesto-text`，滚动逐字点亮，末尾 `— LovelySummer Channel`。
3. **精选** `#selected`：`window.SELECTED` 的照片，按顺序做非对称杂志式排版（桌面 12 列，大小交替；竖图自动变窄）。点击打开只含精选的灯箱。
4. **系列** `#series`：固定的横向轨道，每个系列一个 `data-chapter-panel` 面板。点击面板或「进入系列 →」打开系列视图。
5. **系列视图**：全屏浮层，路由为 `#/series/<id>`（可直接带链接打开；浏览器后退、Esc、`× 返回` 都能关闭；末尾「下一个系列 →」直接进入下一个）。
6. **全部作品** `#index`：默认收起（系列页已能看到每张照片），点「全部作品」展开等高行画廊和系列筛选；导航里不再单列。
7. **关于** `#about`：简介、器材与联系、按系列列出的作品清单（悬停浮出封面，点击进入系列）。
8. **联系** `#contact`。

## 添加或移除照片

原图放在 `site` 旁的照片目录。编辑 `picks.tsv`，每行依次填写原图相对路径、章节 `id`、逗号分隔的标签，用 Tab 分隔三列。第三列可以留空，`#` 开头是注释。添加照片就加一行，移除照片就删对应行。每个章节保留一张 `cover`。

| 标签 | 用途 |
| --- | --- |
| `hero` | 旧标签，现在不再使用：首页轨迹和开场连拍改用 `window.SELECTED`。 |
| `cover` | 该系列在「系列」轨道、系列视图开场和作品清单浮图里的主图。 |
| `feature` | 旧标签，现在不再使用：索引里所有照片都是普通图块，按清单顺序排成等高行，系列末尾未排满的一行左对齐。 |

保存后，在 `site` 下运行 `python3 tools/build.py`。图片准备需要 macOS 自带的 `sips`、Homebrew 的 `cwebp`（`/opt/homebrew/bin/cwebp`）和 Python 3 标准库。首次会生成三档 WebP（`img/l|m|s/<id>.webp`，sips 先出临时 PNG 再由 cwebp 编码，避免二次 JPEG 压缩）和内嵌 JPEG 预览，然后更新 `data/photos.js`。后续会复用仍有效的衍生图。`data/photos.js` 随站点源码保存，`img/` 是被 Git 忽略的生成目录，换机器时用原图重建。

「精选」「索引」和系列视图的图块随布局更新 `sizes`，并使用 `srcset`（只列 960 和 1920 两档；3840 不进 srcset，只有灯箱按需加载；三档：缩略图长边 960、中图 1920（大图块/系列页用）、大图 3840（只有灯箱加载），描述符按文件实际像素宽度计算，竖图会比长边窄）。广色域（P3）原片保留原色彩配置，其余转 sRGB；输出一律去掉 EXIF/XMP。

发布衍生图时，请使用 `img/l/` 和 `img/s/`。脚本将衍生图转换到 sRGB、校正方向，并去掉全部元数据（cwebp 不写 EXIF/XMP；只有广色域原片用 `-metadata icc` 保留 ICC，sRGB 图不嵌入，浏览器默认按 sRGB 处理）。内嵌 JPEG 预览（20px）使用 480 字节的紧凑 sRGB 配置以控制长度。`data/photos.js` 仍包含网页上展示的型号、镜头、拍摄参数和拍摄日期，发布前可在这里核对打算公开的字段。删掉清单中的行会将作品移出网页，已有的衍生 WebP 会留在本地，发布时按新清单选择文件。

## 加载策略（改动前先读）

- 首屏只加载：Hero 背景用 `mid`（`fetchpriority=high`，不要换回 3840 的 `src`）、开场连拍的前 6 张缩略图、前 2 张精选。系列面板和索引图一律 `loading=lazy`；系列面板的 `src` 在 `#series` 进入视口 1.5 屏内才赋值。
- 开场动画不设最短时长：Hero 图与前 6 张缩略图解码完成即收场（上限 6 秒，回访 2 秒），计数器按真实进度缓动、只增不减。
- 开场结束 1.2 秒后，后台队列以 3 并发、`fetchpriority=low` 依次预取：精选 `mid` → 系列面板封面 → 面板细节图 → 各系列 `mid` → 索引缩略图。灯箱或系列页有可见图片未加载完时暂停；`saveData` 或 2g 时不启动；不预取 3840。灯箱只预取前后各一张的 3840。
- 为什么是 WebP：img/ 总量从 563 MB（JPEG）降到约 317 MB，github.io 在国内约 0.6 MB/s，首屏字节直接决定等待时间。

## 更换姓名、简介、系列和精选

- **姓名**改 `index.html` 的 `<title>`、`id="brand-name"`、Hero 里的 `LSC`、陈述末尾的签名和关于区的问候。REC 和页脚从 `brand-name` 读取。
- **简介**改 `index.html` 中的 `data-edit="bio"` 区块；器材、题材在它下面的 `.facts` 列表。
- **联系方式**：邮箱写在 `index.html` 的三处 `mailto:` 链接里（`Say hi.` 大标题、`.contact-email` 地址、关于区 `.fact-email`），地址文字也要一起改；复制按钮读取的就是这里的地址。
- **系列文案**改 `data/chapters.js`。数组顺序决定「系列」「索引」和关于区清单的顺序。每个系列：`title` / `titleEn` 是系列名，`zh` / `en` 是地点，`date` 是年份，`coord` 是坐标，`note` 是一句话，`statement` 是系列陈述（讲为什么拍），`tone` 是背景色。改动 `id` 时也要同步修改 `picks.tsv`，然后重跑图片脚本。
- **精选**改 `data/chapters.js` 末尾的 `window.SELECTED`（照片 id 数组，id 见 `data/photos.js`）。顺序即展示顺序，前几张同时用于 Hero 轨迹和开场连拍。
- **陈述**在 `index.html` 的 `.manifesto-text`。

## 本地依赖

| 文件 | 版本 | 许可 |
| --- | --- | --- |
| `vendor/gsap.min.js`、`ScrollTrigger.min.js`、`Flip.min.js`、`SplitText.min.js` | 3.13.0 | [GSAP Standard License](https://gsap.com/standard-license/)，各文件保留许可头。 |
| `vendor/lenis.min.js`、`lenis.css` | 1.3.11 | MIT，见 `vendor/LICENSE-Lenis.txt`。 |
| `fonts/instrument-serif-*.woff2` | Fontsource 5.3.0，400 常规和斜体，含 Latin Extended | SIL Open Font License 1.1，见 `fonts/OFL-Instrument-Serif.txt`。 |
| `fonts/jetbrains-mono-*.woff2` | Fontsource 5.3.0，400 和 500 | SIL Open Font License 1.1，见 `fonts/OFL-JetBrains-Mono.txt`。 |
| `tools/sRGB-v4.icc` | Compact ICC Profiles，`bdd8466` | [CC0 1.0，见上游说明](https://github.com/saucecontrol/Compact-ICC-Profiles/tree/bdd84663061bc4ae95ca70decff54f581e27f702)。 |

中文沿用系统的宋体和苹方等字体。系统开启「减少动态效果」时，系列用纵向排列、系列视图无转场，页面是静态内容。
