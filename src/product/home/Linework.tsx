// The projections extend beyond the WebGL surface. They stay in the page
// when WebGL is unavailable and align to the same center as the wordmark.
export function OrbitPaths() {
  return (
    <svg
      viewBox="-500 -400 1000 800"
      aria-hidden="true"
      className="orbit-paths"
      fill="none"
      stroke="currentColor"
    >
      <g transform="rotate(-33)">
        <g className="orbit-plane">
          <ellipse rx="808" ry="346" />
          <ellipse rx="865" ry="385" strokeDasharray="2 8" />
          <ellipse rx="690" ry="301" />
          <circle cx="-404" cy="-299.65" r="5" fill="#b7faff" stroke="none" />
          <circle cx="487.9" cy="212.84" r="7" fill="#ffa17a" stroke="none" />
          <circle cx="487.9" cy="212.84" r="14" />
        </g>
      </g>
      <g transform="rotate(32)">
        <g className="orbit-plane orbit-plane-cross">
          <ellipse rx="712" ry="420" />
          <ellipse rx="700" ry="411" strokeDasharray="1 8" />
          <circle cx="-503.46" cy="296.98" r="6" fill="#b6ffff" stroke="none" />
          <circle cx="356" cy="-363.73" r="5" fill="#fff" stroke="none" />
        </g>
      </g>
    </svg>
  );
}

export function WavePrint() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 540"
      preserveAspectRatio="none"
      className="wave-print"
      fill="none"
      stroke="currentColor"
    >
      {[0, 1].map((i) => (
        <g
          key={i}
          transform={i ? "translate(1440 540) rotate(180)" : undefined}
        >
          <g className="wave-lines">
            {Array.from({ length: 34 }, (_, k) => (
              <path
                key={k}
                d={`M -25 ${122 + 12 * k} C ${220 + 3 * k} ${124 - 8 * k} ${45 + 5 * k} ${-180 + 19 * k} ${625 + 11 * k} -18`}
              />
            ))}
          </g>
        </g>
      ))}
    </svg>
  );
}
