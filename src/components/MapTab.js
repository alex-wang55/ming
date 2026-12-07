"use client";
import { useState, useEffect, useRef } from "react";
import { REGIONS, REGION_TYPES } from "@/lib/regions";
import { themes, font, radius } from "@/lib/theme";

const GEO_URL = "https://raw.githubusercontent.com/longwosion/geojson-map-china/master/china.json";

const PROVINCE_CENTROIDS = {
  beijing:   [116.4, 39.9],
  shanghai:  [121.4, 31.2],
  chengdu:   [104.1, 30.6],
  guangzhou: [113.3, 23.1],
  xian:      [108.9, 34.3],
  harbin:    [126.5, 45.8],
};

// Not to scale: Vancouver sits in the top corner, and Singapore below China, roughly
// the direction it really is. Each label goes on the side facing into the map.
const DIASPORA = [
  { id: "vancouver", name: "Vancouver", chineseName: "温哥华", lon: 65, lat: 48, label: "right" },
  { id: "singapore", name: "Singapore", chineseName: "新加坡", lon: 104, lat: 16.5, label: "right" },
];

const VIEW = { x0: 62, y0: 14, x1: 138, y1: 54 };
const SVG_W = 960, SVG_H = 580;

// Map labels: dark ink with a light halo, readable on any province colour.
const INK = "#4a3418";
const HALO = "#fbf5ea";
const LABEL_FONT = "'Noto Sans SC', sans-serif";

const LEGEND = [
  { label: "Clickable region", fill: "#c4a868" },
  { label: "Selected", fill: "#8b6a3a" },
  { label: "Taiwan", fill: "#c4a868" },
  { label: "Diaspora city", fill: "#d4b87a", dashed: true },
];

function project(lon, lat) {
  const x = ((lon - VIEW.x0) / (VIEW.x1 - VIEW.x0)) * SVG_W;
  const y = SVG_H - ((lat - VIEW.y0) / (VIEW.y1 - VIEW.y0)) * SVG_H;
  return [x, y];
}

function matchRegion(name) {
  const map = {
    "北京市": "beijing", "上海市": "shanghai",
    "四川省": "chengdu", "广东省": "guangzhou",
    "陕西省": "xian", "黑龙江省": "harbin",
  };
  return map[name] || null;
}

// SVG units per CSS pixel. The map scales with its box, so text drawn at a fixed SVG
// size came out 4-7px on most screens; sizes go through this to stay readable.
function useUnitsPerPx(ref) {
  const [units, setUnits] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // The map keeps its shape, so the tighter side sets the scale.
      if (width && height) setUnits(1 / Math.min(width / SVG_W, height / SVG_H));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return units;
}

