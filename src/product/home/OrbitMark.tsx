"use client";

import { useEffect, useRef } from "react";
import "./orbit-mark.css";

// Six ribbons follow the wave in the wordmark. Build them on the GPU from a
// single strip per latitude so changing the view never rebuilds a mesh in JS.
// Each row repeats the first vertex at the seam, joining the strips in place.
const columns = 192;
const stride = (columns + 1) * 2;
const rows = 12;
const layers = 8; // six ribbons and two fine round filaments
const vertex = `#version 300 es
uniform vec2 scale;
uniform vec4 pose; // azimuth, elevation, unwind, lift
out vec3 point;
out float latitude;
flat out int band;

mat2 turn(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c,s,-s,c);
}

void main() {
  band = gl_InstanceID;
  float row = float(band) - 2.5;
  int strip = gl_VertexID / ${stride};
  int j = gl_VertexID % ${stride};
  float x = float(j / 2) / ${columns}.;
  float y = float(strip + j % 2) / ${rows}.;
  float u = (x - .5) * 6.2831853;
  float v = y - .5;
  latitude = y;
  float arrival = pose.z * (1. + min(row,2.5) * .15);
  float a = u + pose.x - arrival * 2.4;
  float angle = (row + .81 * v) * .48;
  angle += .34 * cos(angle) * sin(2. * u + .58 * row);
  float r = 1. + .075 * cos(u * 3. - row * .65) + .105 * v
              + arrival * .025 + pose.w * .08 * sin(3. * u);
  vec3 p = r * vec3(sin(a) * cos(angle), sin(angle), cos(a) * cos(angle));
  p.y += row * (arrival * .034 + pose.w * .018);
  float pitch = .19 + pose.y;
  if (band > 5) {
    float sweep = float(band - 6);
    float orbit = 1.38 + sweep * .03;
    p = vec3(sin(a), .06 * sin(2. * u), cos(a)) * orbit;
    // A thin round filament stays legible even when viewed edge on.
    float phi = v * 6.2831853;
    p += vec3(sin(a)*cos(phi), sin(phi), cos(a)*cos(phi)) * .005;
    pitch = min(.78, pitch - .08 + .22 * sweep + arrival * .6);
  }
  p.yz = turn(pitch) * p.yz;
  p.xy = turn(.42 - .15 * arrival) * p.xy;
  point = p;
  gl_Position = vec4(p.xy * scale * (1. - .08 * pose.z), -.6 * p.z, 1.);
}
`;

const fragment = `#version 300 es
precision highp float;
in vec3 point;
in float latitude;
flat in int band;
out vec4 color;
void main() {
  // Shade the folds on both sides. Fade the engraving rather than letting
  // its pinstripes shimmer as a fold tilts away from the camera.
  vec3 n = normalize(cross(dFdx(point),dFdy(point)));
  vec3 light = normalize(vec3(-.45,.77,.55));
  float shade = clamp(.5 + .5 * dot(n,light),0.,1.);
  float glint = pow(max(dot(n,normalize(light+vec3(0,0,1))),0.),8.);
  float depth = smoothstep(-.9,.95,point.z);
  float edge = (1. - n.z) * (1. - n.z);
  vec3 blue = mix(vec3(.15,.025,.94),vec3(.005,.255,1.),shade);
  blue = mix(blue,vec3(.04,.81,1.),smoothstep(.26,1.,point.y)*.86);
  blue = mix(blue,vec3(.71,.42,1.),smoothstep(-.3,1.,point.x - .43 * point.y)*.94);
  vec3 orange = mix(vec3(.98,.015,.001),vec3(1.,.54,.17),shade);
  vec3 ink = band == 1 || band == 6 ? orange : blue;
  ink *= (.64 + .36 * depth) * (.51 + .64 * shade);
  ink *= .77 + .23 * smoothstep(0.,.5, latitude);
  ink += (.39 * glint + .19 * edge) * vec3(.85,.88,1.);
  float line = 18. * latitude;
  float aa = max(.02, fwidth(line));
  float grooves = smoothstep(.385 - aa*.5,.385 + aa*.5,abs(fract(line) - .5));
  ink = mix(ink,vec3(.93,.97,1.),(grooves * .58 + .015) * (1.-smoothstep(.22,.92,aa)));
  ink += .25 * smoothstep(.95,1.,latitude);
  if (band > 5) ink = band == 6 ? vec3(1.,.32,.115) : vec3(.27,.33,.99);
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
  return {
    resize(width: number, height: number) {
      const ratio = Math.min(Math.max(window.devicePixelRatio, 1.5), 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const diameter = Math.min(width / 1.46, height / 1.25);
      gl.uniform2f(scale, diameter / width, diameter / height);
    },
    draw(x: number, y: number, intro: number, lift: number) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(pose, x, y, intro, lift);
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
    let intro = 1,
      x = 0,
      y = 0,
      lift = 0;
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
      if (!moving()) {
        x = y = lift = intro = 0;
      } else {
        const follow = 1 - Math.exp(-dt / 115);
        intro *= Math.exp(-dt / 300);
        x += (tx + scroll - x) * follow;
        y += (ty - y) * follow;
        lift += (hover - lift) * follow;
        if (
          intro +
            Math.abs(tx + scroll - x) +
            Math.abs(ty - y) +
            Math.abs(hover - lift) >
          0.001
        )
          request();
      }
      art.draw(x, y, intro, lift);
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
      scroll = Math.min(1, Math.max(0, window.scrollY / innerHeight));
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
    const prefs = new MutationObserver(request);
    prefs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-still"],
    });
    size.observe(canvas);
    inView.observe(canvas);
    motion.addEventListener("change", request);
    link.addEventListener("pointermove", move);
    link.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", fallback);
      motion.removeEventListener("change", request);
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
