# Article discussion: multimodal video data

- Stable slug: `video-data-basics`
- Current stage: published-zh (`status: published`, `date: "2027-01-02"`, `series: video-data-curation` order 1; 暂不含英文稿 `article-en.mdx`)
- Issue: https://github.com/PokIsemaine/blog/issues/169
- Last updated: 2027-01-02

## Current question

- Core question: how should a data, platform, or multimodal engineer understand offline video training data end to end — storage & read modes, container anatomy (`ftyp`/`moov`/`mdat`, MKV `SeekHead`/`Info`/`Tracks`/`Cluster`/`Cues`), video/audio encoder-decoder I/O and codecs (H.264/H.265/AV1 + I/P/B/GOP vs Opus/FLAC short frames), and uncompressed representations (`YUV`/`RGB` + `PCM`)?
- Reader decision: reason accurately about where ingestion/metadata, clipping/sampling, alignment, and preprocessing constraints originate before moving on to post-decode training-data pipelines (covered in a follow-up article).
- Scope caveat: walkthrough uses one teaching scenario (offline/archived `1080p`, `30 fps`, `1`-hour video assumed at `5 Mbit/s` H.264 video + `128 kbit/s` stereo AAC / `48 kHz 16-bit 2ch` PCM audio contrast, plus mixed-source MKV / `fMP4` clips) — NOT a real production distribution and NO performance benchmark.

## Source evidence

