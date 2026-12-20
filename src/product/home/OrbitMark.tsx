"use client";

import { useEffect, useRef } from "react";
import "./orbit-mark.css";

// Build the wave in the wordmark from a family of closed paths. In one draw,
// each instance sweeps a strip, a round wire or a bead along its own path.
// Repeating the longitude at the seam joins successive rows of the strip.
const columns = 160;
const stride = (columns + 1) * 2;
const rows = 12;
const layers = 10; // six bands, two orbits and two beads
const vertex = `#version 300 es
uniform vec2 scale;
uniform vec4 pose; // azimuth, elevation, unwind, lift
uniform float part;
out vec3 point;
out vec3 normal;
out float latitude;
out float glimmer;
flat out int band;

const float tau = 6.2831853;
mat2 turn(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c,s,-s,c);
}

vec3 ribbon(float u, float v) {
  float row = float(band) - 2.5;
  float wind = pose.z * (1. + row * .19);
  float a = u + pose.x - wind * 4.3 + part * row * .58;
  float wave = sin(2. * u + .58 * row);
  float angle = (row + .91 * v) * (.475 - part * .19);
  angle += (.29 + .09 * pose.w) * (1. - .93 * part) * cos(angle) * wave;
  float edge = smoothstep(.42,.52,abs(v));
  float r = 1. + .066 * cos(u * 3. - row * .65) - .023 * edge
              + .11 * v - .09 * v * v + .07 * pose.w * sin(3. * u);
  vec3 p = vec3(sin(a) * cos(angle), sin(angle), cos(a) * cos(angle)) * r;
  p.y += row * (pose.w * .018 + part * .34 + wind * .16);
  p.yz = turn(.18 + pose.y + wind * .8 - part * .32) * p.yz;
  p.xy = turn(.4 - wind * .3 + part * .64) * p.xy;
  return p;
}

void main() {
  band = gl_InstanceID;
  int strip = gl_VertexID / ${stride};
  int j = gl_VertexID % ${stride};
  float u = (float(j / 2) / ${columns}. - .5) * tau;
  latitude = float(strip + j % 2) / ${rows}.;
  float v = .5 * sin((latitude - .5) * tau * .5);
  latitude = v + .5;
  // A reflection crosses each fold as it settles into place.
  float flash = u + .36 * float(band) + 7. * pose.z + pose.x * 1.8;
  glimmer = pow(max(0.,cos(flash)),16.) * smoothstep(0.,.18,pose.z + pose.w * .06);
  if (band < 6) {
    point = ribbon(u,v);
    // Compute smooth normals once per vertex for uninterrupted highlights.
    vec3 tangent = ribbon(u+.001,v) - point;
    vec3 across = ribbon(u,v+.001) - point;
    normal = normalize(cross(tangent,across));
  } else {
    float i = float(band % 2);
    float radius = 1.37 + i * .055;
    float pitch = .12 + pose.y * .48 + .21 * i + pose.z * .54 - part * .43;
    float tilt = .41 + .06 * i - .18 * pose.z - part * .66;
    float a = band < 8 ? u : mix(-1.10,1.19,i) + pose.x * .58 + pose.z * 4. + part * 3.;
    vec3 center = vec3(sin(a),0.,cos(a));
    normal = band < 8
      ? vec3(sin(a)*cos(v*tau),sin(v*tau),cos(a)*cos(v*tau))
      : vec3(sin(u)*cos(v*tau*.5),sin(v*tau*.5),cos(u)*cos(v*tau*.5));
    center.yz = turn(pitch) * center.yz;
    center.xy = turn(tilt) * center.xy;
    if (band < 8) {
      normal.yz = turn(pitch) * normal.yz;
      normal.xy = turn(tilt) * normal.xy;
    }
    point = center * radius + normal * (band < 8 ? .0038 : mix(.045,.026,i));
  }
  // Give the poles a little extra room halfway through the turn.
  float fit = 1. - .32 * pose.z - .27 * part - .046 * pose.w - .22 * part * (1. - part);
  gl_Position = vec4(point.xy * scale * fit, -.5 * point.z, 1.);
}
`;

