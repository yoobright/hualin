import {
  gunzipSync,
  Plane,
  Vector3,
  Vector4,
  MathUtils,
  Color,
  Mesh,
  PlaneGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  Spherical,
  WebGLRenderer,
  PCFShadowMap,
  Scene,
  PerspectiveCamera,
  OrbitControls,
  GLTFLoader,
  MeshoptDecoder,
  MeshStandardMaterial,
  DoubleSide,
  HemisphereLight,
  DirectionalLight,
  ShadowMaterial,
  Vector2,
} from "./vendor.js";
import { select, selectAll, initToolbar, icon, drawBackground } from "./ui.js";
import { registerDetail, updateDetails } from "./detail.js";
import { woodFinish } from "./finishes.js";
import { initDialogs } from "./dialogs.js";

async function loadModel() {
  const response = await fetch("assets/hualin.glb.gz", { priority: "high" });
  if (!response.ok) throw new Error("模型下载失败 " + response.status);

  // Sniff the response rather than relying on the file suffix. Some hosts
  // serve the gzip bytes, others set Content-Encoding and the browser unpacks.
  if (response.body && typeof DecompressionStream === "function") {
    const [probe, data] = response.body.tee();
    const reader = probe.getReader();
    const { value } = await reader.read();
    reader.cancel();
    if (value?.length >= 2) {
      const zipped = value[0] === 0x1f && value[1] === 0x8b;
      const stream = zipped ? data.pipeThrough(new DecompressionStream("gzip")) : data;
      return new Response(stream).arrayBuffer();
    }
    return unpack(await new Response(data).arrayBuffer());
  }
  return unpack(await response.arrayBuffer());
}

function unpack(buffer) {
  const bytes = new Uint8Array(buffer);
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes).buffer : buffer;
}

initToolbar();
drawBackground();

let renderer;
let controls;
let scene;
let camera;
let sun;
let skyLight;
let fillLight;
let contactShadow;
let shadowPlane;
let hall;
let clayMaterial;
let baseMaterial;
let transition;
let needsRender = true;
let needsShadows = true;
let viewIndex = 0;
let explode = 0;
let clayMode = false;
let rotating = false;
let ready = false;
let openPanel = "";
let inside = false;
let sectionEnabled = false;
let sectionOffset = 3.62;
const sectionPlane = new Plane(new Vector3(-1, 0, 0), 3.62);

function setSection(enabled, focusSection = true) {
  sectionEnabled = enabled;
  sectionPlane.constant = sectionOffset;
  if (ready) {
    updateCourtLight();
    for (let t = 2; t <= 8; t++)
      layers[t].traverse((n) => {
        if (n.isMesh) {
          const s = n.userData.orig;
          s.clippingPlanes = enabled ? [sectionPlane] : null;
          s.clipShadows = enabled;
          s.needsUpdate = true;
        }
      });
    clayMaterial.clippingPlanes = enabled ? [sectionPlane] : null;
    clayMaterial.clipShadows = enabled;
    clayMaterial.needsUpdate = true;
    if (enabled && focusSection) {
      visibleLayers.fill(true);
      explode = 0;
      updateLayers();
      setView(2);
    }
    invalidate(true);
  }
}
// 方位角、高度角、直射光百分比、云量百分比

function defaultSun() {
  return [-47, 37, 100, 0];
}
let sunSettings = defaultSun();
const layerOffsets = [0, 0, 0, 0, 2.5, 3.45, 5.6, 8.6, 10.5];
const layerNames = [
  "",
  "台明与踏道",
  "梭柱与阑额",
  "门窗与板壁",
  "外檐铺作",
  "内槽梁架",
  "槫、椽与角梁",
  "望板与瓦作",
  "脊饰与鸱尾",
];
const layers = Array(9);
const visibleLayers = Array(9).fill(true);
const worldPoint = (i, e, t) => new Vector3(i, t, -e);

function invalidate(shadows = false) {
  needsRender = true;
  if (shadows) {
    needsShadows = true;
  }
}
const courtLight = {
  value: new Vector4(0, 1, 1, 0),
};

function updateCourtLight() {
  courtLight.value.y =
    sectionEnabled || !visibleLayers[3] || !visibleLayers[7] ? 0 : Math.max(0, 1 - 5 * explode);
}

function updateExposure() {
  const i = camera.position;
  const e = Math.min(7.5 - Math.abs(i.x), i.z + 7.2, 3.65 - i.z, 11.7 - i.y);
  courtLight.value.x = inside ? 1 : MathUtils.smoothstep(e, -0.22, 1.25);
}

