import * as THREE from 'three';

/* THE LIGHTING, IN ONE PLACE. Every default the viewer lights a model with --
   the tonemapper and its grade, the lights, the presets, Direction and
   Exposure -- lives here and nowhere else, so another page (the website's
   shop) can import this module and light a model exactly as Mobius does:

     import { installLook, createLighting } from './lighting.js';
     installLook(renderer);                    // tonemapper + colour management
     const lighting = createLighting(scene, renderer);
     lighting.use('studio');                   // or lighting.reset()

   Neutral and natural, and NEVER the accent: the accent is for the grid and
   the interface. The old lights took it, which turned the back of every model
   green. */

/* CLAYWELD'S LOOK. The game (Godot 4.4) draws with Filmic at white 2.0, then
   grades in sRGB with contrast 1.06 and saturation 1.10 (PostLook.cs,
   WorldSpec.cs). With a studio's light that chain alone read washed out next
   to the game, so contrast and saturation are tuned up from the game's, and
   the energies down, against an in-game frame of the same model (0.6.6): the
   madscience boots' lime measures (92,147,21) here and (89,162,26) in the
   game at 15:00, where 0.6.5's lighting gave a paler, brighter green. */
export const LOOK = {
  white: 2.0,
  contrast: 1.12,
  saturation: 1.4,
};

/* Godot multiplies a light's energy by pi and three does not, so every
   energy below is the game's figure times pi. */
const PI = Math.PI;
const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

/* The lights, in order: key (the game's sun colour), fill, back left, back
   right, a bounce from below. Then the sky/ground fill, the way the game's
   sky lights a model from every side. */
export const LIGHTS = [
  { name: 'key', color: srgb(1, .96, .88), position: [4, 6, 5] },
  { name: 'fill', color: srgb(.94, .96, 1), position: [-5, 2.5, 3] },
  { name: 'back left', color: srgb(1, 1, 1), position: [-3.5, 4, -5] },
  { name: 'back right', color: srgb(1, 1, 1), position: [5, 2.5, -4] },
  { name: 'under', color: srgb(1, .97, .92), position: [0, -6, 1.5] },
];
export const SKY = { color: srgb(.9, .92, .96), ground: srgb(.5, .48, .45) };

/* Each preset: the five lights' energies, the sky fill, how much the room's
   reflections add, and the Direction (radians) and Exposure it opens at. */
export const PRESETS = {
  studio: { label: 'Studio', lights: [1.0, .42, .48, .34, .1].map(e => e * PI), sky: .42 * PI, room: .3, direction: 0, exposure: 1 },
  soft: { label: 'Soft neutral', lights: [.7, .25, 1, 0, .4], sky: .9, room: 0, direction: 0, exposure: 1 },
  raking: { label: 'Raking light', lights: [3, 0, 1.4, 0, 0], sky: .05, room: 0, direction: 0, exposure: 1 },
};
export const DEFAULT_PRESET = 'studio';

let installed = false;
/* The tonemapper, in three's custom slot:
     exposure -> Godot's Filmic (Hable, exposure bias 2, white LOOK.white)
     -> sRGB -> contrast about 0.5 -> saturation about the channel mean
     -> back to linear, where three's output pass encodes it to sRGB again. */
export function installLook(renderer) {
  if (!installed) {
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    const from = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
    if (!chunk.includes(from)) throw new Error('three changed its custom tonemapping slot');
    THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(from, `vec3 godotFilmicCurve( vec3 x ) {
  const float A = 0.22 * 4.0; const float B = 0.30 * 2.0; const float C = 0.10;
  const float D = 0.20; const float E = 0.01; const float F = 0.30;
  return ( ( x * ( A * x + C * B ) + D * E ) / ( x * ( A * x + B ) + D * F ) ) - E / F;
}
vec3 lookToSrgb( vec3 c ) { c = clamp( c, 0.0, 1.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }
vec3 lookToLinear( vec3 c ) { c = clamp( c, 0.0, 1.0 ); return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) ); }
vec3 CustomToneMapping( vec3 color ) {
  color = max( color * toneMappingExposure, 0.0 );
  vec3 mapped = godotFilmicCurve( color ) / godotFilmicCurve( vec3( ${LOOK.white.toFixed(3)} ) );
  vec3 s = lookToSrgb( mapped );
  s = mix( vec3( 0.5 ), s, ${LOOK.contrast.toFixed(3)} );
  s = mix( vec3( dot( s, vec3( 1.0 / 3.0 ) ) ), s, ${LOOK.saturation.toFixed(3)} );
  return lookToLinear( s );
}`);
    installed = true;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.toneMappingExposure = PRESETS[DEFAULT_PRESET].exposure;
}

/* THE STUDIO ROOM: what a glossy surface reflects. Grey walls, white
   softboxes on all four sides, a warm-grey floor. Reflections only; the
   lights above do the lighting. */
function makeRoom(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  const panel = (w, h, position, strength, color = 0xffffff) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(strength);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(...position); mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  room.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x2a2c30, side: THREE.BackSide })));
  panel(7, 5, [4, 7, 6], 3.2, 0xfff4e6);     // key softbox, warm like the game's sun
  panel(5, 6, [-8, 3, 4], 1.4, 0xf2f5ff);    // fill, front left
  panel(4, 8, [-5, 4, -8], 1.6);             // back left
  panel(4, 8, [7, 3, -6], 1.2);              // back right
  panel(12, 12, [0, 9, 0], .8, 0xe8eef8);    // ceiling: the sky
  panel(18, 18, [0, -6, 0], .35, 0xc8bfb0);  // floor bounce, warm grey like the game's ground
  const target = pmrem.fromScene(room, .04);
  pmrem.dispose();
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return target.texture;
}

/* The lights in a scene, and the three things a page does with them. */
export function createLighting(scene, renderer) {
  const room = makeRoom(renderer);
  const sky = new THREE.HemisphereLight(SKY.color, SKY.ground, 0);
  const rig = new THREE.Group();
  for (const { color, position } of LIGHTS) {
    const light = new THREE.DirectionalLight(color, 0);
    light.position.set(...position); rig.add(light);
  }
  scene.add(sky, rig);
  let preset = DEFAULT_PRESET;
  const lighting = {
    sky, rig, room,
    get preset() { return preset; },
    // A preset's lights and room. Its Direction and Exposure too, unless asked not to.
    use(name, { keepView = false } = {}) {
      preset = name in PRESETS ? name : DEFAULT_PRESET;
      const p = PRESETS[preset];
      rig.children.forEach((light, i) => light.intensity = p.lights[i]);
      sky.intensity = p.sky;
      scene.environment = p.room ? room : null;
      scene.environmentIntensity = p.room;
      if (!keepView) { lighting.direction = p.direction; lighting.exposure = p.exposure; }
      return p;
    },
    get direction() { return rig.rotation.y; },
    set direction(radians) { rig.rotation.y = radians; scene.environmentRotation.y = radians; },
    get exposure() { return renderer.toneMappingExposure; },
    set exposure(value) { renderer.toneMappingExposure = value; },
    // Direction and Exposure back to the current preset's defaults; nothing else.
    reset() { const p = PRESETS[preset]; lighting.direction = p.direction; lighting.exposure = p.exposure; return p; },
  };
  lighting.use(DEFAULT_PRESET);
  return lighting;
}
