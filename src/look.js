import * as THREE from 'three';

/* CLAYWELD'S LOOK, so a model reads here the way it reads in the game.
   The game (Godot 4.4) draws with the Filmic tonemapper at white 2.0, then
   grades in sRGB: contrast 1.06, saturation 1.10 (PostLook.cs, WorldSpec.cs).
   This is that chain, in three's custom tonemapping slot:
     exposure -> Godot's Filmic (Hable, exposure bias 2, white 2.0)
     -> sRGB -> contrast about 0.5 -> saturation about the channel mean
     -> back to linear, where three's output pass encodes it to sRGB again.
   Godot multiplies light energy by pi where three does not, so every light
   below is the game's energy times pi. */
export const GAME = {
  white: 2.0, contrast: 1.06, saturation: 1.10,
  sun: new THREE.Color().setRGB(1, .96, .88, THREE.SRGBColorSpace),
};

THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 godotFilmicCurve( vec3 x ) {
  const float A = 0.22 * 4.0; const float B = 0.30 * 2.0; const float C = 0.10;
  const float D = 0.20; const float E = 0.01; const float F = 0.30;
  return ( ( x * ( A * x + C * B ) + D * E ) / ( x * ( A * x + B ) + D * F ) ) - E / F;
}
vec3 lookToSrgb( vec3 c ) { c = clamp( c, 0.0, 1.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) ); }
vec3 lookToLinear( vec3 c ) { c = clamp( c, 0.0, 1.0 ); return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) ); }
vec3 CustomToneMapping( vec3 color ) {
  color = max( color * toneMappingExposure, 0.0 );
  vec3 mapped = godotFilmicCurve( color ) / godotFilmicCurve( vec3( ${GAME.white.toFixed(2)} ) );
  vec3 s = lookToSrgb( mapped );
  s = mix( vec3( 0.5 ), s, ${GAME.contrast.toFixed(2)} );
  s = mix( vec3( dot( s, vec3( 1.0 / 3.0 ) ) ), s, ${GAME.saturation.toFixed(2)} );
  return lookToLinear( s );
}`);
if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes('godotFilmicCurve')) throw new Error('three changed its custom tonemapping slot');