function applyDaylightShader(material) {
  if (!material.userData.hualin) {
    material.userData.hualin = true;
    const finish = woodFinish(material.name);
    if (material.name.startsWith("carved-")) material.defines.HUALIN_CARVED = 1;
    if (material.name === "bracket-end") material.defines.HUALIN_BRACKET_END = 1;
    if (material.name === "door-bronze") material.defines.HUALIN_DOOR_BRONZE = 1;
    material.onBeforeCompile = (e) => {
      e.uniforms.courtLight = courtLight;
      e.vertexShader =
        `varying vec3 hallPos;
` +
        e.vertexShader.replace(
          "#include <worldpos_vertex>",
          `#include <worldpos_vertex>
 hallPos=(modelMatrix*vec4(transformed,1.)).xyz;`,
        );
      e.fragmentShader =
        `varying vec3 hallPos;
uniform vec4 courtLight;
` +
        e.fragmentShader
          .replace("#include <map_fragment>", "#include <map_fragment>\n" + finish)
          .replace(
            "#include <roughnessmap_fragment>",
            `
   #include <roughnessmap_fragment>
   // Worn coatings scatter more than deep pigment.
   roughnessFactor=clamp(roughnessFactor+0.105*(diffuseColor.g-.19),.34,.96);`,
          )
          .replace(
            "#include <lights_fragment_maps>",
            `#include <lights_fragment_maps>
   #if defined(HUALIN_BRACKET_END) && NUM_HEMI_LIGHTS > 0 && !defined(USE_ENVMAP)
     // The eave cuts off high sky. Reflect the open strip above the horizon
     // through the same rough, nonmetallic finish that receives direct sun.
     vec3 ray = reflect(-geometryViewDir, geometryNormal);
     float elevation = dot(ray, hemisphereLights[0].direction);
     float sky = 1. - smoothstep(0., .75, abs(elevation - .16));
     radiance += hemisphereLights[0].skyColor * sky * .5;
   #elif defined(HUALIN_DOOR_BRONZE) && NUM_HEMI_LIGHTS > 0 && !defined(USE_ENVMAP)
     vec3 ray = reflect(-geometryViewDir, geometryNormal);
     float sky = smoothstep(-.18, .65, dot(ray, hemisphereLights[0].direction));
     radiance += hemisphereLights[0].skyColor * (.06 + .52 * sky);
   #endif`,
          )
          .replace(
            "#include <opaque_fragment>",
            `
   // Fade indirect illumination behind the three openings. Interior views
   // adapt to the darker room, keeping the entrance brighter than its rear.
   vec3 h=hallPos;
   float r=max(abs(h.x)-.595,abs(h.z));
   float under=1.-smoothstep(12.35,12.98,h.y+.47*r);
   vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
   vec3 samplePos=h+.245*nWorld;
   float chamber=(1.-smoothstep(7.62,7.96,abs(samplePos.x)))
                  *smoothstep(-7.53,-7.17,samplePos.z)*(1.-smoothstep(3.16,3.79,samplePos.z))*under;
   float inDoor=smoothstep(-5.8,4.,h.z);
   float bay=min(abs(h.x),abs(abs(h.x)-5.60));
   float ang=1.-smoothstep(1.1,2.55,bay);
   float shaft=smoothstep(1.0,3.55,h.z)*ang;
   float adapted=courtLight.x;
   vec3 dim=mix(vec3(.08,.088,.096),vec3(.24,.26,.27),inDoor*inDoor);
   dim+=vec3(.135,.120,.102)*shaft;
   // Daylight reflected by the grey paving passes through the three open bays.
   float entry=smoothstep(.15,2.15,h.z)*(1.-smoothstep(4.1,5.2,h.y))*ang;
   dim+=vec3(1.22,1.08,.98)*entry;
   vec3 bounce=mix(vec3(.54,.58,.65),vec3(2.68,2.34,2.04),inDoor);
   // Low warm bounce on the underside of the beams near the front doors.
   bounce+=vec3(.54,.39,.31)*shaft;
   vec3 indirect=mix(dim,bounce,adapted);
   float weight=chamber*courtLight.y;
   vec3 totalSun=reflectedLight.directDiffuse+reflectedLight.directSpecular;
   vec3 reflected=outgoingLight-totalSun;
   outgoingLight=totalSun*mix(1.,.18+.87*adapted,weight)+reflected*mix(vec3(1.),indirect,weight);
   // Reflected daylight reaches the exposed row of pillars and the doors
   // beyond it. Above the lintel the deep eave screens most of the sky.
   float porch=smoothstep(3.23,3.62,samplePos.z)*(1.-smoothstep(7.83,8.85,h.z))
               *smoothstep(.75,1.33,h.y)*(1.-smoothstep(5.43,5.97,h.y));
   float openFace=porch*(1.-weight)*(.7+.30*max(0.,nWorld.z));
   vec3 court=mix(vec3(1.31,1.42,1.37),vec3(.085,.18,.22),smoothstep(4.3,7.23,h.z));
   outgoingLight+=reflected*court*openFace;
   float deep=under*smoothstep(5.36,6.2,h.y)*(1.-smoothstep(8.8,10.7,r))
            *smoothstep(4.4,7.0,r)*(1.-weight)*courtLight.y;
   outgoingLight*=mix(vec3(1.),vec3(.69,.87,.975),deep*(1.-.32*adapted));
   #ifdef HUALIN_CARVED
     // In the shade the open court still provides raking light on the bevel.
     vec3 rake = vec3(0.,1.,0.);
     #if NUM_DIR_LIGHTS > 0
       vec3 sunDir = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
       rake += sunDir * (.86 - .67 * courtLight.w);
     #endif
     vec3 planeNormal = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
     vec3 bevel = nWorld - planeNormal * dot(nWorld,planeNormal);
     float slope = dot(bevel,normalize(rake));
     outgoingLight *= 1. + clamp(slope * 1.18, -.47, .88);
   #endif
   // A weak blue cast in deep, indirect shadow. Keep the thin gold and
   // painted edges visible where they reflect daylight.
   outgoingLight+=vec3(.0020,.0028,.0040)*courtLight.z*(.42+.58*under);
   // Roll off only the highlights, keeping mid-tones in scene-linear space.
   vec3 high=max(outgoingLight-vec3(.66),vec3(0.));
   outgoingLight=min(outgoingLight,vec3(.66))+high/(1.+high*2.88);
   #include <opaque_fragment>`,
          );
    };
    const finishKey = material.name.replace(/^porch-board-.+$/, "porch-board").replace(/^carved-.+$/, "carved");
    material.customProgramCacheKey = () => (finish ? "hall-" + finishKey : "hall-daylight-4");
  }
}

