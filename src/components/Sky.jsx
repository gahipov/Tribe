import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// Sunrise over the sea. Everything is computed from the sun's height, so the
// light on the clouds and water always matches.
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time, progress, flare, horizon, sunX, fade;
uniform vec3 ground;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.; a *= .5; }
  return v;
}

vec3 sky(vec2 q, float e, vec2 sun, float p) {
  vec3 top = mix(vec3(.20, .06, .11), vec3(.52, .13, .12), p);
  vec3 mid = mix(vec3(.55, .15, .14), vec3(.86, .32, .18), p);
  vec3 low = mix(vec3(.88, .38, .20), vec3(1., .68, .38), p);
  vec3 c = mix(low, mid, smoothstep(0., .42, e));
  c = mix(c, top, smoothstep(.3, 1.05, e));
  float d = length(q - sun);
  c += vec3(1., .50, .20) * exp(-d * 3.2) * (.42 + .2 * p + .5 * flare);
  // Thin, wide cloud that catches the light near the sun
  float n = fbm(vec2(q.x * 1.5 + time * .035, e * 7. - time * .008));
  float cloud = smoothstep(.5, .82, n) * smoothstep(.02, .25, e) * (1. - smoothstep(.75, 1.1, e));
  vec3 lit = mix(vec3(.46, .12, .13), vec3(1., .70, .42), exp(-d * 2.2));
  c = mix(c, lit, cloud * .5);
  return c;
}

