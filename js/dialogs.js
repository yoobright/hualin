import { select, selectAll } from "./ui.js";
import { photos, figs } from "./catalog.js";
import { drawPlan } from "./plan.js";

export function initDialogs({ isReady, beforeOpen, invalidate, captureFront, visitView, visitSection }) {
  const modal = select("#modal");
  const modalBody = select("#modalBody");
  function openDialog(title, articleMode = false) {
    beforeOpen();
    modal.classList.toggle("articleMode", articleMode);
    select("#heading").textContent = title;
    if (!modal.open) {
      modal.showModal();
    }
    modalBody.scrollTop = 0;
  }
  function openZoom(image) {
    let scale = 1.6;
    select("#zoom").hidden = false;
    select("#zoomView").replaceChildren(image.cloneNode(true));
    function setScale(nextScale) {
      const viewport = select("#zoomView");
      const content = viewport.firstElementChild;
      const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth;
      const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight;
      scale = Math.min(6, Math.max(1, nextScale));
      select("#pct").textContent = Math.round(scale * 100) + "%";
      content.style.width = content.style.height = 100 * scale + "%";
      viewport.scrollLeft = centerX * viewport.scrollWidth - viewport.clientWidth / 2;
      viewport.scrollTop = centerY * viewport.scrollHeight - viewport.clientHeight / 2;
    }
    setScale(scale);
    select("#smaller").onclick = () => setScale(scale - 0.4);
    select("#bigger").onclick = () => setScale(scale + 0.4);
    select("#closeZoom").focus();
  }
  select("#closeZoom").onclick = () => (select("#zoom").hidden = true);
  function closeDialog() {
    select("#zoom").hidden = true;
    modal.close();
    invalidate();
  }
  select("#exit").onclick = closeDialog;
  modal.oncancel = (i) => {
    if (!select("#zoom").hidden) {
      i.preventDefault();
      select("#zoom").hidden = true;
    }
  };
  modal.addEventListener("click", (i) => {
    if (i.target === modal) {
      const e = modal.getBoundingClientRect();
      if (i.clientX < e.left || i.clientX > e.right || i.clientY < e.top || i.clientY > e.bottom) {
        closeDialog();
      }
    }
  });
  function showAlignment() {
    if (!isReady()) {
      showPhoto(0);
      return;
    }
    openDialog("南立面 · 实景叠合");
    const photo = photos[0];
    modalBody.innerHTML = `<div class="alignment">
 <div class="compareControls">
  <div class="switch" id="crops"><button>全貌</button><button>西檐角</button><button>当心间</button><button>东檐角</button></div>
  <div class="switch" id="ways"><button>左右对照</button><button>透明叠合</button></div>
 </div>
 <div id="swipe" style="--at:50%">
  <img class="pair" id="original" alt="实景南立面" draggable="false" src="${photo.src}">
  <div id="rebuild"><img class="pair" id="rendered" alt="南立面模型投影" draggable="false"></div>
  <span class="plate left">实景</span><span class="plate right">模型</span>
  <i id="rule"><b>‹　›</b></i>
 </div>
 <label class="controlVal"><span id="wayLabel">分界位置</span><input aria-label="叠合滑块" id="balance" type="range" min="0" max="100" value="50"><output id="bal">50%</output></label>
 <div class="cmpfoot"><p class="sub" id="cmpNote"></p><button class="solid" id="visit">看三维模型　↗</button></div>
 <p class="credit">南立面摄影　<a href="${photo.url}" rel="noopener" target="_blank">${photo.author}</a>　·　<a href="${photo.licenseUrl}" rel="noopener" target="_blank">${photo.license}</a>　·　相机按台明和柱网拟合，照片局部裁切。视角及镜头畸变会影响叠合。<button class="smallAction" id="originalPhoto">查看原图 →</button></p></div>`;
    const swipe = select("#swipe");
    const balance = select("#balance");
    const crops = [
      [91, 183, 1098, 535],
      [125, 249, 466, 227],
      [401, 251, 473, 230],
      [695, 245, 471, 230],
    ];
    const notes = [
      "檐角比檐心高约 0.71 米。升幅由两张正面照片估算，屋坡由各道槫的标高控制。",
      "角柱上方的铺作沿纵、横和斜向承托角梁。留意两道正交的撩檐枋如何在角部相接。",
      "两根檐柱之间有两朵补间铺作，栌斗坐在月梁式阑额上。柱头与补间的栌斗大小不同。",
      "顺着瓦当下沿向右看，檐线缓缓抬起。翼角的椽子向角梁收拢，檐口高低按照片推拟。",
    ];
    let cropIndex = 0;
    let blend = false;
    function highlight(f, p) {
      selectAll(f + " button").forEach((g, b) => {
        g.classList.toggle("on", b === p);
        g.setAttribute("aria-pressed", b === p ? "true" : "false");
      });
    }
    function selectCrop(index) {
      cropIndex = index;
      highlight("#crops", index);
      let [x, y, width, height] = crops[index];
      swipe.style.aspectRatio = width + " / " + height;
      selectAll(".pair").forEach((d) =>
        Object.assign(d.style, {
          width: 128e3 / width + "%",
          height: 86300 / height + "%",
          top: (-100 * y) / height + "%",
          left: (-100 * x) / width + "%",
        }),
      );
      select("#cmpNote").textContent = notes[index];
    }
    function updateBalance() {
      const f = balance.value;
      swipe.style.setProperty("--at", f + "%");
      select("#rebuild").style.opacity = blend ? f / 100 : 1;
      select("#bal").textContent = f + "%";
    }
    function setMode(f) {
      highlight("#ways", f);
      blend = !!f;
      swipe.classList.toggle("blend", blend);
      select("#wayLabel").textContent = blend ? "模型不透明度" : "分界位置";
      balance.value = 50;
      updateBalance();
    }
    function drag(f) {
      const p = swipe.getBoundingClientRect();
      balance.value = Math.max(0, Math.min(100, Math.round((100 * (f.clientX - p.left)) / p.width)));
      updateBalance();
    }
    swipe.onpointerdown = (f) => {
      swipe.setPointerCapture(f.pointerId);
      drag(f);
    };
    swipe.onpointermove = (f) => {
      if (swipe.hasPointerCapture(f.pointerId)) {
        drag(f);
      }
    };
    balance.oninput = updateBalance;
    selectAll("#crops button").forEach((f, p) => (f.onclick = () => selectCrop(p)));
    selectAll("#ways button").forEach((f, p) => (f.onclick = () => setMode(p)));
    select("#visit").onclick = () => {
      closeDialog();
      visitView([1, 6, 8, 7][cropIndex]);
    };
    select("#originalPhoto").onclick = () => showPhoto(0);
    selectCrop(0);
    setMode(0);
    select("#rendered").src = captureFront();
  }
  let photoIndex = 0;
  function showPhoto(index) {
    openDialog("实景图册");
    photoIndex = (index + photos.length) % photos.length;
    const photo = photos[photoIndex];
    modalBody.innerHTML = `<div class="gallery">
 <div class="frame"><img id="photo" alt="${photo.heading}" src="${photo.src}"><button aria-label="上一张" class="round" id="prev">‹</button><button aria-label="下一张" class="round" id="next">›</button></div>
 <aside><div class="count">0${photoIndex + 1}　/　0${photos.length}</div>
 <h3>${photo.heading}</h3><p class="sub">${photo.desc}</p>
 ${isReady() ? '<button class="solid" id="match">转至模型视角　↗</button>' : ""}
 ${isReady() && photoIndex === 0 ? '<button class="smallAction" id="pairView">与模型叠合 →</button>' : ""}
 <p class="credit">摄影　${photo.author}<br>《${photo.title}》<br>
 <a href="${photo.url}" target="_blank" rel="noopener">维基共享资源 ↗</a>　<a target="_blank" rel="noopener" href="${photo.licenseUrl}">${photo.license} ↗</a>
 <br>图片仅缩放压缩，沿用原许可。</p></aside></div>
 <div class="thumbs">${photos.map((n, s) => `<button aria-label="${n.heading}" class="${s === photoIndex ? "on" : ""}"><img src="${n.thumb}" alt="${n.heading}"></button>`).join("")}</div>`;
    select("#photo").onclick = (n) => openZoom(n.target);
    select("#prev").onclick = () => showPhoto(photoIndex - 1);
    select("#next").onclick = () => showPhoto(photoIndex + 1);
    selectAll(".thumbs button").forEach((n, s) => (n.onclick = () => showPhoto(s)));
    select(".thumbs button.on").scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
    if (select("#pairView")) {
      select("#pairView").onclick = showAlignment;
    }
    if (select("#match")) {
      select("#match").onclick = () => {
        closeDialog();
        visitView(
          {
            4: 6,
            6: 9,
            7: 10,
          }[photoIndex] ?? photo.view,
        );
      };
    }
  }
  const surveyLink =
    '<a target="_blank" rel="noopener" href="https://doi.org/10.31219/osf.io/2cp3z_v1">徐小刚《中国古代建筑模数－福州华林寺大殿》↗</a>';
  const planLink =
    '<a target="_blank" rel="noopener" href="https://www.fzcuo.com/uploads/201502/142413314312IqXfq9.jpg">1986 年大殿平面设计图 ↗</a>';
  function showDrawings(tab = 0) {
    openDialog("图纸对照");
    modalBody.innerHTML = `<div id="tabs">${["柱网叠合", "测绘数据", "构造图", "资料来源"].map((t, n) => `<button class="${tab === n ? "on" : ""}">${t}</button>`).join("")}</div><div id="doc"></div>`;
    selectAll("#tabs button").forEach((t, n) => (t.onclick = () => showDrawings(n)));
    const sheet = select("#doc");
    if (tab === 0) {
      sheet.innerHTML = `<div class="sheet"><div class="drawing" id="sheet">${drawPlan()}</div>
  <aside><h3>十八根柱子的位置</h3>
  <p class="sub">黑线按 1986 年修缮设计图重绘，朱红标出模型的柱心。两图按殿身中心和朝向对齐，未放大偏差。</p>
  <label style="width:100%;display:block">模型叠合透明度　<span id="alpha">100%</span><input style="display:block;margin:7px 0 0" type="range" min="0" max="100" value="100" id="opacity"></label>
  <p class="sub">模型采用 1980 年实测柱网。通面阔比设计图宽 30 毫米，通进深短 20 毫米。点图可放大。</p>
  <button class="solid" id="dataLink">比较三次测绘 →</button>
  <p class="credit">${planLink}<br>原图需联网查看。</p></aside></div>`;
      select("#opacity").oninput = (t) => {
        select("#planOverlay").style.opacity = t.target.value / 100;
        select("#alpha").textContent = t.target.value + "%";
      };
      select("#dataLink").onclick = () => showDrawings(1);
      select("#sheet svg").onclick = () => openZoom(select("#sheet svg"));
    } else if (tab === 1) {
      const t = [
        ["通面阔", 15870, 15840, 15831],
        ["明间面阔", 6510, 6520, 6521],
        ["次间面阔", 4680, 4660, 4655],
        ["通进深", 14680, 14700, 14612],
        ["中间两进 · 每间", 3500, 3500, 3456],
        ["前后两进 · 每间", 3840, 3850, 3850],
      ];
      const n = [
        ["檐平柱顶", 4780],
        ["内柱顶", 7200],
        ["撩檐枋上皮", 7430],
        ["下平槫上皮", 9200],
        ["中平槫上皮", 10120],
        ["上平槫上皮", 11e3],
        ["脊槫上皮", 11940],
        ["铺作外跳", 2080],
        ["正脊长", 10910],
      ];
      sheet.innerHTML = `<div id="compare"><h3>柱网尺寸　<span class="sub">毫米</span></h3><table><thead><tr><th>测项</th><th>1980 清测</th><th>1986 文测</th><th>2007 补测</th><th>模型取值</th></tr></thead>
  <tbody>${t.map(([s, r, a, o]) => `<tr><td>${s}</td><td>${r}</td><td>${a}</td><td>${o}</td><td>${r}</td></tr>`).join("")}</tbody></table>
  <p class="sub">据徐小刚表 1 原始数据。清华大学 1980 年实测、1986 年大修前测绘、清华大学 2007 年激光与手工补测的结果略有差异。各列按文献原数列示，分段之和与总数可能相差 1 毫米。</p>
  <h3>木构标高与长度　<span class="sub">毫米</span></h3>
  <table><thead><tr><th>测项</th><th>资料原始数</th><th>模型取值</th></tr></thead>
  <tbody>${n.map(([s, r]) => `<tr><td>${s}</td><td>${r}</td><td>${r}</td></tr>`).join("")}</tbody></table>
  <p class="sub">据徐小刚表 8、12。标高以殿内地坪为零，槫上皮取中线位置。模型取值是建模控制尺寸，局部卷杀、起翘和瓦面厚度另行推拟。台基按 1986 年设计图取 22.84 × 21.70 米，踏道外宽 6.95 米。</p></div>`;
    } else if (tab === 2) {
      const t = function (n) {
        const s = figs[n];
        selectAll(".figbar button").forEach((r, a) => r.classList.toggle("on", n === a));
        select("#fig").innerHTML = `<img alt="${s.label}" src="${s.src}">`;
        select("#fig img").onclick = (r) => openZoom(r.target);
        select(".caption").innerHTML =
          `<b>${s.label}</b>　·　徐小刚绘，CC0。点击放大。<br>作者依据测绘资料绘制的模数分析图，图中小寸是拟合单位。模型采用表列原始毫米值。${isReady() ? '<button class="smallAction" id="seeCut">查看模型剖面 →</button>' : ""}`;
        if (select("#seeCut")) {
          select("#seeCut").onclick = () => {
            closeDialog();
            visitSection();
          };
        }
      };
      sheet.innerHTML = `<div class="figbar">${figs.map((n) => `<button>${n.name}</button>`).join("")}</div><div id="fig" class="drawing"></div><p class="sub caption"></p>`;
      selectAll(".figbar button").forEach((n, s) => (n.onclick = () => t(s)));
      t(0);
    } else
      sheet.innerHTML = `<div class="article"><h3>尺寸依据</h3>
  <p>${surveyLink}（2025，预印本）。表 1 汇录三次测绘，表 3、4、6、6-1、8、9、11、12 用于柱础、梭柱、层高和出跳。所附六幅构造图来自该文，保留作者署名，依 <a target="_blank" rel="noopener" href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a> 使用。</p>
  <p>该文所引测绘研究包括王贵祥《福州华林寺大殿》及孙闯、刘畅、王雪莹《福州华林寺大殿大木结构实测数据解读》。建模时依据公开汇表，未取得原始点云或成套实测底图。</p>
  <h3>修缮与现状</h3><p>文化部文物保护科学技术研究所，${planLink}，1986 年 12 月，原比例 1∶100。叠图按其标注重绘，省略局部铺地与构造符号。参见<a href="https://www.fzcuo.com/index.php?doc-view-366.html" target="_blank" rel="noopener">福州老建筑百科 ↗</a>。</p>
  <p>横架比例参考王贵祥<a target="_blank" rel="noopener" href="https://m.thepaper.cn/newsDetail_forward_11031600">文中图 4 ↗</a>。檐下、门窗及脊饰参看实景图册与无用研究社<a href="https://m.thepaper.cn/newsDetail_forward_25630913" target="_blank" rel="noopener">《华林寺 · 闽都巨构》↗</a>。</p>
  <p>檐线参照 ScareCriterion12 拍摄的 <a target="_blank" rel="noopener" href="${photos[0].url}">2026 年南立面 ↗</a> 与 <a target="_blank" rel="noopener" href="https://commons.wikimedia.org/wiki/File:%E7%A6%8F%E5%B7%9E%E5%8D%8E%E6%9E%97%E5%AF%BA%E5%A4%A7%E6%AE%BF%E5%A4%96%E9%83%A82018%EF%BC%881%EF%BC%89.jpg">2018 年外观 ↗</a>。两图中檐角相对檐心的升幅约占全檐宽的 2.9%。叠合采用前一张照片，投影相机由柱网、台明与屋脊位置拟合。局部照片透视偏差仍然存在。</p>
  <p class="sub">带 ↗ 的文献链接用于联网查阅原始出处。</p></div>`;
  }
  function showAbout() {
    openDialog("图录说明", true);
    modalBody.innerHTML = `<div class="article"><h3>福州屏山南麓的木构大殿</h3>
 <p>华林寺大殿始建于吴越时期的乾德二年（964），20 世纪 80 年代落架迁建。现存大殿坐北朝南，面阔三间，进深四间，前一间为廊。由南向北看，四根檐柱后是三道门，四根高内柱撑起井字形梁架。</p>
 <h3>怎样看这座大殿</h3><p>拖动旋转，滚轮缩放，按住右键平移。触屏可单指旋转、两指缩放或平移。用底部六个视角切换观察位置。点叠层图标，可以隐藏瓦顶、单看某层或拖动分解滑块。勾选山面剖切，沿面阔移动剖面。定位图标显示构件说明，环形箭头恢复全景。</p>
 <h3>第六版的脊兽与滴水</h3><p>打开「屋顶」中的「垂脊兽」「戗脊兽」或「滴水」。短脸垂脊兽的鼻翼、眉眼与颊纹、长嘴戗脊兽的卷鬃与唇边，以及滴水上的两道斜纹和圆瓣，都有专用底色与法线贴图。形制和细部据无用研究社《华林寺 · 闽都巨构》的 <a href="https://imagepphcloud.thepaper.cn/pph/image/282/213/473.jpg" target="_blank" rel="noopener">脊兽 ↗</a>、<a href="https://imagepphcloud.thepaper.cn/pph/image/282/213/475.jpg" target="_blank" rel="noopener">戗兽 ↗</a> 和檐角照片推拟。法线贴图只改变表面光影，印纹的深度与数量未经实测。</p>
 <h3>套兽与风铎</h3><p>选「屋顶 → 套兽与风铎」查看东南檐角，也可单看套兽或风铎。套兽的眉弓、眼眶和颊纹由灰陶底色与法线贴图表现，张开的上下颌与牙齿保留立体轮廓。六面风铎的拱口下方可见铃舌与镂孔风叶。纹样、铜锈及尺寸参照无用研究社的 <a href="https://imagepphcloud.thepaper.cn/pph/image/282/213/481.jpg" target="_blank" rel="noopener">风铎、套兽实景照片 ↗</a> 推拟。</p>
 <h3>瓦当与瓦垄</h3><p>打开「屋顶 → 瓦当」。圆形勾头与弧形滴水保留了真实厚度，莲瓣的颜色和起伏由贴图表现。瓦垄沿屋面转折，筒瓦的搭接缝随光线显现。纹样根据照片推拟。切换素模后可观察简化的网格轮廓。</p>
 <h3>门扇与廊下彩绘</h3><p>在「正面」中选「格扇」，沿透空格心向下看，可以找到铜环和裙板。选「北门」可对照闭合板门上的门钉与环座。选「廊下仰视」可见梁底的褪金边饰。纹样间距和漆色按照片推拟，题记文字尚未核实，暂留空。</p>
 <h3>门额与横枋的浅雕</h3><p>在「正面」选「门额纹」，可近看四瓣纹的内凹转角。在「斗栱」选「横枋纹」，沿承托处向上看，可见一排扁圆纹。刻槽和磨损参照实拍推拟，随日照角度呈现明暗变化。切换到素模可看木构轮廓。</p>
 <h3>木构的材质与日光</h3><p>外柱的旧漆、檐下梁栱的朱色和灰瓦的斑驳，分别参考晴天和阴天照片制作。漆层剥蚀与瓦面色差由程序生成，分布为推拟。打开「日照」可切换晴日、薄云和阴天。进入殿内后，画面会适应室内亮度。实景叠合采用固定光线与相机，便于复核。点「正面」中的「廊柱与门扇」可近看柱身的风化与漆层。</p>
 <h3>檐线与梁架</h3><p>参照测绘记录，沿各槫缝分段排椽。照片中的檐角升幅约为整条檐宽的 2.9%，在模型中约为 0.71 米。打开「实景叠合」，可在南立面上拖动分界线，对照檐角与柱头。选「斗栱」或「殿内」，再选局部视角，查看补间铺作、角梁、月梁与驼峰。</p>
 <h3>模型范围</h3><p>本图录以迁建后的大殿为对象。主体尺寸参照 1980 年实测记录，台基参照 1986 年设计图。瓦件、脊饰、隐蔽连接、外檐角部、门窗和材质按影像或构造关系推拟。未建寺院附属建筑、现代支护及展陈设施。用于建筑学习与展示，不作为施工或修缮依据。</p>
 <p>制作方式参考 <a target="_blank" rel="noopener" href="https://github.com/yoobright/fuguang">yoobright / fuguang ↗</a> 的交互图录。模型在 Blender 中独立生成，由 Three.js 显示。图册与构造图按需载入。</p>
 <button class="solid" id="sourceLink">查看测绘资料 →</button></div>`;
    select("#sourceLink").onclick = () => showDrawings(3);
  }
  select("#alignment").onclick = showAlignment;
  select("#draw").onclick = () => showDrawings();
  select("#photos").onclick = () => showPhoto(photoIndex);
  select("#about").onclick = showAbout;
  modal.addEventListener("keydown", (i) => {
    if (select("#photo") && select("#zoom").hidden && ["ArrowLeft", "ArrowRight"].includes(i.key)) {
      showPhoto(photoIndex + (i.key === "ArrowLeft" ? -1 : 1));
    }
  });
  return {
    showAlignment,
    closeDialog,
  };
}
