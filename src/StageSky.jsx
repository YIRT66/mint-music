import { memo, useEffect, useRef } from "react";

const series = (n, draw) => Array.from({ length: n }, (_, i) => draw(i));
const polar = (a, r) => [
  Math.sin((a * Math.PI) / 180) * r,
  -Math.cos((a * Math.PI) / 180) * r,
];
const diamond = "M0 -12 Q1 -2 9 0 Q1 2 0 12 Q-1 2 -9 0 Q-1 -2 0 -12";
function ring(radius, count, major = 5) {
  return (
    <g key={radius}>
      {series(count, (i) => {
        const big = i % major === 0;
        return (
          <path
            key={i}
            transform={"rotate(" + (360 * i) / count + ")"}
            d={"M0 " + -radius + "v" + (big ? 10 : 4)}
            opacity={big ? 0.84 : 0.39}
            strokeWidth={big ? 1.25 : 0.7}
          />
        );
      })}
    </g>
  );
}
function wheel(x, y, r, n) {
  const teeth = series(n, (i) =>
    [
      [-0.42, 0.92],
      [-0.22, 1],
      [0.22, 1],
      [0.42, 0.92],
    ]
      .map(([o, s]) => polar(((i + o) * 360) / n, r * s).join(","))
      .join(" "),
  ).join(" ");
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <g className={n === 22 ? "ast-gear ast-gear-reverse" : "ast-gear"}>
        <polygon points={teeth} />
        <circle r={r * 0.81} />
        <circle r={r * 0.68} />
        <circle r={r * 0.17} />
        {series(6, (i) => (
          <path
            key={i}
            transform={"rotate(" + 60 * i + ")"}
            d={"M0 " + -r * 0.17 + "V" + -r * 0.68}
          />
        ))}
      </g>
    </g>
  );
}
export const Orrery = memo(function Orrery() {
  return (
    <svg
      className="ast-dial"
      viewBox="-350 -350 700 700"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      <defs>
        <radialGradient id="ast-glass">
          <stop stopColor="var(--mist)" stopOpacity=".34" />
          <stop offset=".82" stopColor="var(--mist)" stopOpacity=".08" />
          <stop offset="1" stopColor="var(--mist)" stopOpacity=".29" />
        </radialGradient>
        <radialGradient id="ast-moon">
          <stop stopColor="#fffdf3" />
          <stop offset="1" stopColor="var(--gold)" />
        </radialGradient>
        <pattern
          id="ast-hatch"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V4" strokeWidth=".7" />
        </pattern>
      </defs>
      <circle r="290" fill="url(#ast-glass)" strokeOpacity=".55" />
      <g opacity=".58">
        {[316, 301, 285, 270, 228, 224, 202, 133, 95].map((r, i) => (
          <circle
            key={r}
            r={r}
            strokeDasharray={i === 0 ? "1 5" : i === 7 ? "2 6" : ""}
            strokeWidth={i === 4 ? 1.55 : 0.65}
          />
        ))}
      </g>
      {ring(298, 240, 10)}
      {ring(223, 144, 6)}
      <g
        className="ast-hours"
        fill="currentColor"
        stroke="none"
        textAnchor="middle"
      >
        {[
          "XII",
          "I",
          "II",
          "III",
          "IV",
          "V",
          "VI",
          "VII",
          "VIII",
          "IX",
          "X",
          "XI",
        ].map((h, i) => (
          <text key={i} transform={"rotate(" + 30 * i + ")"} y="-241">
            {h}
          </text>
        ))}
      </g>
      <g strokeWidth=".8" opacity=".6">
        {series(12, (i) => (
          <path
            key={i}
            transform={"rotate(" + 30 * i + ")"}
            d="M0 -203Q132 -135 0 0 Q-132 -135 0 -203Z"
            opacity=".37"
          />
        ))}
        {series(12, (i) => (
          <g key={i} transform={"rotate(" + 30 * i + ")"}>
            <path d="M0 -201V-133" strokeDasharray="1 4" />
            <path d="M-4 -208L0 -214L4 -208L0 -202Z" fill="currentColor" />
          </g>
        ))}
        <circle r="73" cy="-128" />
        <circle r="60" cy="-128" strokeDasharray="1 3" />
        <path d="M-39 -131Q0 -181 39 -131Q0 -80 -39 -131Z" />
        <circle r="16" cy="-131" />
        {wheel(-114, 69, 75, 36)}
        {wheel(-23, 124, 41, 22)}
        {wheel(72, 112, 60, 30)}
      </g>
      <g fill="var(--gold)" stroke="none">
        <path d={diamond} transform="translate(0 -131) scale(1.55)" />
        {series(8, (i) => (
          <path
            key={i}
            transform={"rotate(" + 45 * i + ") translate(0 -315) scale(.64)"}
            d={diamond}
          />
        ))}
      </g>
      <g transform="rotate(-26)">
        <ellipse rx="346" ry="93" strokeWidth=".65" opacity=".77" />
        <ellipse rx="336" ry="85" strokeDasharray="1 5" opacity=".65" />
        <circle cx="316" cy="-38" r="12" stroke="none" fill="url(#ast-moon)" />
        <circle cx="316" cy="-38" r="17" strokeWidth=".6" />
      </g>
      <g className="ast-satellite">
        <circle r="14" cy="-271" fill="var(--night)" />
        <path
          fill="url(#ast-moon)"
          stroke="none"
          d="M6 -283 A13 13 0 1 0 8 -260 A12 12 0 0 1 6 -283Z"
        />
      </g>
      <g className="ast-hand" stroke="var(--gold)" fill="var(--gold)">
        <path d="M0 -270L2 -82L0 34L-2 -82Z" />
        <path d="M0 -302L-5 -277L0 -260L5 -277Z" />
        <path d="M0 0V65" />
        <circle cy="71" r="6" fill="none" />
      </g>
      <g transform="rotate(302)" fill="var(--gold)" stroke="none">
        <path d="M0 -181L6 -109L2 -83L1 26L-1 26L-2 -83L-6 -109Z" />
      </g>
      <circle r="27" fill="var(--night)" />
      <circle r="22" fill="url(#ast-hatch)" />
      <path
        d={diamond}
        fill="var(--gold)"
        stroke="none"
        transform="scale(1.5)"
      />
    </svg>
  );
});