function updateSun() {
  if (!sun) return;
  let [azimuth, elevation, intensity, cloudCover = 0] = sunSettings;
  const yaw = (azimuth * Math.PI) / 180;
  const pitch = (elevation * Math.PI) / 180;
  const warmth = 1 - MathUtils.smoothstep(elevation, 6, 35);
  const clouds = cloudCover / 100;
  sun.position.set(
    Math.sin(yaw) * Math.cos(pitch) * 43,
    Math.sin(pitch) * 43 + 5,
    Math.cos(yaw) * Math.cos(pitch) * 43,
  );
  sun.color.set(16773340).lerp(new Color(16757098), warmth).lerp(new Color(16775663), clouds);
  sun.intensity = (((2.97 - 0.47 * warmth) * intensity) / 100) * (1 - 0.95 * clouds);
  sun.shadow.radius =
    innerWidth < 720 ? 1.05 + clouds * 1.02 : innerWidth < 1440 ? 1.2 + 1.14 * clouds : 1.65 + 1.64 * clouds;
  skyLight.color.set(14674687).lerp(new Color(15922943), clouds);
  skyLight.groundColor.set(16771540).lerp(new Color(14541806), clouds * 0.68);
  skyLight.intensity = (2.02 - 0.39 * warmth) * (1 + clouds * 0.51);
  fillLight.color.set(15791615).lerp(new Color(16769474), warmth);
  fillLight.intensity = (0.61 - 0.18 * clouds) * (1 - 0.24 * warmth);
  shadowPlane.material.opacity = intensity * 0.00189 * (1 - 0.89 * clouds);
  courtLight.value.z = 1 + 0.45 * clouds;
  courtLight.value.w = clouds;
  updateCourtLight();
  updateExposure();
  document.body.dataset.sky =
    clouds > 0.8 ? "cloudy" : clouds > 0.1 ? "veil" : warmth > 0.5 ? "warm" : "clear";
  invalidate(true);
}

function addContactShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 768;
  const context = canvas.getContext("2d");
  context.translate(384, 384);
  context.scale(768 / 43, 768 / 43);
  for (let [n, s] of [
    [48, 0.36],
    [17, 0.52],
    [6, 0.74],
  ]) {
    context.filter = `blur(${n}px)`;
    context.fillStyle = `rgba(64,48,34,${s})`;
    context.fillRect(-11.35, -10.78, 22.7, 21.56);
    context.fillRect(-3.4, 10.36, 6.8, 2.49);
  }
  const shadow = new Mesh(
    new PlaneGeometry(43, 43),
    new MeshBasicMaterial({
      map: new CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.558;
  shadow.renderOrder = 1;
  scene.add(shadow);
  return shadow;
}
const isInteriorView = (i) => [5, 9, 10].includes(i);
const facadeDetails = [
  { index: 12, label: "廊柱与门扇", hash: "porch", layers: [2, 3] },
  { index: 20, label: "格扇", hash: "lattice", layers: [3] },
  { index: 23, label: "门额纹", hash: "lintel", layers: [3] },
  { index: 21, label: "廊下仰视", hash: "soffit", layers: [3, 4, 5] },
  { index: 22, label: "北门", hash: "north", layers: [2, 3] },
];
// 屋顶特写按菜单顺序排列。构件分层后，切换特写只恢复目标所需的层。
const roofDetails = [
  { index: 11, label: "檐角", hash: "tiles", layers: [6] },
  { index: 13, label: "瓦当", hash: "lotus", layers: [7] },
  { index: 18, label: "滴水", hash: "drip", layers: [7] },
  { index: 17, label: "垂脊兽", hash: "guard", layers: [7, 8] },
  { index: 19, label: "戗脊兽", hash: "hip", layers: [7, 8] },
  { index: 16, label: "套兽与风铎", hash: "eaves", layers: [6] },
  { index: 14, label: "套兽", hash: "beast", layers: [6] },
  { index: 15, label: "风铎", hash: "bell", layers: [6] },
];
const railDetail = { index: 24, label: "横枋纹", hash: "rail", layers: [4] };
const detailViews = [...facadeDetails, ...roofDetails, railDetail];

function primaryView(index) {
  if (facadeDetails.some((view) => view.index === index)) return 1;
  if (roofDetails.some((view) => view.index === index)) return 3;
  if ([4, 6, 7, 8, railDetail.index].includes(index)) return 4;
  return isInteriorView(index) ? 5 : index;
}

function updateViewOptions(index) {
  const options = {
    1: [[1, "南立面"], ...facadeDetails.map(({ index, label }) => [index, label])],
    3: [[3, "俯瞰"], ...roofDetails.map(({ index, label }) => [index, label])],
    4: [
      [4, "柱头"],
      [8, "补间"],
      [railDetail.index, railDetail.label],
      [6, "西南角"],
      [7, "东南角"],
    ],
    5: [
      [5, "仰看梁架"],
      [9, "明间横架"],
      [10, "月梁与驼峰"],
    ],
  }[primaryView(index)];
  const container = select("#angles");
  container.hidden = !options;
  if (!options) {
    container.replaceChildren();
    return;
  }
  container.innerHTML = options
    .map(
      ([n, s]) =>
        '<button data-view="' + n + '" class="' + (index === n ? "on" : "") + '">' + s + "</button>",
    )
    .join("");
  selectAll("#angles button").forEach(
    (n) =>
      (n.onclick = () => {
        closePanel();
        setView(+n.dataset.view);
      }),
  );
}

function cameraPreset(index) {
  const width = innerWidth;
  const height = innerHeight;
  const aspect = width / height;
  const settings = [
    [worldPoint(width < 595 ? 0.63 : 1.15, 0, 4.15), -27, 9, 29.7, width < 595 ? 36 : 41.6],
    [worldPoint(0, 0, 5.67), 0, 1.6, 25.5, width < 595 ? 31 : 35.8],
    [worldPoint(0, 0, 5.35), 90, 4, 26, width < 595 ? 31 : 35.8],
    [worldPoint(0.86, 0, 1.45), -30, 37, 40, width < 595 ? 38 : 42.6],
    [worldPoint(-3.23, -8.74, 6.8), -27, -18, 4.65, 7.6],
    [worldPoint(0, 2.45, 9.62), -11, -61, 6.2, 8.8],
    [worldPoint(-9.12, -8.56, 6.83), -46, -32, 6.42, 7.18],
    [worldPoint(9.12, -8.56, 6.83), 46, -32, 6.42, 7.18],
    [worldPoint(0.41, -8.27, 6.62), 9, -16, 5.85, 7.3],
    [worldPoint(-3.19, 0, 9.1), 90, -32, 8.2, 10.2],
    [worldPoint(-5.55, 3.5, 7.5), 18, -22, 4.36, 6],
    [worldPoint(-11.54, -11.53, 8.09), -4, -5, 2.83, 4.48],
    [worldPoint(-3.43, -6.96, 3.56), -25, -7, 7.65, 6.28],
    [worldPoint(-3.38651, -11.671, 7.603), -12, -4, 0.55, 0.57],
    [worldPoint(12.11, -11.73, 7.94), -32, -9, 0.81, 0.96],
    [worldPoint(11.345, -10.75, 7.585), -18, -16, 1, 0.57],
    [worldPoint(11.807, -11.262, 7.75), -14, -11, 1.6, 2.03],
    [worldPoint(5.455, -6.32, 10.318), 51, 17, 1.12, 1.14],
    [worldPoint(-3.2454, -11.659, 7.535), -7, 4, 0.425, 0.68],
    [worldPoint(6.825, -6.23, 10.375), -31, 10, 0.96, 1.16],
    [worldPoint(1.42, -2.52, 3.03), -48, -9, 3.94, 2.03],
    [worldPoint(-3.255, -5.48, 6.87), 180, -87, 4.2, 2.35],
    [worldPoint(0, 7.42, 2.8), -159, -10, 6.05, 4.55],
    [worldPoint(0, -3.65, 4.70), -28, -17, 0.92, 0.71],
    [worldPoint(2.17, -7.425, 6.58), 16, -23, 1.38, 1.83],
  ][index];
  let [target, yaw, pitch, frameHeight, frameWidth] = settings;
  const fov = [
    25, 19, 22, 26, 45, 76, 51, 51, 43, 62, 49, 41, 49, 34, 32, 29, 35, 29, 28, 28, 63, 61, 54, 30,
    aspect < 0.8 ? 37 : 15,
  ][index];
  const framing = Math.max(frameHeight, frameWidth / aspect) * (height < 580 && width > height ? 1.08 : 1);
  const distance =
    index === 5
      ? 8.13
      : index === 9
        ? 7.48
        : index === 10
          ? width < 595
            ? 6.48
            : 4.98
          : framing / 2 / Math.tan((fov * Math.PI) / 360);
  const azimuth = (yaw * Math.PI) / 180;
  const elevation = (pitch * Math.PI) / 180;
  if (index <= 3 && explode > 0) {
    target.y += explode * 4.85;
  }
  const offset = new Vector3(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  ).multiplyScalar(distance * (1 + (index <= 3 ? 0.48 * explode : 0)));
  if (primaryView(index) === 4 && explode) target.y += explode * layerOffsets[4];
  return {
    tar: target,
    vec: offset,
    fov: fov,
  };
}

function stopRotation() {
  rotating = false;
  select("#rotate").classList.remove("on");
  if (controls) {
    controls.autoRotate = false;
  }
}

function setView(index, instant = false) {
  if (!ready) return;
  if (index >= 4 && sectionEnabled) {
    setSection(false);
  }
  const detail = detailViews.find((view) => view.index === index);
  const collapse = explode > 0 && (detail || isInteriorView(index));
  if (collapse || detail?.layers.some((layer) => !visibleLayers[layer])) {
    if (collapse) explode = 0;
    for (const layer of detail?.layers ?? []) visibleLayers[layer] = true;
    updateLayers();
  }
  stopRotation();
  closeNote();
  viewIndex = index;
  inside = isInteriorView(index);
  updateSun();
  updateViewOptions(index);
  selectAll("nav button").forEach((a, o) => a.classList.toggle("on", o === primaryView(index)));
  const preset = cameraPreset(index);
  const start = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  const end = new Spherical().setFromVector3(preset.vec);
  const delta = Math.atan2(Math.sin(end.theta - start.theta), Math.cos(end.theta - start.theta));
  transition = {
    start: performance.now(),
    duration: instant || matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 820,
    tick(a) {
      const o = new Spherical(
        MathUtils.lerp(start.radius, end.radius, a),
        MathUtils.lerp(start.phi, end.phi, a),
        start.theta + delta * a,
      );
      controls.target.lerpVectors(this.t0, preset.tar, a);
      camera.position.setFromSpherical(o).add(controls.target);
      camera.fov = MathUtils.lerp(this.f0, preset.fov, a);
      camera.updateProjectionMatrix();
      controls.update();
      invalidate();
    },
    t0: controls.target.clone(),
    f0: camera.fov,
  };
  if (!transition.duration) {
    transition.tick(1);
    transition = null;
  }
}

function updateLayers() {
  if (ready) {
    for (let i = 1; i <= 8; i++) {
      layers[i].visible = visibleLayers[i];
      layers[i].position.y = explode * layerOffsets[i];
      layers[i].traverse((e) => {
        if (e.isMesh) {
          if (e.userData.orig.name === "porch-cartouche") e.visible = !clayMode;
          e.material = clayMode ? (i === 1 ? baseMaterial : clayMaterial) : e.userData.orig;
        }
      });
    }
    contactShadow.visible = visibleLayers[1];
    shadowPlane.visible = visibleLayers[1];
    updateCourtLight();
    invalidate(true);
  }
}

function resetView() {
  setSection(false);
  visibleLayers.fill(true);
  explode = 0;
  clayMode = false;
  sunSettings = defaultSun();
  updateLayers();
  closePanel();
  closeNote();
  select("#points").hidden = true;
  select("#pins").classList.remove("on");
  setView(0);
}

function resizeViewer() {
  drawBackground();
  if (renderer && camera) {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(renderer.userDataDPI());
    renderer.setSize(innerWidth, innerHeight, false);
    if (ready) {
      setView(viewIndex, true);
    }
    invalidate();
  }
}

function renderFrame(time) {
  requestAnimationFrame(renderFrame);
  if (!ready || document.hidden || select("#modal").open) return;
  if (transition) {
    const s = Math.min(1, (time - transition.start) / (transition.duration || 1));
    if (s > 0) {
      transition.tick(0.5 - 0.5 * Math.cos(s * Math.PI));
    }
    if (s >= 1) {
      transition = null;
    }
  } else if (rotating) {
    controls.update();
    invalidate();
  }
  if (!needsRender) return;
  needsRender = false;
  if (needsShadows) {
    renderer.shadowMap.needsUpdate = true;
    needsShadows = false;
  }
  updateExposure();
  renderer.render(scene, camera);
  if (!transition && !clayMode) updateDetails(camera, controls.target, invalidate);
  const azimuth = (controls.getAzimuthalAngle() * 180) / Math.PI;
  select("#needle").setAttribute("transform", `rotate(${azimuth} 34 34)`);
  const metersPerPixel = (2 * controls.getDistance() * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
  document.body.classList.toggle("zoomed", metersPerPixel * innerHeight < 18 || viewIndex >= 4);
  const scale =
    [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].filter((s) => s <= metersPerPixel * 97).pop() ||
    0.02;
  select("#ticks").style.width = scale / metersPerPixel + "px";
  select("#length").textContent = scale + " m";
  if (!select("#points").hidden) {
    positionAnnotations();
  }
}

async function initViewer() {
  renderer = new WebGLRenderer({
    canvas: select("#world"),
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = () =>
    Math.min(devicePixelRatio, innerWidth < 720 ? 1.65 : 1.85, Math.sqrt(34e5 / (innerWidth * innerHeight)));
  renderer.userDataDPI = pixelRatio;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  scene = new Scene();
  camera = new PerspectiveCamera(29, innerWidth / innerHeight, 0.06, 460);
  camera.position.set(-18, 12, 32);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 0.6;
  controls.maxDistance = 350;
  controls.maxPolarAngle = Math.PI - 0.025;
  controls.minPolarAngle = 0.04;
  controls.zoomSpeed = 0.91;
  controls.autoRotateSpeed = 0.69;
  controls.addEventListener("change", () => invalidate());
  controls.addEventListener("start", () => {
    stopRotation();
    transition = null;
  });
  const buffer = await loadModel();
  hall = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, "")).scene;
  scene.add(hall);
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  for (let n of hall.children) {
    const s = Number(n.name.slice(0, 2));
    if (s) {
      layers[s] = n;
      n.traverse((r) => {
        if (!r.isMesh) return;
        r.castShadow = true;
        r.receiveShadow = true;
        if (s === 1) {
          r.material = r.material.clone();
        }
        const a = r.material;
        r.userData.orig = a;
        for (const map of [a.map, a.normalMap, a.aoMap]) {
          if (map) map.anisotropy = anisotropy;
        }
        applyDaylightShader(a);
        registerDetail(r);
      });
    }
  }
  clayMaterial = new MeshStandardMaterial({
    color: 14206892,
    roughness: 0.9,
    side: DoubleSide,
    vertexColors: true,
  });
  baseMaterial = clayMaterial.clone();
  // Retain baked occlusion in the plain study model without the pigment tint.
  clayMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      "diffuseColor.rgb *= dot(vColor.rgb, vec3(.299, .587, .114));",
    );
  };
  skyLight = new HemisphereLight(16775921, 14797757, 1.8);
  scene.add(skyLight);
  fillLight = new DirectionalLight(15266559, 0.7);
  fillLight.position.set(2, -2, 10);
  scene.add(fillLight);
  sun = new DirectionalLight(16770245, 3.1);
  sun.target.position.set(0, 5, 0);
  scene.add(sun);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(innerWidth < 720 ? 1536 : innerWidth < 1440 ? 2048 : 3072);
  Object.assign(sun.shadow.camera, {
    left: -18.3,
    right: 18.3,
    top: 18.3,
    bottom: -18.3,
    near: 12,
    far: 76,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -87e-6;
  shadowPlane = new Mesh(
    new PlaneGeometry(34, 34),
    new ShadowMaterial({
      color: 5719857,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadowPlane.material.onBeforeCompile = (n) => {
    n.vertexShader =
      `varying vec2 xy;
` +
      n.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 xy=position.xy;`,
      );
    n.fragmentShader =
      `varying vec2 xy;
` +
      n.fragmentShader.replace(
        "#include <fog_fragment>",
        "gl_FragColor.a*=1.-smoothstep(10.,17.,max(abs(xy.x),abs(xy.y)));",
      );
  };
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.566;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);
  contactShadow = addContactShadow();
  ready = true;
  updateLayers();
  setView(0, true);
  if (location.hash && location.hash !== "#compare") {
    applyHash();
  }
  renderFrame(performance.now());
  select("#poster").hidden = true;
  select("#loading").hidden = true;
  document.body.dataset.ready = "true";
}
window.addEventListener("resize", resizeViewer);
const panel = select("#float");
const modal = select("#modal");
const closeButton = '<button aria-label="关闭面板" class="close">×</button>';

function closePanel() {
  panel.hidden = true;
  openPanel = "";
  select("#layers").classList.remove("on");
  select("#day").classList.remove("on");
}

function togglePanel(name) {
  if (openPanel === name) {
    closePanel();
    return;
  }
  closePanel();
  closeNote();
  openPanel = name;
  panel.hidden = false;
  panel.classList.toggle("solar", name === "day");
  select("#" + name).classList.add("on");
  panel.innerHTML = `<div class="row"><h3>${name === "day" ? "日照模拟" : "构件分层"}</h3>${closeButton}</div>`;
  if (name === "layers") {
    const toggleSection = function (n) {
      select("#cut").checked = n;
      select("#cutLine").hidden = !n;
      if (n) {
        select("#split").value = 0;
        select("#split").nextElementSibling.textContent = "0%";
      }
      setSection(n);
      syncLayers();
    };
    const syncLayers = function () {
      selectAll("[data-l]").forEach((n) => (n.checked = visibleLayers[+n.dataset.l]));
      updateLayers();
    };
    panel.innerHTML += `<div class="switch" id="looks"><button class="${clayMode ? "" : "on"}">原色</button><button class="${clayMode ? "on" : ""}">素模</button></div>
  <label class="adjust">分解<input id="split" type="range" min="0" max="100" step="1" value="${Math.round(explode * 100)}"><output>${Math.round(explode * 100)}%</output></label><hr>
  ${layerNames
    .map((n, s) =>
      s
        ? `<div class="linecheck"><label><input type="checkbox" data-l="${s}" ${visibleLayers[s] ? "checked" : ""}>${n}</label><button data-only="${s}">单看</button></div>`
        : "",
    )
    .reverse()
    .join("")}
  <hr><div class="linecheck"><label><input type="checkbox" id="cut" ${sectionEnabled ? "checked" : ""}>山面剖切</label><button id="cross">转到剖面</button></div>
 <label id="cutLine" ${sectionEnabled ? "" : "hidden"} class="adjust">剖位<input id="cutpos" type="range" min="-10.5" max="11.5" step=".01" value="${sectionOffset}"><output style="min-width:55px">${sectionOffset.toFixed(2)} m</output></label>
 <hr><div class="row" style="margin-bottom:0"><button id="bare">去屋顶</button><button class="smallAction" id="all">显示全部</button></div>`;
    select("#cut").onchange = (n) => toggleSection(n.target.checked);
    select("#cross").onclick = () => {
      toggleSection(true);
      closePanel();
    };
    select("#cutpos").oninput = (n) => {
      sectionPlane.constant = sectionOffset = +n.target.value;
      n.target.nextElementSibling.textContent = sectionOffset.toFixed(2) + " m";
      invalidate(true);
    };
    selectAll("[data-l]").forEach(
      (n) =>
        (n.onchange = () => {
          visibleLayers[+n.dataset.l] = n.checked;
          syncLayers();
        }),
    );
    selectAll("[data-only]").forEach(
      (n) =>
        (n.onclick = () => {
          visibleLayers.fill(false);
          visibleLayers[+n.dataset.only] = true;
          syncLayers();
          if (viewIndex > 3) {
            setView(0);
          }
        }),
    );
    select("#all").onclick = () => {
      visibleLayers.fill(true);
      toggleSection(false);
    };
    select("#bare").onclick = () => {
      toggleSection(false);
      visibleLayers.fill(true);
      visibleLayers[7] = visibleLayers[8] = false;
      syncLayers();
      setView(3);
    };
    selectAll("#looks button").forEach(
      (n, s) =>
        (n.onclick = () => {
          clayMode = !!s;
          selectAll("#looks button").forEach((r) => r.classList.toggle("on", r === n));
          updateLayers();
        }),
    );
    select("#split").oninput = (n) => {
      explode = n.target.value / 100;
      n.target.nextElementSibling.textContent = n.target.value + "%";
      if (viewIndex > 3) {
        viewIndex = 0;
      }
      updateLayers();
      setView(viewIndex, true);
    };
  } else {
    const setSun = function (s) {
      sunSettings = [...s];
      updateSun();
      selectAll("[data-sun]").forEach((r, a) => {
        r.value = sunSettings[a];
        r.nextElementSibling.textContent = r.value + (a === 2 ? "%" : "°");
      });
      select("#sunDisk").style.left = 50 + sunSettings[0] * 0.24 + "%";
      select("#sunDisk").style.bottom = 24 + sunSettings[1] * 0.73 + "%";
      selectAll("#weather button").forEach((r, a) => {
        r.classList.toggle("on", cloudLevels[a] === sunSettings[3]);
        r.setAttribute("aria-pressed", cloudLevels[a] === sunSettings[3]);
      });
      selectAll("#seasons button").forEach((r, a) =>
        r.classList.toggle("on", JSON.stringify(sunSettings.slice(0, 3)) === JSON.stringify(seasons[a])),
      );
    };
    panel.innerHTML += `<div id="sunMount"><i id="sunDisk"></i><svg viewBox="0 0 250 74" preserveAspectRatio="none"><path d="M0 45L31 31L78 54L141 27L188 47L228 33L250 48V74H0Z" fill="#bc865b" opacity=".48"/><path d="M0 51L33 42L71 57L128 45L163 62L209 43L250 51V74H0Z" fill="#8d664c" opacity=".61"/></svg></div>
  <div class="switch" id="weather"><button>晴日</button><button>薄云</button><button>阴天</button></div>
  <div class="switch" id="seasons"><button>晨光</button><button>正午</button><button>夕照</button></div>
  ${["方位", "高度", "直射光"].map((s, r) => `<label class="adjust">${s}<input data-sun="${r}" type="range" min="${[-180, 5, 0][r]}" max="${[180, 86, 180][r]}" value="${sunSettings[r]}"><output></output></label>`).join("")}
  <hr><p class="sub">正南为 0°，向东为正。云量改变直射光和天空散射光的比例。</p><button id="sunreset" class="smallAction">恢复初始日照</button>`;
    const seasons = [
      [69, 23, 113],
      [0, 73, 107],
      [-68, 15, 121],
    ];
    const cloudLevels = [0, 51, 100];
    selectAll("[data-sun]").forEach(
      (s, r) =>
        (s.oninput = () => {
          sunSettings[r] = +s.value;
          setSun(sunSettings);
        }),
    );
    selectAll("#seasons button").forEach(
      (s, r) => (s.onclick = () => setSun([...seasons[r], sunSettings[3]])),
    );
    selectAll("#weather button").forEach(
      (s, r) => (s.onclick = () => setSun([...sunSettings.slice(0, 3), cloudLevels[r]])),
    );
    select("#sunreset").onclick = () => setSun(defaultSun());
    setSun(sunSettings);
  }
  select("#float .close").onclick = closePanel;
}
const annotations = [
  ["鸱尾", 8, [-5.34, 0, 14.15], "位于正脊两端。灰塑轮廓向内回卷，鳞纹和兽面参考现状照片简化。", 3],
  [
    "筒板瓦",
    7,
    [2, -4.2, 10.82],
    "瓦垄沿屋坡伸向檐口，筒瓦下端为莲纹勾头，两旁是弧形滴水。数量、纹样与瓦件尺寸按照片推拟。",
    11,
  ],
  ["转角铺作", 4, [-8.85, -8.3, 6.61], "角柱上方同时向两面和斜向出挑，与角梁一起承托升起的檐角。", 6],
  ["补间铺作", 4, [1.085, -8.68, 6.74], "当心间两朵，两次间各一朵。前檐阑额上直接坐斗，未另设普拍枋。", 8],
  [
    "梭柱",
    2,
    [7.935, -7.34, 3.4],
    "柱身在下部约三分之一处最粗，向柱头和柱脚逐渐收细。四根内柱高于外檐柱。",
    12,
  ],
  [
    "台明",
    1,
    [-6, -10.8, 0.19],
    "底座平面尺寸取自 1986 年修缮设计图，宽 22.84 米、深 21.70 米。踏道与石块接缝按图和照片推拟。",
    1,
  ],
  [
    "月梁与驼峰",
    5,
    [-3.255, 0, 10.15],
    "月梁以曲线收杀梁端。梁背的驼峰承接上方铺作，逐级把荷载传向内柱。",
    10,
  ],
  [
    "垂脊兽",
    8,
    [5.455, -6.36, 10.46],
    "垂脊尽头的短脸兽。卷鼻、挑眉和颊侧卷纹通过底色和法线贴图表现。转动视角可见上下两排短齿。",
    17,
  ],
  [
    "弧口滴水",
    7,
    [-3.2454, -11.659, 7.52],
    "两枚圆瓦当之间的板瓦端部向下翻折。滴水的两道斜纹与下缘的小圆瓣沿弧面展开。",
    18,
  ],
  [
    "套兽与风铎",
    6,
    [12.05, -11.57, 7.77],
    "陶质套兽包住角梁的端头。风铎下悬镂孔的薄片，随风摆动时会带动铃舌。",
    16,
  ],
];
select("#points").innerHTML = annotations.map((i, e) => `<button data-n="${e}">${i[0]}</button>`).join("");

function positionAnnotations() {
  const i = [];
  selectAll("#points button").forEach((e, t) => {
    let [n, s, r] = annotations[t];
    const a = worldPoint(...r);
    a.y += explode * layerOffsets[s];
    a.project(camera);
    const o = (a.x + 1) * 0.5 * innerWidth;
    const c = (1 - a.y) * 0.5 * innerHeight;
    let l =
      visibleLayers[s] &&
      Math.abs(a.z) < 1 &&
      o > 42 &&
      o < innerWidth - 45 &&
      c > 86 &&
      c < innerHeight - 115;
    if (t === 6 && visibleLayers[7] && !sectionEnabled && viewIndex !== 5 && explode < 0.25) {
      l = false;
    }
    if ((isInteriorView(viewIndex) && t !== 6) || (sectionEnabled && s > 1 && r[0] > sectionOffset)) {
      l = false;
    }
    if (i.some(([u, h]) => Math.abs(o - u) < 91 && Math.abs(c - h) < 34)) {
      l = false;
    }
    e.hidden = !l;
    if (l) {
      i.push([o, c]);
      e.style.left = o + "px";
      e.style.top = c + "px";
    }
  });
}

function closeNote() {
  select("#note").hidden = true;
}
selectAll("#points button").forEach(
  (i, e) =>
    (i.onclick = () => {
      closePanel();
      let [t, n, s, r, a] = annotations[e];
      const o = select("#note");
      o.hidden = false;
      o.innerHTML = `<div class="row"><h3>${t}</h3>${closeButton}</div><p class="sub">${r}</p><button class="smallAction">查看相关视角　↗</button>`;
      select("#note .close").onclick = closeNote;
      select("#note .smallAction").onclick = () => {
        setView(a);
        select("#points").hidden = true;
        select("#pins").classList.remove("on");
      };
    }),
);
let frontImage;

function captureFront() {
  if (frontImage) return frontImage;
  const previous = {
    active: visibleLayers.slice(),
    explode: explode,
    clay: clayMode,
    solar: sunSettings,
    isInside: inside,
    section: sectionEnabled,
    pr: renderer.getPixelRatio(),
    size: renderer.getSize(new Vector2()),
  };
  const frontCamera = new PerspectiveCamera(49.2757867, 1280 / 863, 0.06, 215);
  frontCamera.position.copy(worldPoint(0.94297654, -35.49765086, 1.02039704));
  frontCamera.up.copy(worldPoint(0.00489402, -0.16604917, 0.98610533));
  frontCamera.lookAt(worldPoint(-0.14077809, 0, 7.00318544));
  try {
    if (sectionEnabled) {
      setSection(false, false);
    }
    visibleLayers.fill(true);
    explode = 0;
    clayMode = false;
    sunSettings = [-57, 35, 112, 0];
    inside = false;
    updateLayers();
    updateSun();
    courtLight.value.x = 0;
    renderer.setDrawingBufferSize(1280, 863, 1);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, frontCamera);
    frontImage = renderer.domElement.toDataURL("image/png");
  } finally {
    if (previous.section) {
      setSection(true, false);
    }
    previous.active.forEach((t, n) => (visibleLayers[n] = t));
    explode = previous.explode;
    clayMode = previous.clay;
    sunSettings = previous.solar;
    inside = previous.isInside;
    updateLayers();
    updateSun();
    renderer.setDrawingBufferSize(previous.size.x, previous.size.y, previous.pr);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  if (!transition && !clayMode) updateDetails(camera, controls.target, invalidate);
    invalidate();
  }
  return frontImage;
}
const { showAlignment, closeDialog } = initDialogs({
  isReady: () => ready,
  beforeOpen() {
    stopRotation();
    closePanel();
    closeNote();
  },
  invalidate,
  captureFront,
  visitView(index) {
    resetView();
    setView(index);
  },
  visitSection() {
    resetView();
    sectionOffset = 3.62;
    setSection(true);
  },
});
select("#home").onclick = resetView;
select("#layers").onclick = () => togglePanel("layers");
select("#day").onclick = () => togglePanel("day");
select("#pins").onclick = () => {
  closePanel();
  closeNote();
  select("#points").hidden = !select("#points").hidden;
  select("#pins").classList.toggle("on", !select("#points").hidden);
  invalidate();
};
select("#rotate").onclick = () => {
  if (controls) {
    closePanel();
    transition = null;
    rotating = !rotating;
    controls.autoRotate = rotating;
    select("#rotate").classList.toggle("on", rotating);
  }
};
selectAll("nav button").forEach(
  (i, e) =>
    (i.onclick = () => {
      closePanel();
      if (e >= 4 && visibleLayers.slice(1).some((t) => !t)) {
        visibleLayers.fill(true);
        updateLayers();
      }
      setView(e);
    }),
);
select("#world").addEventListener("pointerdown", () => {
  closePanel();
  closeNote();
});
if (!document.fullscreenEnabled) {
  select("#wide").hidden = true;
  select("#tools .sep").hidden = true;
}
select("#wide").onclick = async () => {
  try {
    document.fullscreenElement
      ? await document.exitFullscreen()
      : await document.documentElement.requestFullscreen();
  } catch {
    select("#wide").hidden = true;
  }
};
document.addEventListener("fullscreenchange", () => {
  select("#wide").innerHTML = icon(document.fullscreenElement ? "small" : "wide");
  select("#wide").title = document.fullscreenElement ? "退出全屏" : "全屏";
});
document.addEventListener("keydown", (i) => {
  if (!ready || modal.open) return;
  if (i.key === "Escape") {
    closePanel();
    closeNote();
    stopRotation();
  }
  if ("123456".includes(i.key) && i.key.length === 1 && i.target.tagName !== "INPUT") {
    setView(+i.key - 1);
  }
  if (i.key === "Home" && i.target.tagName !== "INPUT") {
    resetView();
  }
});

function applyHash() {
  if (!ready) return;
  const hash = location.hash.slice(1);
  if (hash === "compare") {
    showAlignment();
    return;
  }
  if (hash === "daylight") {
    if (modal.open) {
      closeDialog();
    }
    resetView();
    setView(0, true);
    togglePanel("day");
    return;
  }
  if (modal.open) {
    closeDialog();
  }
  const index = {
    roof: 3,
    brackets: 4,
    frame: 9,
    corner: 6,
    ...Object.fromEntries(detailViews.map(({ hash, index }) => [hash, index])),
    inside: 5,
    camel: 10,
    front: 1,
  }[hash];
  if (typeof index === "number") {
    resetView();
    setView(index, true);
  } else if (hash === "section") {
    resetView();
    setSection(true);
    setView(2, true);
  } else if (viewIndex !== 0 && !hash) {
    resetView();
  }
}
window.addEventListener("hashchange", applyHash);
initViewer()
  .then(() => {
    if (location.hash === "#compare") {
      applyHash();
    }
  })
  .catch((i) => {
    select("#alignment").hidden = true;
    console.error(i);
    select("#loading").hidden = true;
    select("#world").hidden = true;
    select("#stack").hidden = true;
    select("#orientation").hidden = true;
    select("nav").hidden = true;
    select("#day").hidden = true;
    select("#poster").hidden = false;
    select("#help").textContent = "三维显示不可用，请检查网络及 WebGL 2 支持。图纸与实景仍可浏览。";
    document.body.dataset.ready = "fallback";
  });