void main() {
  vec2 uv = gl_FragCoord.xy / size;
  float aspect = size.x / size.y, up = 1. - horizon;
  vec2 q = vec2(uv.x * aspect, uv.y);
  float p = mix(.55, 1., clamp(progress, 0., 1.)); // the light. Never darker than a clear dawn, or it looks like evening
  vec2 sun = vec2(sunX * aspect, horizon + up * mix(.17, .44, progress)); // below 0 it is still under the sea
  float radius = .088 * mix(1.15, 1., p);
  vec3 c;
  if (uv.y > horizon) {
    c = sky(q, (uv.y - horizon) / up, sun, p);
    float d = length(q - sun);
    float disc = 1. - smoothstep(radius - .008, radius + .006, d);
    c += vec3(1., .66, .30) * (exp(-max(0., d - radius) * 9.) * .34 + exp(-max(0., d - radius) * 34.) * .30);
    c = mix(c, mix(vec3(1., .90, .62), vec3(1., .97, .86), p), disc);
  } else {
    float z = (horizon - uv.y) / horizon;           // 0 far away, 1 at our feet
    float depth = .16 / (z + .05);
    vec2 w = vec2((uv.x - .5) * aspect * depth * 16., depth * 26.);
    float ripple = noise(w * vec2(1., 2.) + vec2(time * .25, time * .8)) + .5 * noise(w * vec2(2.3, 4.4) - vec2(time * .35, -time * 1.1));
    ripple = ripple / 1.5 - .5;
    float mirrored = clamp(z * .8 + ripple * .22 * (z + .15), 0., 1.);
    vec3 reflected = sky(vec2(q.x + ripple * .10, q.y), mirrored, vec2(sun.x, horizon + (sun.y - horizon) * .6), p);
    vec3 water = mix(vec3(.07, .16, .21), vec3(.12, .30, .37), p);
    c = mix(reflected * .92, water, smoothstep(0., .9, z) * .72 + .10);
    // The path of light under the sun, broken up by the waves
    float path = exp(-pow((q.x - sun.x) / (.07 + z * .20), 2.));
    float glint = smoothstep(.0, .24, ripple + .12 * path) * smoothstep(1.3, .2, z);
    c += vec3(1., .74, .40) * path * (glint * .85 + .10) * (1. - smoothstep(.25, .95, z) * .85) * (.55 + .45 * p + flare);
  }
  // A soft line of haze where the sea meets the sky
  c = mix(c, vec3(1., .70, .44), .30 * exp(-abs(uv.y - horizon) * 60.));
  c += (hash(gl_FragCoord.xy + fract(time)) - .5) * .022;
  if (fade > 0.) {
    float f = clamp(uv.y / fade, 0., 1.);
    c = mix(vec3(1., .80, .62), c, smoothstep(.15, 1., f));
    c = mix(ground, c, smoothstep(0., .75, f));
  }
  gl_FragColor = vec4(c, 1.);
}`;

function compile(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

// The colour behind the picture, so the water can fade into it
function groundColor(element) {
  for (let el = element; el; el = el.parentElement) {
    const [r, g, b, a = 1] = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).map(Number);
    if (a === 1) return [r / 255, g / 255, b / 255];
  }
  return [1, 1, 1];
}

// One still picture of the same sunrise, or null when the phone can't draw it
export function paintSky(width, height, { progress, horizon, sunX }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  const program = gl && compile(gl);
  if (!program) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(gl.getUniformLocation(program, "size"), width, height);
  for (const [name, value] of Object.entries({ time: 20, progress, flare: 0, horizon, sunX, fade: 0 })) gl.uniform1f(gl.getUniformLocation(program, name), value);
  gl.viewport(0, 0, width, height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  picture.getContext("2d").drawImage(canvas, 0, 0);
  gl.getExtension("WEBGL_lose_context")?.loseContext(); // phones allow only a few at once
  return picture;
}

const FRAME_MS = 1000 / 30;
const UNDER_THE_SEA = -1.3;

// `progress` runs from 0 (the sun just clear of the sea) to 1 (morning). `horizon`, `sunX` and
// `fade` are shares of the picture; `fade` melts its lower edge into the page.
export default function Sky({ progress = 0.5, horizon = 0.4, sunX = 0.72, fade = 0, className }) {
  const canvasRef = useRef(null);
  const target = useRef(progress);
  const redraw = useRef(null);

  useEffect(() => {
    target.current = progress;
    redraw.current?.();
  }, [progress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    const program = gl && compile(gl);
    if (!program) return; // the gradient behind the canvas stays

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, "a");
    gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
    const at = (name) => gl.getUniformLocation(program, name);
    const uniforms = { size: at("size"), time: at("time"), progress: at("progress"), flare: at("flare") };
    gl.uniform1f(at("horizon"), horizon);
    gl.uniform1f(at("sunX"), sunX);
    gl.uniform1f(at("fade"), fade);
    gl.uniform3fv(at("ground"), groundColor(canvas.parentElement.parentElement));

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = performance.now();
    let shown = still ? target.current : UNDER_THE_SEA; // comes up on arrival
    let flare = 0;
    let last = started;
    let frame = 0;
    let visible = true;

    const draw = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (still) shown = target.current;
      else {
        if (target.current === 1 && shown < 0.97) flare = 1;
        shown += (target.current - shown) * (1 - Math.exp(-dt * 1.8 * Math.min(1, (now - started) / 900)));
        flare *= Math.exp(-dt * 0.9);
      }
      gl.uniform2f(uniforms.size, canvas.width, canvas.height);
      gl.uniform1f(uniforms.time, still ? 20 : 20 + (now - started) / 1000);
      gl.uniform1f(uniforms.progress, shown);
      gl.uniform1f(uniforms.flare, still ? 0 : flare * shown * 0.6);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.opacity = 1;
    };
    const loop = (now) => {
      frame = requestAnimationFrame(loop);
      if (now - last >= FRAME_MS - 2) draw(now);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still) draw(performance.now());
      else if (visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
    };

    const resize = new ResizeObserver(() => {
      const scale = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw(performance.now());
    });
    resize.observe(canvas);
    // Rest while it's scrolled away or the app is in the background
    const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    watch.observe(canvas);
    document.addEventListener("visibilitychange", run);
    redraw.current = () => { if (still) run(); };

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      document.removeEventListener("visibilitychange", run);
      redraw.current = null;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [horizon, sunX, fade]);

  const edge = fade > 0 ? "transparent" : "#1f4e5f";
  return (
    <div aria-hidden="true" className={cn("overflow-hidden", className)} style={{ background: `linear-gradient(#85221f, #db522e ${Math.round((1 - horizon) * 70)}%, #ffae61 ${Math.round((1 - horizon) * 100)}%, ${edge})` }}>
      <canvas ref={canvasRef} className="h-full w-full opacity-0 transition-opacity duration-500" />
    </div>
  );
}