export const Sky = memo(function Sky({ scene, particles }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!particles) return;
    const el = canvas.current,
      ctx = el.getContext("2d");
    function paint() {
      let seed = 7243;
      const rand = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const d = Math.min(window.devicePixelRatio || 1, 1.5),
        w = el.clientWidth,
        h = el.clientHeight;
      el.width = w * d;
      el.height = h * d;
      ctx.scale(d, d);
      for (let i = 0; i < Math.min(1500, (w * h) / 1150); i++) {
        const x = rand() * w,
          y = rand() * h,
          r = 0.35 + rand() ** 5 * 1.3;
        ctx.fillStyle = i % 6 ? "#d6edff" : "#ffe0a1";
        ctx.globalAlpha = 0.19 + rand() * 0.69;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        if (i % 55 === 0) {
          const k = 3 + rand() * 6;
          ctx.beginPath();
          ctx.moveTo(x, y - k);
          ctx.quadraticCurveTo(x + 0.4, y - 0.4, x + k * 0.7, y);
          ctx.quadraticCurveTo(x + 0.4, y + 0.4, x, y + k);
          ctx.quadraticCurveTo(x - 0.4, y + 0.4, x - k * 0.7, y);
          ctx.quadraticCurveTo(x - 0.4, y - 0.4, x, y - k);
          ctx.fill();
        }
      }
    }
    const resize = new ResizeObserver(paint);
    resize.observe(el);
    return () => resize.disconnect();
  }, [particles]);
  return (
    <div className="ast-sky" aria-hidden="true">
      <div className="ast-haze" />
      {particles && (
        <>
          <canvas ref={canvas} />
          <div className="ast-dust">
            {series(22, (i) => (
              <i
                key={i}
                style={{
                  left: ((i * 73) % 101) + "%",
                  top: ((i * 37) % 97) + "%",
                  animationDelay: -i * 2.63 + "s",
                  animationDuration: 9 + (i % 7) * 1.3 + "s",
                }}
              />
            ))}
          </div>
        </>
      )}
      {scene === "orbit" ? (
        <Orrery />
      ) : (
        <svg
          key={scene}
          className="ast-trails"
          viewBox="0 0 1200 750"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
          stroke="currentColor"
        >
          {scene === "drift"
            ? series(16, (i) => (
                <path
                  key={i}
                  opacity={0.12 + i * 0.013}
                  d={
                    "M-90 " +
                    (260 + i * 19) +
                    " Q240 " +
                    (510 + i * 23) +
                    " 600 " +
                    (336 + i * 8) +
                    "T1310 " +
                    (330 + i * 22)
                  }
                  strokeWidth=".7"
                />
              ))
            : scene === "scatter"
              ? series(15, (i) => (
                  <g
                    key={i}
                    transform={
                      "translate(" +
                      ((i * 371) % 1200) +
                      " " +
                      ((i * 149) % 750) +
                      ") rotate(" +
                      i * 34 +
                      ")"
                    }
                    opacity={0.1 + (i % 4) * 0.055}
                  >
                    <path
                      d={diamond}
                      transform={"scale(" + (1 + (i % 5) * 1.15) + ")"}
                      strokeWidth=".5"
                      fill={i % 2 ? "currentColor" : "none"}
                    />
                  </g>
                ))
              : series(7, (i) => (
                  <ellipse
                    key={i}
                    cx="600"
                    cy="375"
                    rx={520 + i * 20}
                    ry={233 + i * 9}
                    opacity=".22"
                    transform={"rotate(" + (-24 + i * 3) + " 600 375)"}
                    strokeWidth=".75"
                  />
                ))}
        </svg>
      )}
    </div>
  );
});
