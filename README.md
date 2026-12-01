# PRISM · 綦湘香的个人主页

一个以虹彩玻璃雕塑和动态流光水母为主线的沉浸式个人主页。

## 本地预览

首次使用请准备 Node.js 22 或更新版本，然后在项目根目录运行下面两条命令。

```sh
npm ci
npm start
```

打开 http://127.0.0.1:4173 。运行时所需的 Three.js 已随 `dist/vendor` 保存，无需下载外部资源。

## 更新课程感悟

1. 在 Obsidian 写一篇短 Markdown，把你选中要公开的文件复制到项目的 `notes/ADS/` 或 `notes/计算机组成/`。第一次写某门课时，可以新建对应文件夹。
2. 文件名用「日期 + 空格 + 标题」，如 `2026-12-01 第一次看懂 CPU 波形.md`。日期会显示在列表和正文里，同一课程按日期从新到旧排列。正文开头可以写 `# 标题`，省略时用文件名里的标题。
3. 如有图片，把图片也复制进 `notes/` 并保留相对路径。Obsidian 的 `![[图片.png]]` 也能按文件名找到图片。
4. 运行 `npm run notes:build` 后刷新本地页面。若预览尚未启动，运行 `npm start` 会先生成页面。 [本地课程感悟](http://127.0.0.1:4173/notes/index.html)
5. 提交要公开的改动并推送到 GitHub 仓库的 `main` 分支。GitHub Actions 会生成课程感悟并更新网页。

## GitHub Pages 发布

工作流在 `main` 更新后运行语法检查和测试，再生成课程感悟和发布 `dist/`。也可以在仓库的 Actions 标签页手动运行 `Publish PRISM`。

这个仓库是公开的。`notes/` 只放你愿意公开的感悟和配图。 [线上主页](https://forestbritney2-sketch.github.io/prism/) · [发布记录](https://github.com/forestbritney2-sketch/prism/actions/workflows/pages.yml)

支持普通 Markdown、表格、代码块、`$…$` 行内公式和 `$$…$$` 独立公式。图片支持 PNG、JPEG、WebP、GIF、AVIF。目录按二级标题生成。未发布的双链用普通文字显示，笔记头部的 YAML 属性不会显示。

要修改题目，直接修改对应笔记的题干和答案。下面的 Obsidian 引用块会在网页上显示为默认合起的答案。

```markdown
## 自测

写下题目。

> [!answer]- 展开参考答案
> 在这里写答案。
```

`notes/` 保存你选中要发布的感悟。生成的页面位于 `dist/notes/`，后续编辑请保存到 Markdown 源文件。

## 体验与章节设计

- **00–03 开场叙事**：初见（玻璃花瓣雕塑）→ 展开 → 穿越中央棱镜通道 → 新视角（动态虹彩玻璃水母浮现）。
- **04–06 水母与流光伴游（一幕一景沉浸过渡）**：
  - **04 关于我** 展示个人照片、自述和三张旅行照片缩略图。
  - **05 作品展示** 展示 Deskling、PetVerse 和绘画入口。详情页包含项目图文、绘画和旅行照片。
  - **06 联系我**：水母悠然回游至右侧呼应信笺，左侧流光毛玻璃信笺卡支持一键写信（`mailto`）与复制邮箱。
- **全站统一交互**：
  - 桌面保留悬浮导航，后三幕使用粘性视口和逐幕过渡。手机上的后三幕随正文自然滚动，顶部菜单可直接跳到各栏目。
  - 桌面的顶部导航、章节圆点和内页引导使用平滑滚动，滚轮或触控可接管。手机跳转时会给固定顶栏留出空间。
  - 右下角切换“虹彩 / 冰蓝 / 玫瑰”三种光色时，3D 背景、花瓣、水母、深海微粒与后三页流光毛玻璃卡片同步变幻色调。
  - 遵循系统 `prefers-reduced-motion: reduce` 无障碍设置，自动回退为静态无位移阅读模式。

## 主要文件

- `dist/index.html`：全站章节结构与文案。
- `dist/works.html` 和 `dist/works.css` 保存作品详情和图集。
- `dist/style.css`：开场排版、基础控件与响应式样式。
- `dist/homepage.css`：无框悬浮导航、流光毛玻璃画框与卡片、04–06 章节排版与多尺寸适配。
- `dist/mobile.css` 保存手机导航、字号、触控区域和连续滚动布局。
- `dist/chapter-motion.css`：04–06 粘性视口“一幕一景”舞台样式与无障碍回退。
- `dist/app.js`：Three.js 玻璃花瓣、深海流光微粒、水母全程伴游与光色联动。
- `dist/chapter-timeline.js`：03→06 章节过渡包络线、水母连续伴游轨迹与导航落点计算。
- `dist/chapter-motion.js`：章节视口渲染、毛玻璃光泽跟随倾斜、平滑可打断导航推进。
- `dist/homepage.js`：移动端菜单与邮箱复制反馈。
- `dist/jellyfish.js` / `dist/motion.js` / `dist/interaction.js`：水母几何与着色器、开场运镜、指针弹簧水流物理。

## 验证

- 语法检查：`npm run check`
- 轨迹与时间线单元测试：`npm test`
