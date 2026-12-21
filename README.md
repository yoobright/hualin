# 华林寺大殿 · 福州古建筑三维图录

静态网站，无需构建或安装依赖。用支持 WebGL 2 的浏览器访问，三维模型不可用时仍可查看图册和测绘资料。

## 本地查看

在仓库根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，然后打开 <http://127.0.0.1:8000/>。页面通过 ES 模块和 fetch 加载资源，直接双击新版 `index.html` 会受到浏览器本地文件限制。

需要直接双击打开时，可以从 [原始提交](https://github.com/yoobright/hualin/blob/ad905e6f7841089d83bab8c316d312b39cbde99e/index.html) 下载第四版的单文件离线版。当前网站采用第六版模型。

## 文件结构

- `index.html` 和 `styles.css` 包含页面结构和样式。
- `js/app.js` 控制模型加载、渲染、相机、分层和日照。工具栏和背景在 `js/ui.js` 中。
- `js/dialogs.js` 管理实景叠合、图册和测绘资料。`js/plan.js` 绘制柱网叠合图。
- `js/catalog.js` 保存图片路径、视角、说明、署名和许可。照片位于 `assets/photos/`，缩略图位于 `assets/thumbs/`，图纸位于 `assets/figures/`。
- `assets/hualin.glb.gz` 是经过 gzip 压缩的 GLB 模型。`assets/poster.webp` 和 `assets/song.woff2` 分别是加载封面和字体子集。
- `assets/detail/` 保存六组屋面构件的原分辨率颜色和法线贴图。模型内置小图，`js/detail.js` 在接近可见构件时按需加载原图，两张图均解码成功后才替换。
- `js/vendor.js` 沿用原版的 Three.js、控件、加载器和解码库。第三方库和字体的许可见 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)。

## 门窗、檐下木构与漆色

「正面」菜单里可以切换到格扇（`#lattice`）、廊下仰视（`#soffit`）和北门（`#north`）。六扇南门共用一个透空格心网格。北门环座和前廊梁底褪金边饰均按实拍推拟。梁底题记文字尚未核实，暂留空。

从「正面」选「门额纹」（`#lintel`），从「斗栱」选「横枋纹」（`#rail`）。南北门额和前廊两端共布置 58 处四瓣纹，四面檐下两层横枋沿承托点布置 72 处扁圆纹。轮廓、重复位置和磨损程度由实拍与模型推拟，数量为模型统计。素模只显示木构轮廓。

`carved-lintel` 和 `carved-rail` 的第一套 UV 保持原木纹连续，第二套 UV 定位浅雕的切线空间法线和遮蔽贴图。遮蔽图的红、绿、蓝通道分别存放环境遮蔽、槽口磨损和凹面范围，供 `js/finishes.js` 使用。更新模型时保留这两套 UV 和屋顶材质的 `extras.detailMap`、`extras.detailBounds`。

第 04 层的斗栱端面（`#brackets`）用顶点色区分上缘褪色和下缘残漆。模型沿用既有颜色和法线贴图，`js/finishes.js` 处理柱身剥蚀、檐板磨损和廊下木板龟裂，`js/app.js` 处理反光和门洞间接光。更新模型时保留 `column`、`bracket-end`、`fascia`、`porch-board-*`、`porch-cartouche` 和 `door-bronze` 的材质命名。素模隐藏梁底彩绘，保留木构和门窗几何。

## 部署与检查

将仓库根目录作为静态站点发布。Vercel 可选择 Other，关闭构建命令，输出目录使用仓库根目录。服务器应按 JavaScript 类型返回 `.js` 文件，并保留 `.glb.gz` 的二进制内容。

首次加载时应能看到大殿和六个预设视角。第六版在「屋顶」中新增套兽（`#beast`）、风铎（`#bell`）、套兽与风铎（`#eaves`）、垂脊兽（`#guard`）、滴水（`#drip`）和戗脊兽（`#hip`）六个特写。可用 `#section` 检查剖面，`#compare` 检查南立面叠合，`#daylight` 检查日照。打开图册后才会请求当前照片和缩略图，切换构造图时才会请求对应图纸。
