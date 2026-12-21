import { Vector3 } from "./vendor.js";

// A single mesh may span opposite corners. Test the small local bounds from
// the GLB so looking at one eave doesn't fetch every ornament on the roof.
const point = new Vector3();
const pending = new Set();

export function registerDetail(mesh) {
  if (mesh.material.userData.detailMap) pending.add(mesh);
}

function isClose(mesh, camera, focusDepth) {
  const sx = camera.projectionMatrix.elements[0];
  const sy = camera.projectionMatrix.elements[5];
  // Require a view narrower than six metres vertically. Ignore groups
  // more than 1.5 m behind the point the camera is focused on.
  const limit = Math.min(3 * sy, focusDepth + 1.5);
  return mesh.material.userData.detailBounds.some(([x, y, z, radius]) => {
    point.set(x, y, z).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -point.z;
    return (
      depth + radius > 0 &&
      depth - radius < limit &&
      Math.abs(point.x) < depth / sx + radius &&
      Math.abs(point.y) < depth / sy + radius
    );
  });
}

async function readImage(name) {
  const image = new Image();
  image.decoding = "async";
  image.src = new URL(`../assets/detail/${name}.jpg`, import.meta.url);
  await image.decode();
  return image;
}

async function upgrade(material, invalidate) {
  const name = material.userData.detailMap;
  try {
    // Swap the pair together. If either file is unavailable the built-in
    // maps stay usable and there is no retry loop on the render path.
    const images = await Promise.all([readImage(name), readImage(name + "_n")]);
    [material.map, material.normalMap].forEach((texture, i) => {
      texture.dispose();
      texture.image.close?.();
      texture.image = images[i];
      texture.needsUpdate = true;
    });
    invalidate();
  } catch (error) {
    console.warn("高清贴图未能载入，保留模型内置贴图", name, error);
  }
}

export function updateDetails(camera, target, invalidate) {
  // From underneath the eaves, the roof deck hides the tile groups even
  // when their bounding spheres overlap a close-up of the timber below.
  if (!pending.size || (camera.position.y < 6.1 && target.y < 7.2)) return;
  const focusDepth = camera.position.distanceTo(target);
  for (const mesh of pending) {
    if (!mesh.parent.visible || !mesh.visible || !isClose(mesh, camera, focusDepth)) continue;
    pending.delete(mesh);
    upgrade(mesh.material, invalidate);
  }
}
