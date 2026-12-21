// UV0 carries the continuous grain. UV1 locates each incision on the rail.
// R holds ambient occlusion, G the abraded lip, B the recessed field.
const relief = `
  vec3 carving = texture2D(aoMap, vAoMapUv).rgb;
  float rub = max(0., carving.g - .018);
  vec3 grain = texture2D(map, vMapUv * vec2(2.3, 3.7)).rgb;
  float scuff = texture2D(map, vMapUv * vec2(6.3, 7.6)).r;
  diffuseColor.rgb *= vec3(1.23, 1.19, 1.14);
  diffuseColor.rgb += vec3(.28,.18,.11) * rub * (.25 + scuff * 3.4);
  diffuseColor.rgb *= 1. + (grain.r - .22) * (.82 + .6 * carving.b) + (scuff - .22) * .94;
`;

// The model supplies pigment and ageing for each component. These close-up
// details use its existing albedo and UVs, so they stay on the moving layers.
const ends = `
  // Vertex colours describe which parts of each curved tip retain red paint.
  float worn = smoothstep(.40, .75, vColor.g / max(.01, vColor.r));
  float grain = texture2D(map, vMapUv * 2.67).g;
  float fleck = smoothstep(.29, .42, grain);
  float fade = clamp(worn + (.24 - grain) * 1.4 + fleck * .3, 0., 1.);
  diffuseColor.rgb *= mix(vec3(1.16, .93, .93), vec3(1.44, 1.75, 1.5), fade);
`;

const columns = `
  // The pale islands of exposed ground are concentrated around the joints.
  float height = hallPos.y;
  float joint = 1. - smoothstep(.1, .72, min(abs(height - 5.16), abs(height - 1.1)));
  vec3 grain = texture2D(map, vMapUv * vec2(2.8, 3.7)).rgb;
  float loss = diffuseColor.g / max(.05, diffuseColor.r) + grain.g * .29;
  float wear = smoothstep(.51, .56, loss + .055 * joint);
  vec3 ground = vec3(.73, .53, .39) * (.73 + .5 * grain.r);
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.05, .88, .9), ground, .83 * wear);
`;

const fascia = `
  // The exposed lower lip is lighter than the sheltered top of the fascia.
  float exposure = smoothstep(.45, .94, vColor.r);
  vec3 weather = texture2D(map, vMapUv * vec2(1.8, 4.)).rgb;
  float loss = smoothstep(.465, .52, weather.r + .12 * (diffuseColor.r - .4));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.59, .34, .22), .58 * exposure * loss);
`;

const bronze = `
  // Preserve a muted patina without enlarging the mottling on the round studs.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .135, .09), .62);
`;

const boards = `
  // Board pitch from the model. Fade fine lines as they fall below pixel size.
  float board = (hallPos.x + 7.935) * (52. / 15.87);
  float edge = abs(fract(board + .5) - .5);
  float aa = fwidth(board);
  float seam = 1. - smoothstep(.006, .018 + aa, edge);
  diffuseColor.rgb *= 1. - .54 * seam * (1. - smoothstep(.02, .08, aa));

  // Fine crazing collects in streaks along the grain. Keep the grain continuous
  // through the worn areas and feather the cracks at distance.
  vec2 wood = vMapUv * vec2(.79, 4.5);
  vec3 patina = texture2D(map, wood).rgb;
  float strip = smoothstep(.95, 1.27, patina.r / max(.05, diffuseColor.r));
  vec2 cell = hallPos.xz * vec2(56., 34.);
  float pixel = length(fwidth(cell));
  if (pixel < 1.4 && strip > .01) {
    vec2 p = cell + patina.rg * 1.6;
    vec2 closest = vec2(5.);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 offset = vec2(float(x), float(y));
        vec3 seed = fract((floor(p) + offset).xyx * vec3(.1031, .1030, .0973));
        seed += dot(seed, seed.yzx + 33.33);
        vec2 point = fract((seed.xx + seed.yz) * seed.zy);
        vec2 d = offset + point - fract(p);
        float r = dot(d, d);
        closest = vec2(min(closest.x, r), min(closest.y, max(closest.x, r)));
      }
    }
    float crack = 1. - smoothstep(.016, .09 + .12 * pixel, closest.y - closest.x);
    float strength = strip * (1. - smoothstep(.32, 1.4, pixel));
    diffuseColor.rgb *= 1. + strength * (1.18 * crack - .26);
  }
`;

export function woodFinish(name) {
  if (name.startsWith("carved-")) return relief;
  if (name === "bracket-end") return ends;
  if (name === "column") return columns;
  if (name === "fascia") return fascia;
  if (name === "door-bronze") return bronze;
  if (name.startsWith("porch-board-")) return boards;
  return "";
}
