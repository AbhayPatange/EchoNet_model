export function GlassFile() {
  return (
    <span className="glass-file" aria-hidden>
      <svg viewBox="0 0 360 220" fill="none">
        <defs>
          <linearGradient id="edge-file" x1="109" x2="226" y1="16" y2="178" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff" />
            <stop offset=".28" stopColor="#d8acff" />
            <stop offset=".58" stopColor="#8a62ff" />
            <stop offset=".83" stopColor="#ecd9ff" />
            <stop offset="1" stopColor="#9759ff" />
          </linearGradient>
          <linearGradient id="body-file" x1=".15" x2=".64" y2="1">
            <stop stopColor="#d0baff" stopOpacity=".92" />
            <stop offset=".16" stopColor="#8962ca" stopOpacity=".53" />
            <stop offset=".32" stopColor="#221c40" />
            <stop offset=".72" stopColor="#2c2057" />
            <stop offset="1" stopColor="#ac72ff" stopOpacity=".8" />
          </linearGradient>
          <radialGradient id="floor-file">
            <stop stopColor="#9a60ff" stopOpacity=".6" />
            <stop offset="1" stopColor="#6d3cdf" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="fold-file" x2="1" y2=".8">
            <stop stopColor="#381964" />
            <stop offset=".68" stopColor="#a76eff" />
            <stop offset="1" stopColor="#eddcff" />
          </linearGradient>
          <filter id="blur-file" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <path
            id="shape-file"
            d="M115 39Q115 20 134 19L201 13Q207 12 212 18L249 58Q254 63 254 71L254 160Q253 179 236 179L132 174Q115 174 115 156Z"
          />
        </defs>
        <ellipse cx="180" cy="183" rx="175" ry="36" fill="url(#floor-file)" />
        {[0, 1].map((i) => (
          <ellipse
            className="orbit-file"
            key={i}
            cx="180"
            cy="162"
            rx={119 + i * 45}
            ry={24 + i * 11}
            stroke="url(#edge-file)"
            opacity={0.6 - i * 0.2}
          />
        ))}
        <g className="floating-file">
          <use
            href="#shape-file"
            fill="url(#body-file)"
            stroke="#9764ff"
            strokeWidth="11"
            opacity=".65"
            filter="url(#blur-file)"
          />
          <use href="#shape-file" fill="url(#body-file)" stroke="url(#edge-file)" strokeWidth="3.5" />
          <use href="#shape-file" stroke="white" strokeWidth="3.5" opacity=".7" filter="url(#blur-file)" />
          <path
            d="M204 14V50Q204 64 216 63L251 61Z"
            fill="url(#fold-file)"
            stroke="#d7b4ff"
            strokeWidth="2.5"
          />
          <path
            d="M121 96V41Q121 26 138 25L197 19M123 151Q123 166 139 167L230 172"
            stroke="#eadbff"
            strokeOpacity=".6"
            strokeWidth="2"
            filter="url(#blur-file)"
          />
          <path
            d="M169 89Q169 81 176 85L204 102Q210 106 204 110L176 126Q169 130 169 122Z"
            fill="#cdb4ff"
            stroke="#f4edff"
            strokeWidth="1.6"
            style={{ filter: "drop-shadow(0 0 8px #ab80ff)" }}
          />
        </g>
      </svg>
    </span>
  );
}