| Source                                                                                                                | Supports                                                                                                                        | Access and limitation                                                                                           |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [W3C ISO BMFF Byte Stream Format](https://www.w3.org/TR/mse-byte-stream-format-isobmff/)                              | MP4/ISOBMFF 顶层盒结构：`ftyp`、`moov`、`moof`、`mdat`                                                                          | W3C spec (rolling); retrieved HTTP 200 and verified box descriptions                                            |
| [MDN Web Docs: Web video codec guide](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Video_codecs) | AVC (H.264)、HEVC (H.265, CTU, 理论省约一半体积)、AV1 (AOMedia, 免版税, 高于 HEVC / 最高优于 AVC 约 50%) 与许可/Profile 说明    | Official MDN rolling docs; retrieved HTTP 200 and inspected AVC/HEVC/AV1 sections                               |
| [RFC 9559: Matroska Media Container Format Specification](https://www.rfc-editor.org/info/rfc9559/)                   | Matroska/MKV structure (§5.1.1–5.1.5): `SeekHead`, `Info`, `Cluster`, `Tracks`, `Cues`                                          | S. Lhomme, M. Bunkus, D. Rice, Oct 2024, Standards Track; retrieved HTTP 200 and inspected §5.1 elements        |
| [Linux Kernel V4L2: Planar YUV formats](https://docs.kernel.org/userspace-api/media/v4l/pixfmt-yuv-planar.html)       | Fully planar 3-plane (`YUV420`/`YU12`/`422P`) vs semi-planar 2-plane (`NV12`/`NV21`/`P010`), 4:2:0 / 4:2:2 / 4:4:4, 8/10/12-bit | Official Linux kernel docs §2.7.1.2; retrieved HTTP 200 and verified layout definitions                         |
| [FFmpeg Formats Documentation](https://ffmpeg.org/ffmpeg-formats.html)                                                | MOV/MP4/ISOMBFF (§4.4.2 Fragmentation, `moov` default at end, `+faststart`; §4.4.3 second-pass/non-fragmented limit)            | Official rolling docs; previously fetched and verified full §4.4                                                |
| [FFmpeg Documentation](https://ffmpeg.org/ffmpeg.html)                                                                | §3.1 Streamcopy (remuxing without decoding/re-encoding), §5.4 `-ss` seeking / `-accurate_seek` rollback                         | Official rolling docs; previously fetched and verified §3.1 and §5.4                                            |
| [RFC 6184: RTP Payload Format for H.264 Video](https://www.rfc-editor.org/info/rfc6184/)                              | §4.1 Definitions (p. 7): IDR picture resets decoding-order reference prediction                                                 | Y.-K. Wang, R. Even, T. Kristensen, R. Jesup, May 2011, Standards Track; previously read §4.1                   |
| [digital_video_introduction](https://github.com/leandromoreira/digital_video_introduction)                            | I/P/B frame types, keyframe size trade-off, `YCbCr 4:2:0` = 12 bit/px vs RGB 24 bit/px                                          | Community introductory tutorial (secondary source); explicitly labeled as introductory tutorial when cited      |
| [RFC 6716: Definition of the Opus Audio Codec](https://www.rfc-editor.org/info/rfc6716/)                              | Opus 音频编码的短帧长（§2.1.4：2.5–60 ms，常用 20 ms；极短 look-ahead 窗口）与低延迟互动音频定位，对照视频长 GOP                | JM. Valin, K. Vos, T. Terriberry, Sep 2012, Standards Track; retrieved HTTP 200 and inspected Abstract & §2.1.4 |
| [RFC 9639: Free Lossless Audio Codec (FLAC)](https://www.rfc-editor.org/info/rfc9639/)                                | 有损与无损音频压缩定义（§3）、线性 PCM 块结构（采样率/声道数/位深，§3、§4.1、§9.1）与独立帧块组织                               | M.Q.C. van Beurden, A. Weaver, Dec 2024, Standards Track; retrieved HTTP 200 and inspected §3, §4.1 & §9.1      |
| [Zhihu 2062237046756978939](https://zhuanlan.zhihu.com/p/2062237046756978939)                                         | Listed by issue author as a basic-concept reference                                                                             | Blocked by browser challenge; no content read, no claim attributed                                              |
| [Zhihu 2108598933408714803](https://zhuanlan.zhihu.com/p/2108598933408714803)                                         | Listed by issue author as a basic-concept reference                                                                             | Blocked by browser challenge; no content read, no claim attributed                                              |

_(备注：全部 10 条已核验来源 `ffmpeg-tool`、`ffmpeg-formats`、`w3c-isobmff`、`rfc9559`、`mdn-video-codecs`、`rfc6184`、`v4l2-yuv`、`rfc6716`、`rfc9639`、`digital-video-intro` 已写入 `references.bib` 并在 `article-zh.mdx` 中一一引用；已移除与本文无关的 `rfc8216`、`rfc8825` 与 `ffprobe-tool`。)_

## Flow

- **状态**：published-zh（`status: published`，`date: "2027-01-02"`；已按作者最新反馈去除流媒体/实时协议、展开容器三大组成部分、新增编解码器输入输出与 H.264/H.265/AV1 对比、移除“三条硬边界”与《小结与延伸》，并完成 5 维度独立审稿与 8 项非豁免硬伤修复）
- **类型**：`tutorial`（方法论教程：纯离线视频训练数据的四层底层结构解析）
- **工作标题**：视频训练数据的四层结构：看懂入库、切分、抽帧与预处理的底层机制
- **slug**：`video-data-basics`（沿用）
- **系列**：`video-data-curation`（《视频数据 Data Curation》，第 1 篇；系列目录登记在 `content/blog/series.yaml`）
- **目标读者**：刚接触视频数据的多模态模型与数据平台工程师。
- **贯穿场景（教学假设，非真实生产分布，不做性能实验）**：离线存入对象存储的 `1080p`、`30 fps`、`1` 小时视频（假设 `5 Mbit/s` H.264 + `128 kbit/s` 立体声 AAC，对照 `48 kHz 16-bit 2ch` PCM）。
- **主线**：离线视频由“存储与读取 → 容器与多轨（文件头/索引/数据区） → 编解码器与帧依赖（I/O、H.264/H.265/AV1、I/P/B/GOP） → 未压缩表示（YUV/RGB 与 PCM）”四层组成；解码之后的训练数据处理流水线（切分算法、抽帧策略、过滤打标、分片落盘）留到下一篇展开。
- **章节安排（5 节，零流媒体、零 CLI 脚本、无独立小结节，8 张 SVG）**：
  1. **先立全局地图：一份训练视频里套着哪四层结构** — 三类训练数据问题 + `<Note title="贯穿算例说明">`（含教学算例、非实验与停在解码后原始表示的边界）+ **图 1（`four-layer-stack.svg`）**。
  2. **第一层：存储与读取——离线训练视频怎么存、怎么读** — 纯离线存储（顺序读 vs HTTP Range 随机读），零流媒体段落。
  3. **第二层：容器与多轨封装——文件头、索引与音视频数据如何组织** — `### 容器内部的三大组成部分：文件头、索引区与音视频数据区`（细拆 `ftyp`/`moov`/`mdat` 与 MKV `SeekHead`/`Info`/`Tracks`/`Cluster`/`Cues`，并就近交代 `VFR` 下必须以容器 `PTS` 对齐 + **图 2** `container-tracks.svg`）＋ `### 索引位置与常见离线容器取舍`（**表 1** `MP4`/`MKV`/`fMP4` + **图 3** `container-layouts.svg`，删去“三条硬边界”列表，改为一句自然衔接）。
  4. **第三层：压缩编码与帧依赖——编解码器怎么做压缩，为什么影响切分与抽帧** — `### 视频编解码器：输入输出、压缩流程与 H.264 / H.265 / AV1 对比`（**图 4** `codec-pipeline.svg` + **表 2** + 压缩体积估算 `平均码率 × 时长 ÷ 8` 与码率/画质边界）＋ `### 帧间依赖（I/P/B 与 GOP）：切分精度与随机抽帧代价的来源`（**图 5** `frame-references.svg` + **图 6** `seek-decode.svg`）＋ `### 音频编解码：输入输出与毫秒级短帧`（`RFC 6716` / `RFC 9639`，顺带给出 `128 kbit/s` AAC 1 小时约 `57.6 MB`）。
  5. **第四层：未压缩表示——视频的 YUV/RGB 与音频的 PCM** — `### 视频轨：YUV 到底是什么，以及与 RGB 的转换代价`（**图 7** `yuv-subsampling.svg` + `746.5 → 1,493 Mbit/s` 与原始帧率/采样帧数区分）＋ `### 音频轨：线性 PCM 波形与连续时间窗`（**图 8** `pcm-waveform.svg` + `1.54 Mbit/s` / `691.2 MB/h` 对照）。
- **配图计划（8 张统一中性风格 SVG）**：
  - 图 1 `four-layer-stack.svg` / 图 2 `container-tracks.svg` / 图 3 `container-layouts.svg` / 图 4 `codec-pipeline.svg` / 图 5 `frame-references.svg` / 图 6 `seek-decode.svg` / 图 7 `yuv-subsampling.svg` / 图 8 `pcm-waveform.svg`。
- **写前验收目标**：
  - 正文 **0 条 CLI 命令脚本**，所有公式补齐完整量纲、`÷ 8` 与 `8+2+2=12` 来源及 SI/GiB 边界。
  - 每次引入缩写（`PTS`/`GOP`/`IDR`/`VFR`/`YCbCr`/`NV12`/`PCM`/`FLAC`/`AAC`）控制在首次使用附近简短解释，避免同一段落密集堆积（`RR-OTH-TERMINOLOGY.003/.004/.008`）。
  - `type: tutorial` 可照做性：给出贯穿教学场景、各层判断点与常见误判辨析、完成拆解的核对判据与不适用情形（`RR-ART-TUTORIAL.001–.006`）。
  - 图表全部保持中性底色、锐利箭头、`markerUnits="userSpaceOnUse"`，并在修改后跑独立 5 维度复审 + 实渲染截图核验。
- **明确排除**：`ffmpeg`/`ffprobe` 命令行实操手册、流媒体传输协议细节与推拉流调优、具体编码算法数学（DCT/熵编码/CABAC）、独立声学信号处理/音频编码数学推导、硬件解码器底层驱动实现、真实性能基准评测。

## Figure design

全部 8 张图均采用统一中性色系（底 `#f4f4f5`、边框 `#d4d4d8`、主字 `#18181b`、连线 `#3f3f46` 与 `markerUnits="userSpaceOnUse"`），字号不低于 `13px`，均控制在 `svgElementCount <= 60`、`svgTextCount <= 35` 内。素材来源路径均为 `original`，许可随仓库条款。

| 图   | 文件                                 | 类型与验收目标                                                               | 复杂度与实查                                                 |
| ---- | ------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 图 1 | `four-layer-stack.svg`（`720×486`）  | 架构图：纯离线四层嵌套、音频平行轨及右侧 1 对 1 训练数据环节短签             | `el=44`、`txt=19`、`minF=13px`；去流媒体后复查 `720px` PNG   |
| 图 2 | `container-tracks.svg`（`720×360`）  | 架构图：容器三大组成部分（`ftyp`/索引区/交错数据区）与 `PTS` 对齐逻辑轨      | `el=47`、`txt=23`、`minF=13px`；更新文件头后复查 `720px` PNG |
| 图 3 | `container-layouts.svg`（`720×516`） | 架构/布局对比图：尾置/前置集中索引与 `fMP4` 分片式布局                       | `el=48`、`txt=24`、`minF=13px`；去 TS 后复查 `720px` PNG     |
| 图 4 | `codec-pipeline.svg`（`720×344`）    | 方法图：视频编解码器对称输入输出及三阶段流水线（预测/变换量化/熵编码）       | `el=36`、`txt=13`、`minF=13px`；已看 `720px` PNG             |
| 图 5 | `frame-references.svg`（`720×330`）  | 方法图：I1/B2/B3/P4 参考箭头与显示/解码序分离                                | `el=28`、`txt=11`、`minF=14px`；沿用已审版本                 |
| 图 6 | `seek-decode.svg`（`720×278`）       | 方法图：10 s GOP、30 fps 取第 9 s 解码放大时间轴                             | `el=25`、`txt=13`、`minF=13px`；沿用已审版本                 |
| 图 7 | `yuv-subsampling.svg`（`720×524`）   | 概念/结构图：三步拆解 RGB→Y+U/V 坐标系、4:2:0 子采样与 `yuv420p`/`NV12` 平面 | `el=55`、`txt=31`、`minF=13px`；已看 `720px` PNG             |
| 图 8 | `pcm-waveform.svg`（`720×364`）      | 概念/图示图：声波离散采样、位深/采样率/声道数、连续时间窗与单点无语义对照    | `el=30`、`txt=7`、`minF=13px`；已看 `720px` PNG              |

## 图表来源与许可

- 图 1（`public/blog-assets/video-data-basics/four-layer-stack.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享（替代旧 `five-layer-stack.svg`）。
- 图 2（`public/blog-assets/video-data-basics/container-tracks.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。
- 图 3（`public/blog-assets/video-data-basics/container-layouts.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享（替代旧 `index-position.svg`）。
- 图 4（`public/blog-assets/video-data-basics/codec-pipeline.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。
- 图 5（`public/blog-assets/video-data-basics/frame-references.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。
- 图 6（`public/blog-assets/video-data-basics/seek-decode.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。
- 图 7（`public/blog-assets/video-data-basics/yuv-subsampling.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。
- 图 8（`public/blog-assets/video-data-basics/pcm-waveform.svg`）：本文作者原创手绘 SVG，无第三方素材，随本仓库许可条款共享。

## 历史记录

- 2026-12-30：选题接入与引导学习（作者答复 5 道诊断题“不熟”）。
- 2026-12-31：初版以 `type: argument` 概念入门篇落稿并完成首轮独立审稿与 SVG 改绘。
- 2027-01-01（早）：同步 `origin/main`（`be1f56c`）并复审（`reject`）；按作者指令改写为含 FFmpeg 实操脚本的 `type: tutorial` 并通过 5 维度独立复审（`accept`）。
- 2027-01-01（晚）：作者反馈 6 点——不应限定 MP4、需呈现容器内视频/音频/编码嵌套关系、解释 `YUV` 所属层、补充流媒体层、去掉过多命令脚本、回归“建立心智模型（数据存储、处理、计算、分析）”。确认保留 `type: tutorial`（无命令脚本方法论指南），已核实 `RFC 9559`、`RFC 8216`、`RFC 8825` 与 Linux V4L2 YUV 文档并更新本 `## Flow` 待确认。
- 2027-01-01（夜）：作者进一步收窄范围并确认两项决策：① 最外层定为“存取与传输层”，**主要关注离线文件/对象存储**，切片流媒体与实时包流仅简列定位、不展开协议细节；② 音频采纳**方案 A**（以视频为主线、音频作简洁平行对照）。已同步核实音频一手标准 `RFC 6716`（Opus）与 `RFC 9639`（FLAC）并更新本 `## Flow`。
- 2027-01-01（续）：按作者“改进整体文章 flow、表达和可视化展示”及“直接更新覆盖并给出预览”指令，重绘并检验 4 张新 SVG（`five-layer-stack`、`container-layouts`、`yuv-subsampling`、`data-rate-scale`，复用 `frame-references`、`seek-decode`，移除旧 `index-position.svg`），同步更新 `references.bib`（10 条已核验来源，移除 `ffprobe-tool`）与 `article-zh.mdx`（保持 `draft`，零 CLI 命令脚本）。
- 2027-01-01（奥卡姆精简）：独立只读 `reviewer-occam` 审计给出 `accept`（0 禁止项、7 项精简建议）；结合作者反馈“存储账/带宽账没 get 到”，将生硬的“第五层”改为“串起四层看工程问题：分清磁盘体积与内存带宽，用一张表定位瓶颈”，重绘 `four-layer-stack.svg`（1 对 1 成本短签，移除 `five-layer-stack.svg`），并悉数落实 7 项精简建议。
- 2027-01-01（可视化与清晰度细化）：响应作者 7 点反馈——新增容器分轨图 `container-tracks.svg`、升级 `yuv-subsampling.svg` 为三步图解（先讲清 `RGB → Y + U/V` 坐标系变换）、新增 `pcm-waveform.svg`、删除全部 4 个冗余“本层判断点”、去除“排障”定位回归心智模型、平滑衔接流媒体、并用 `###` 小标题在容器/编码/未压缩表示层清晰区分视频轨与音频轨。
- 2027-01-02（重锚选题视角）：作者确认选题与场景更偏向**视频训练数据处理与分析**（覆盖入库归档与元数据分析、切分与抽帧采样、音画字幕对齐与预处理三类场景）。保留四层正文与图 1–7，更新 `four-layer-stack.svg` 右栏为 1 对 1 影响的训练数据环节，移除图 8 `data-rate-scale.svg`，重写标题、description、TLDR、开头与结尾（表 2 映射四大训练数据环节 + 3 条体量与采样直觉要点）。
- 2027-01-02（收紧纯离线边界与补齐编解码器/容器内构）：按作者 5 点反馈彻底去除流媒体与实时协议（移除 `rfc8216`/`rfc8825` 与 `MPEG-TS`），新增核验 `w3c-isobmff` 与 `mdn-video-codecs`；展开容器三大组成部分（文件头/索引区/交错数据区）并删除“三条硬边界”；在 I/P/B 之前新增视频编解码器对称流水线图 `codec-pipeline.svg` 及 H.264/H.265/AV1 对比表，并镜像补齐音频编解码 I/O；将原第 6 节收束为精简的《小结与延伸》，解码后训练数据处理流水线规划至下一篇文章。
- 2027-01-02（删除《小结与延伸》并复审整体 flow）：按作者指示删除 `## 小结与延伸：从底层表示走向训练数据处理`，仅将回答开篇问题的关键换算与约束（`VFR`/`PTS` 对齐、压缩体积 `平均码率 × 时长 ÷ 8` = `2.25 GB`、`AAC 57.6 MB/h`、`YUV420 → RGB` `746.5 → 1,493 Mbit/s` 与原帧率/采样帧数区分、`PCM 1.54 Mbit/s` / `691.2 MB/h`、以及停在解码后原始表示且非基准评测的边界）就近折入第二至四层与 `<Note title="贯穿算例说明">`，并通过 `content/blog/series.yaml` 与 frontmatter 接入原生 `video-data-curation`（《视频数据 Data Curation》，第 1 篇）系列导航，同时启动独立只读 `reviewer-structure` + `reviewer-occam` 复审整体 flow。
- 2027-01-02（落实 flow 与奥卡姆精简改进）：按独立复审报告（`reviewer-structure-v4` + `reviewer-occam-v4`）并遵照作者明确指令跳过 `RR-ART-TUTORIAL.001`（保留 `type: tutorial`、不新增四步清单），落实全部其余 flow 与去重建议：统一 `description`/`TLDR`（补齐读取模式与 `GOP` 释义）；修正开篇 Q6 与 L91（区分纯扫元信息 vs 随机读片段）；将 `<Note>` 中贯穿算例（补齐 `8-bit YUV 4:2:0` 与 `10` 秒关键帧间隔）及范围边界移至图 1 后简短正文，消除 L33→图 1 打断；精简未复用字段名/别名（`Info`/`Tracks`/`Cues`/`moof`/`CTU`/`最高 8K`/`YU12`/前瞻窗口）并将缺轨兜底归位第二层、`WAV` 移至第四层；去除图文/表文重复并更新 `container-layouts.svg`、`codec-pipeline.svg`、`seek-decode.svg`、`yuv-subsampling.svg`（高 `524→500`）；平行化第四层 H2/H3 标题并收束结尾。
- 2027-01-02（奥卡姆剃刀 + 去防御性表达）：移除重复三遍的“教学算例/未做性能实验/分别计时确认”免责声明、全部 8 处“（窄屏可左右滑动，点击可放大）”图注套话、`ISOBMFF`/英文 Box 全称、铺垫过渡句（“处理多来源归档时还要记住一点”等）、`codec-pipeline.svg` 中的“假设/算例估算”、以及模板收尾句；保留全部工程硬边界与 10 条引用。
- 2027-01-02（修复 5 维度复审硬伤与高收益建议）：基于 `review-video-data-basics-v3.md` 并核实 MDN 原文表述，一次性修复全部 8 项非豁免禁止项（`RR-ART-TUTORIAL.001` 按作者此前指令继续跳过）及高收益建议：统一表 2 同画质压缩效率口径并对齐列结构（删去未展开 `AVC`/`HEVC` 别名）、修复图 2 `文件头（如 ftyp）` 与图 3 `MKV 前置索引块`/虚线箭头/`片头 1–3` 空格、补齐 L118/L186 公式量纲与 SI 十进制说明、区分 `GOP` 与关键帧间隔、`SeekHead` 指针与索引、`数据量` 与 `像素量`、图 7 `Y:U:V = 4:1:1` 与 `Y:UV = 2:1` 及 `+` 号、拆分 L41 与 L98 新术语堆积、补齐 `YCbCr`/`AAC`/`FLAC`/`Profile` 释义与 FLAC 块长范围、精简图 1 `MOV`/`WebM` 与 `Cluster`/`VFR`/`梅尔频谱` 等一次词，并统一 `references.bib` 中 `FFmpeg Documentation` 大小写。

## 发布记录

- 发布日期：`2027-01-02`
- 发布语言：`zh`（`content/blog/video-data-basics/article-zh.mdx`；暂不含英文稿 `article-en.mdx`）
- 所属系列：`video-data-curation`（《视频数据 Data Curation》，第 1 篇）
- 授权依据：作者在当前会话明确授权 `发布吧 pr + merge`
- 发布稿 SHA-256：`78a1fdc36bb4abaca7c1afef84f6795ba7be990dfed71357b3c0c593d6b5251d`
- 关联 Issue：https://github.com/PokIsemaine/blog/issues/169