const fragment = `#version 300 es
precision highp float;
in vec3 point;
in vec3 normal;
in float latitude;
in float glimmer;
flat in int band;
out vec4 color;

void main() {
  vec3 n = normalize(normal);
  if (n.z < 0.) n = -n;
  float depth = smoothstep(-1.,.8,point.z);
  vec3 ember = vec3(1.,.39,.11);
  vec3 ice = vec3(.62,.97,1.);
  vec3 light = normalize(vec3(-.45,.76,.58));
  float shade = clamp(.5 + .5 * dot(n,light),0.,1.);
  vec3 halfLight = normalize(light + vec3(0.,0.,1.));
  float gloss = max(dot(n,halfLight),0.);
  if (band >= 6) {
    vec3 tint = band % 2 == 0 ? ember : ice;
    vec3 ink = tint * (.47 + .58 * depth);
    if (band >= 8) ink = tint * (.4 + .75 * shade) + pow(gloss,20.);
    color = vec4(ink,1.);
    return;
  }

  // Curved bands reflect a long softbox above and a narrower one to the
  // right. The front lip picks up the key light, the inside stays indigo.
  vec3 reflection = reflect(vec3(0.,0.,-1.),n);
  float rim = pow(1. - abs(n.z),2.);
  float strip = 1. - smoothstep(0.,.35,abs(reflection.y - .56));
  float side = 1. - smoothstep(0.,.16,abs(reflection.x - .74));
  float opal = smoothstep(-.55,1.15,point.x - .62 * point.y + .31 * reflection.x);
  vec3 dye = mix(vec3(.045,.12,.94),vec3(.015,.84,1.),smoothstep(-.35,.8,point.y));
  dye = mix(dye,vec3(.73,.34,1.),opal);
  if (band == 1) dye = mix(vec3(1.,.045,.0),vec3(1.,.57,.08),shade);
  vec3 ink = dye * (.26 + .91 * shade) + vec3(.02,.018,.08);
  ink = mix(vec3(.04,.012,.29),ink,.32 + .68 * depth);
  if (band == 1) ink.r += .36;
  ink *= .61 + .39 * smoothstep(0.,.32,latitude);
  ink += (.28 * strip + .32 * side + .83 * pow(gloss,20.) + .94 * rim)
            * vec3(.85,.94,1.) * (.28 + .72 * depth);

  ink += glimmer * ice * .65;

  // Antialias the spun fibres and fade them on edge-on surfaces.
  float thread = 22. * latitude;
  float footprint = max(.02,fwidth(thread));
  float line = abs(fract(thread) - .5);
  float groove = smoothstep(.39 - .5*footprint,.39 + .5*footprint,line);
  float visibility = 1. - smoothstep(.26,.95,footprint);
  ink = mix(ink,vec3(.96,.98,1.),groove * visibility * (.18 + .33 * depth));
  ink += (.78 * smoothstep(.975,1.,latitude) + .31 * (1. - smoothstep(0.,.017,latitude))) * vec3(.72,.92,1.);
  color = vec4(ink,1.);
}
`;

function sculpture(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const pose = gl.getUniformLocation(program, "pose");
  const scale = gl.getUniformLocation(program, "scale");
  const part = gl.getUniformLocation(program, "part");
  return {
    resize(width: number, height: number) {
      const ratio = Math.min(Math.max(window.devicePixelRatio, 1.5), 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const diameter = Math.min(width / 1.46, height / 1.21);
      gl.uniform2f(scale, diameter / width, diameter / height);
    },
    draw(
      x: number,
      y: number,
      intro: number,
      lift: number,
      separation: number,
    ) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(pose, x, y, intro, lift);
      gl.uniform1f(part, separation);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, stride * rows, layers);
    },
    dispose() {
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}

export function OrbitMark() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const link = canvas.closest("a") ?? canvas.parentElement!;
    const art = sculpture(canvas);
    // Browsers without accelerated graphics show the original vector mark.
    if (!art) {
      canvas.dataset.fallback = "";
      return;
    }
    function fallback() {
      canvas.dataset.fallback = "";
    }
    canvas.addEventListener("webglcontextlost", fallback);
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0,
      last = 0,
      visible = true;
    let elapsed = 0,
      x = 0,
      y = 0,
      lift = 0,
      separation = 0;
    let tx = 0,
      ty = 0,
      hover = 0,
      scroll = 0;
    const moving = () =>
      motion.matches && document.documentElement.dataset.still !== "true";
    function request() {
      if (!frame && visible && !canvas.hasAttribute("data-fallback"))
        frame = requestAnimationFrame(draw);
    }
    const draw = (now: number) => {
      frame = 0;
      const dt = Math.min(48, now - last);
      last = now;
      // Time-based damping follows the cursor, then releases the GPU at rest.
      let intro = 0;
      if (!moving()) {
        elapsed = 10;
        x = y = lift = separation = 0;
      } else {
        const follow = 1 - Math.exp(-dt / 115);
        // Critically damped arrival keeps the first turn legible.
        elapsed += dt / 160;
        if (elapsed < 10) intro = (1 + elapsed) * Math.exp(-elapsed);
        separation += (scroll - separation) * follow;
        x += (tx + scroll - x) * follow;
        y += (ty - y) * follow;
        lift += (hover - lift) * follow;
        if (
          intro +
            Math.abs(tx + scroll - x) +
            Math.abs(ty - y) +
            Math.abs(scroll - separation) +
            Math.abs(hover - lift) >
          0.001
        )
          request();
      }
      art.draw(x, y, intro, lift, separation);
    };
    function move(e: PointerEvent) {
      if (!fine.matches || !moving()) return;
      const rect = canvas.getBoundingClientRect();
      tx = ((e.clientX - rect.left) / rect.width - 0.5) * 1.3;
      ty = Math.max(
        -0.45,
        Math.min(0.45, ((e.clientY - rect.top) / rect.height - 0.5) * 0.94),
      );
      hover = 1;
      request();
    }
    function leave() {
      tx = ty = hover = 0;
      request();
    }
    function scrolled() {
      if (!visible || !moving()) return;
      scroll = Math.min(1, Math.max(0, (window.scrollY / innerHeight) * 2));
      request();
    }
    const size = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      art.resize(width, height);
      request();
    });
    const inView = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        scrolled();
        request();
      }
    });
    function syncPreference() {
      tx = ty = hover = 0;
      if (moving()) scrolled();
      else request();
    }
    const prefs = new MutationObserver(syncPreference);
    prefs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-still"],
    });
    size.observe(canvas);
    inView.observe(canvas);
    motion.addEventListener("change", syncPreference);
    link.addEventListener("pointermove", move);
    link.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", fallback);
      motion.removeEventListener("change", syncPreference);
      link.removeEventListener("pointermove", move);
      link.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", scrolled);
      prefs.disconnect();
      size.disconnect();
      inView.disconnect();
      art.dispose();
    };
  }, []);
  return (
    <span className="orbit-mark" aria-hidden="true">
      <canvas ref={ref} />
      <span />
    </span>
  );
}
