import * as T from 'three'
import { SUN, vec } from './geometry.js'

// Orthographic light-space depth for the whole course. Rocks and trees never
// move, so this pass runs once instead of redrawing the canyon every frame.
export const shadowUniforms = {
  uSunDepth: { value: null },
  uSunMatrix: { value: new T.Matrix4() },
  uDepthPixel: { value: new T.Vector2() },
}

export function bakeDaylight(renderer, scene) {
  const size = Math.min(4096, renderer.capabilities.maxTextureSize)
  const target = new T.WebGLRenderTarget(size / 2, size, {
    depthTexture: new T.DepthTexture(size / 2, size, T.UnsignedIntType),
  })
  const ortho = new T.OrthographicCamera(-805, 805, 2250, -2250, 1, 4150)
  const focus = vec(0, -328, -1700)
  ortho.position.copy(focus).addScaledVector(SUN, 2000)
  ortho.up.set(0, 0, -1)
  ortho.lookAt(focus)
  ortho.updateMatrixWorld()
  const depthPass = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  scene.overrideMaterial = depthPass
  renderer.setRenderTarget(target)
  renderer.render(scene, ortho)
  renderer.setRenderTarget(null)
  scene.overrideMaterial = null
  depthPass.dispose()
  shadowUniforms.uSunDepth.value = target.depthTexture
  shadowUniforms.uSunMatrix.value.multiplyMatrices(ortho.projectionMatrix, ortho.matrixWorldInverse)
  shadowUniforms.uDepthPixel.value.set(2 / size, 1 / size)
}
export const shadowFunctions = `
uniform sampler2D uSunDepth;
uniform mat4 uSunMatrix;
uniform vec2 uDepthPixel;
float lookupSun(vec3 p){
 vec3 c=(uSunMatrix*vec4(p,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(c.xy-.5),vec2(.497)))) return 1.;
 vec2 f=fract(c.xy/uDepthPixel-.5);
 vec2 pt=c.xy-f*uDepthPixel;
 vec4 o=vec4(texture2D(uSunDepth,pt).r,texture2D(uSunDepth,pt+vec2(uDepthPixel.x,0.)).r,
             texture2D(uSunDepth,pt+vec2(0.,uDepthPixel.y)).r,texture2D(uSunDepth,pt+uDepthPixel).r);
 vec4 a=1.-smoothstep(.00024,.00083,vec4(c.z)-o);
 return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
}
`
export const sunSurface = `
  vec3 worldPos=vHaze+cameraPosition;

  vec3 plane=normalize(cross(dFdx(vHaze),dFdy(vHaze)));
  vec3 towardsSun=normalize(vec3(.895,1.08,-.32));
  float slope=dot(plane,towardsSun);
  float bias=1.5*(1.-abs(slope));
  float day = lookupSun(worldPos + plane * sign(slope)*bias);
  day=mix(.56,day,smoothstep(.03,.13,abs(slope)));
  // Thin, uneven sedimentary beds on sheer faces.
  #ifndef USE_INSTANCING
    float layer=worldPos.y+.058*worldPos.x+.083*worldPos.z+1.6*sin(worldPos.z*.074+worldPos.x*.036)+2.5*sin(worldPos.x*.115);
    float strata=fract(layer*.041);
    float rockWeight=1.-smoothstep(.39,.89,abs(plane.y));
    float ledge=smoothstep(.72,.74,strata)*(1.-smoothstep(.82,.83,strata));
    outgoingLight*=mix(vec3(1.),vec3(.92,.9,.95)+.086*step(.4,strata)+
       vec3(.145,.097,.067)*ledge+.061*step(.66,fract(layer*.088)),rockWeight);
    float grass=smoothstep(.0,.13,outgoingLight.g-outgoingLight.b)*smoothstep(.61,.77,plane.y);
    outgoingLight*=mix(vec3(1.),vec3(1.,1.16,.65),grass);
  #endif
  float d=length(vHaze);
  float mask=1.-smoothstep(850.,1320.,d);
  outgoingLight*=mix(vec3(1.),vec3(.375,.532,.806),(.98-day*.98)*mask);
`