export default function MapTab({ onStartLesson, theme = "light", isMobile = false }) {
  const t = themes[theme];
  const styles = makeStyles(t, isMobile);
  const [geoData, setGeoData] = useState(null);
  const [geoFailed, setGeoFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [tooltip, setTooltip] = useState(null);
  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const detailRef = useRef(null);
  const units = useUnitsPerPx(svgRef);
  // `cssPx` CSS pixels in SVG units, but never smaller than the original design (`min`).
  const size = (cssPx, min) => Math.max(min, cssPx * units);

  useEffect(() => {
    let cancelled = false;
    setGeoFailed(false);
    fetch(GEO_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Map data ${r.status}`);
        return r.json();
      })
      .then((data) => !cancelled && setGeoData(data))
      .catch(() => !cancelled && setGeoFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (isMobile && selected) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, isMobile]);

  const region = REGIONS.find(r => r.id === selected);

  function geoToPath(geometry) {
    function ringToD(ring) {
      return ring.map(([lon, lat], i) => {
        const [x, y] = project(lon, lat);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ") + " Z";
    }
    if (geometry.type === "Polygon") return geometry.coordinates.map(ringToD).join(" ");
    if (geometry.type === "MultiPolygon") return geometry.coordinates.flatMap(p => p.map(ringToD)).join(" ");
    return "";
  }

  function getProvinceColor(rid, isMatched) {
    if (!isMatched) {
      return hovered === rid ? "#c8b898" : "#d4c8a8";
    }
    if (selected === rid) return "#8b6a3a";
    if (hovered === rid) return "#b8924a";
    return "#c4a868";
  }

  function handleMouseMove(e, rid, name) {
    const box = wrapRef.current?.getBoundingClientRect();
    if (!box) return;
    setTooltip({ x: e.clientX - box.left, y: e.clientY - box.top, width: box.width, rid });
    setHovered(rid || name);
  }

  function clearHover() {
    setHovered(null);
    setTooltip(null);
  }

  const labelProps = {
    fill: INK,
    stroke: HALO,
    strokeWidth: size(3, 2.5),
    strokeLinejoin: "round",
    paintOrder: "stroke",
    fontFamily: LABEL_FONT,
    fontSize: size(12, 9),
  };
  const tipRegion = !isMobile && tooltip?.rid ? REGIONS.find((r) => r.id === tooltip.rid) : null;

  return (
    <div style={styles.container}>
      {/* Map */}
      <div style={styles.mapWrapper} ref={wrapRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          style={styles.svg}
          onMouseLeave={clearHover}
        >
          {/* Parchment background */}
          <defs>
            <radialGradient id="parchment" gradientUnits="userSpaceOnUse" cx={SVG_W / 2} cy={SVG_H / 2} r={SVG_W * 0.7}>
              <stop offset="0%" stopColor="#f0e4cc" />
              <stop offset="100%" stopColor="#e4d4b0" />
            </radialGradient>
            <filter id="papernoise">
              <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
              <feBlend in="SourceGraphic" mode="multiply" />
            </filter>
          </defs>

          {/* Drawn past the edges so the paper and grid fill the whole panel, not a band across it. */}
          <rect x={-SVG_W} y={-SVG_H} width={SVG_W * 3} height={SVG_H * 3} fill="url(#parchment)" />
          <rect width={SVG_W} height={SVG_H} fill="#c8a860" opacity="0.04" filter="url(#papernoise)" />

          {/* Subtle grid lines like old maps */}
          {Array.from({ length: 22 }, (_, i) => (i - 7) * (SVG_H / 7)).map((y) => (
            <line key={`h${y}`} x1={-SVG_W} y1={y} x2={SVG_W * 2} y2={y} stroke="#c4b088" strokeWidth="0.4" opacity="0.4" />
          ))}
          {Array.from({ length: 34 }, (_, i) => (i - 11) * (SVG_W / 11)).map((x) => (
            <line key={`v${x}`} x1={x} y1={-SVG_H} x2={x} y2={SVG_H * 2} stroke="#c4b088" strokeWidth="0.4" opacity="0.4" />
          ))}

          {/* Province paths */}
          {geoData ? geoData.features.map((f, i) => {
            const name = f.properties?.name || "";
            const rid = matchRegion(name);
            const isMatched = !!rid;
            const pathD = geoToPath(f.geometry);
            if (!pathD) return null;
            return (
              <path
                key={i}
                d={pathD}
                fill={getProvinceColor(rid, isMatched)}
                stroke="#b89860"
                strokeWidth={isMatched ? "1.2" : "0.8"}
                style={{ cursor: isMatched ? "pointer" : "default", transition: "fill 0.2s" }}
                onMouseMove={e => handleMouseMove(e, rid, name)}
                onMouseLeave={clearHover}
                onClick={() => isMatched && setSelected(rid)}
              />
            );
          }) : geoFailed ? (
            <g style={{ cursor: "pointer" }} onClick={() => setAttempt((n) => n + 1)}>
              <text x={SVG_W / 2} y={SVG_H / 2 - 8} fill="#8b6a3a" textAnchor="middle" fontSize={size(15, 18)} fontFamily="Georgia, serif">
                Couldn't load the map.
              </text>
              <text x={SVG_W / 2} y={SVG_H / 2 + size(22, 18)} fill="#8b6a3a" textAnchor="middle" fontSize={size(13, 15)} fontFamily="Georgia, serif" textDecoration="underline">
                Tap to try again
              </text>
            </g>
          ) : (
            <text x={SVG_W / 2} y={SVG_H / 2} fill="#8b6a3a" textAnchor="middle" fontSize={size(15, 18)} fontFamily="Georgia, serif">
              Loading map...
            </text>
          )}

          {/* Taiwan */}
          {(() => {
            const [tx, ty] = project(121.5, 24.0);
            const on = selected === "taipei";
            return (
              <g style={{ cursor: "pointer" }}
                onClick={() => setSelected("taipei")}
                onMouseMove={e => handleMouseMove(e, "taipei", "台灣")}
                onMouseLeave={clearHover}
              >
                <circle cx={tx} cy={ty} r={size(15, 14)}
                  fill={on ? "#8b6a3a" : hovered === "taipei" ? "#b8924a" : "#c4a868"}
                  stroke="#b89860" strokeWidth={size(1.2, 1.5)} />
                <text x={tx} y={ty} dy="0.35em" fontSize={size(11, 9)} fill={on ? "#fff7ec" : "#4a3418"} textAnchor="middle" fontFamily={LABEL_FONT} style={{ pointerEvents: "none" }}>台灣</text>
              </g>
            );
          })()}

          {/* Province name labels */}
          {Object.entries(PROVINCE_CENTROIDS).map(([id, [lon, lat]]) => {
            const [x, y] = project(lon, lat);
            const r = REGIONS.find(r => r.id === id);
            if (!r) return null;
            const on = selected === id;
            return (
              <g key={id} style={{ pointerEvents: "none" }}>
                <circle cx={x} cy={y} r={size(3.5, 5)}
                  fill={on ? "#fff7ec" : "#f5ede0"}
                  stroke={on ? "#8b6a3a" : "#b89860"}
                  strokeWidth={size(1.2, 1.5)} />
                <text x={x} y={y - size(6, 9)} textAnchor="middle" fontWeight={on ? 700 : 500} {...labelProps}>
                  {r.chineseName}
                </text>
              </g>
            );
          })}

          {/* Diaspora cities */}
          {DIASPORA.map(c => {
            const [cx, cy] = project(c.lon, c.lat);
            const on = selected === c.id;
            const r = size(12, 12);
            const gap = r + size(5, 4);
            return (
              <g key={c.id} style={{ cursor: "pointer" }}
                onClick={() => setSelected(c.id)}
                onMouseMove={e => handleMouseMove(e, c.id, c.name)}
                onMouseLeave={clearHover}
              >
                <circle cx={cx} cy={cy} r={r}
                  fill={on ? "#8b6a3a" : hovered === c.id ? "#b8924a" : "#d4b87a"}
                  stroke="#b89860" strokeWidth={size(1.2, 1.5)}
                  strokeDasharray={on ? "none" : `${size(3, 4)} ${size(2, 2)}`} />
                <text x={cx} y={cy} dy="0.35em" fontSize={size(11, 10)} fill={on ? "#fff7ec" : "#6a4a2a"} textAnchor="middle" style={{ pointerEvents: "none" }}>✈</text>
                <text x={c.label === "right" ? cx + gap : cx - gap} y={cy} dy="0.35em" textAnchor={c.label === "right" ? "start" : "end"} fontWeight={on ? 700 : 500} style={{ pointerEvents: "none" }} {...labelProps}>
                  {c.chineseName}
                </text>
              </g>
            );
          })}

          {/* Compass rose */}
          {(() => {
            const cx = SVG_W - 60, cy = SVG_H - 60;
            return (
              <g style={{ pointerEvents: "none" }}>
                <circle cx={cx} cy={cy} r="28" fill="#f0e4cc" stroke="#c4b088" strokeWidth="1" opacity="0.9" />
                <circle cx={cx} cy={cy} r="22" fill="none" stroke="#c4b088" strokeWidth="0.5" />
                <text x={cx} y={cy - 12} fontSize="11" textAnchor="middle" fill="#8b6a3a" fontFamily="Georgia, serif" fontWeight="bold">N</text>
                <text x={cx} y={cy + 18} fontSize="9" textAnchor="middle" fill="#b89860" fontFamily="Georgia, serif">S</text>
                <text x={cx + 14} y={cy + 4} fontSize="9" textAnchor="middle" fill="#b89860" fontFamily="Georgia, serif">E</text>
                <text x={cx - 14} y={cy + 4} fontSize="9" textAnchor="middle" fill="#b89860" fontFamily="Georgia, serif">W</text>
                <line x1={cx} y1={cy - 8} x2={cx} y2={cy + 8} stroke="#8b6a3a" strokeWidth="1.5" />
                <line x1={cx - 8} y1={cy} x2={cx + 8} y2={cy} stroke="#b89860" strokeWidth="1" />
              </g>
            );
          })()}
        </svg>

        {/* Legend and tooltip are HTML on top of the map, so their text stays a normal size. */}
        {!isMobile && (
          <div style={styles.legend}>
            <p style={styles.legendTitle}>Legend</p>
            {LEGEND.map((item) => (
              <div key={item.label} style={styles.legendRow}>
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    background: item.fill,
                    border: `1.5px ${item.dashed ? "dashed" : "solid"} #b89860`,
                    flexShrink: 0,
                  }}
                />
                {item.label}
              </div>
            ))}
            <p style={styles.legendHint}>Hover to preview · click to explore</p>
          </div>
        )}

        {tipRegion && (
          <div
            style={{
              ...styles.tooltip,
              left: tooltip.x + 16 + 190 > tooltip.width ? Math.max(8, tooltip.x - 16 - 190) : tooltip.x + 16,
              top: Math.max(8, tooltip.y - 76),
            }}
          >
            <p style={{ margin: 0, fontFamily: font.cn, fontSize: "16px", fontWeight: 600, color: "#8b6a3a" }}>{tipRegion.chineseName}</p>
            <p style={{ margin: "1px 0 4px", fontSize: "12px", color: "#5e4a30" }}>
              {tipRegion.name} · {REGION_TYPES[tipRegion.type].label}
            </p>
            <p style={{ margin: 0, fontSize: "12px", fontWeight: 600, color: "#8b6a3a" }}>Click to explore →</p>
          </div>
        )}
      </div>

      {/* Detail panel */}
      <div style={styles.detail} ref={detailRef}>
        {/* Every region as a button: readable on a small map, and reachable by keyboard. */}
        <div role="group" aria-label="Regions" style={styles.chips}>
          {REGIONS.map((r) => {
            const on = selected === r.id;
            return (
              <button
                key={r.id}
                className={on ? undefined : "hov"}
                aria-pressed={on}
                onClick={() => setSelected(r.id)}
                style={{
                  ...styles.chip,
                  background: on ? t.accent : t.surface,
                  border: `1px solid ${on ? t.accent : t.border}`,
                  color: on ? t.btnText : t.textSecondary,
                }}
              >
                <span style={{ fontFamily: font.cn, color: on ? t.btnText : t.accent }}>{r.chineseName}</span>
                {r.name}
              </button>
            );
          })}
        </div>

        {!region ? (
          <div style={styles.placeholder}>
            <p style={styles.placeholderIcon}>🗺️</p>
            <p style={styles.placeholderTitle}>Pick a region</p>
            <p style={styles.placeholderText}>
              Choose one above or {isMobile ? "tap" : "click"} the map to explore its accent, culture, and food
            </p>
          </div>
        ) : (
          <div>
            <div style={styles.detailHeader}>
              <span
                style={{
                  ...styles.typeBadge,
                  background: region.type === "mainland" ? t.accentSoft : region.type === "taiwan" ? t.successSoft : "rgba(74,106,191,0.08)",
                  color: region.type === "mainland" ? t.accent : region.type === "taiwan" ? t.success : "#6a8ad8",
                  border: `1px solid ${region.type === "mainland" ? t.accentBorder : region.type === "taiwan" ? t.successBorder : "rgba(74,106,191,0.25)"}`,
                }}
              >
                {REGION_TYPES[region.type].label}
              </span>
            </div>
            <h2 style={styles.detailChinese}>{region.chineseName}</h2>
            <h3 style={styles.detailName}>{region.name}</h3>

            <Section styles={styles} title="🗣️ Accent & Speech">
              <p style={styles.detailText}>{region.accent}</p>
            </Section>
            <Section styles={styles} title="🏮 Culture">
              <p style={styles.detailText}>{region.culture}</p>
            </Section>
            <Section styles={styles} title="💡 Local tip">
              <p style={styles.detailText}>{region.tip}</p>
            </Section>
            <Section styles={styles} title="🍜 Food vocabulary">
              {region.food.map((f, i) => <p key={i} style={{ ...styles.detailText, marginBottom: "4px" }}>• {f}</p>)}
            </Section>
            <Section styles={styles} title="🎭 Scenarios">
              <div style={styles.scenarioList}>
                {region.scenarios.map((s, i) => <span key={i} style={styles.scenarioPill}>{s}</span>)}
              </div>
            </Section>

            <button className="press hov-solid" style={styles.startBtn} onClick={() => onStartLesson(region)}>
              Start lesson in {region.name} →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children, styles }) {
  return (
    <div style={styles.section}>
      <p style={styles.sectionTitle}>{title}</p>
      {children}
    </div>
  );
}

// The map itself keeps its parchment look in both themes; the detail panel follows the app theme.
// On phones the map sits on top and the whole tab scrolls.
function makeStyles(t, isMobile) {
  return {
    container: isMobile
      ? { height: "100%", overflowY: "auto", background: t.bg }
      : { display: "flex", height: "100%", overflow: "hidden" },
    mapWrapper: isMobile
      ? { position: "relative", background: "#e4d4b0", borderBottom: `1px solid ${t.border}` }
      : { position: "relative", flex: "0 0 63%", background: "#e4d4b0", display: "flex", alignItems: "center", justifyContent: "center", borderRight: `1px solid ${t.border}`, overflow: "hidden" },
    svg: { width: "100%", height: isMobile ? "auto" : "100%", display: "block" },
    legend: { position: "absolute", left: "12px", bottom: "12px", background: "rgba(255,247,236,0.95)", border: "1px solid #e8d4a8", borderRadius: "8px", padding: "9px 11px", display: "flex", flexDirection: "column", gap: "5px", pointerEvents: "none" },
    legendTitle: { margin: "0 0 1px", fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#8b6a3a", fontFamily: "Georgia, serif" },
    legendRow: { display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#5e4a30" },
    legendHint: { margin: "2px 0 0", fontSize: "11.5px", fontStyle: "italic", color: "#7a6040" },
    tooltip: { position: "absolute", width: "190px", pointerEvents: "none", background: "#fff7ec", border: "1px solid #e8d4a8", borderRadius: "8px", padding: "8px 11px", boxShadow: "0 4px 14px rgba(74,52,24,0.15)", zIndex: 1 },
    detail: isMobile
      ? { padding: "16px 14px 24px", background: t.bg, scrollMarginTop: "8px" }
      : { flex: 1, overflowY: "auto", padding: "20px", background: t.bg, display: "flex", flexDirection: "column" },
    chips: { display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "16px" },
    chip: { display: "inline-flex", alignItems: "baseline", gap: "5px", padding: "5px 11px", borderRadius: radius.full, fontSize: "12.5px", fontWeight: 500, transition: "background-color 0.15s, border-color 0.15s" },
    placeholder: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "10px", textAlign: "center", padding: isMobile ? "16px" : "24px" },
    placeholderIcon: { fontSize: "40px", margin: 0 },
    placeholderTitle: { fontSize: "16px", fontWeight: 500, color: t.text, margin: 0 },
    placeholderText: { fontSize: "13px", color: t.textMuted, maxWidth: "260px", lineHeight: 1.6, margin: 0 },
    detailHeader: { marginBottom: "8px" },
    typeBadge: { fontSize: "12px", padding: "3px 10px", borderRadius: "20px", fontWeight: 500 },
    detailChinese: { fontSize: "32px", fontFamily: font.cn, color: t.accent, margin: "8px 0 2px", fontWeight: 500, lineHeight: 1 },
    detailName: { fontSize: "18px", color: t.text, fontWeight: 500, margin: "0 0 14px", fontFamily: "Georgia, serif" },
    section: { marginBottom: "10px", padding: "12px 14px", background: t.surface, borderRadius: radius.md, border: `1px solid ${t.border}` },
    sectionTitle: { fontSize: "12px", fontWeight: 600, color: t.textSecondary, margin: "0 0 6px" },
    detailText: { fontSize: "13px", color: t.textSecondary, lineHeight: "1.6", margin: 0 },
    scenarioList: { display: "flex", flexWrap: "wrap", gap: "5px" },
    // Plain tags, not pills: the accent pills above are buttons, and these don't do anything.
    scenarioPill: { fontSize: "12px", padding: "3px 8px", borderRadius: radius.sm, background: t.surfaceAlt, color: t.textSecondary },
    startBtn: { width: "100%", marginTop: "14px", padding: "12px", borderRadius: radius.md, background: t.accent, border: "none", color: t.btnText, fontSize: "14px", fontWeight: 500, cursor: "pointer", fontFamily: "Georgia, serif" },
  };
}
