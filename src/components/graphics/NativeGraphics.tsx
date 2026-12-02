import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

const U = 22;
const ORIGIN_X = 159;
const ORIGIN_Y = 48;

function project(a: number, b: number, z: number): [number, number] {
  const x = ORIGIN_X + (a - b) * U;
  const y = ORIGIN_Y + ((a + b) * U) / 2 - z;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function ptStr(p: [number, number]): string {
  return `${p[0]},${p[1]}`;
}

export const FarmOneSvg: React.FC = () => {
  const gTop0 = project(0, 0, 7);
  const gTop1 = project(6, 0, 7);
  const gTop2 = project(6, 5, 7);
  const gTop3 = project(0, 5, 7);

  const gBot1 = project(6, 0, 0);
  const gBot2 = project(6, 5, 0);
  const gBot3 = project(0, 5, 0);

  const renderGreenhouse = (a0: number, b0: number, a1: number, b1: number, key: string) => {
    const bMid = (b0 + b1) / 2;
    const wallH = 21;
    const ridgeH = 33;
    const baseZ = 7;

    const w1Bot = project(a1, b0, baseZ);
    const w2Bot = project(a1, b1, baseZ);
    const w3Bot = project(a0, b1, baseZ);

    const w0Top = project(a0, b0, wallH);
    const w1Top = project(a1, b0, wallH);
    const w2Top = project(a1, b1, wallH);
    const w3Top = project(a0, b1, wallH);

    const rStart = project(a0, bMid, ridgeH);
    const rEnd = project(a1, bMid, ridgeH);

    return (
      <G key={key}>
        <Polygon points={`${ptStr(w1Bot)} ${ptStr(w2Bot)} ${ptStr(w2Top)} ${ptStr(w1Top)}`} fill="#8CBFA0" stroke="#2A5640" strokeWidth={0.8} />
        <Polygon points={`${ptStr(w1Top)} ${ptStr(rEnd)} ${ptStr(w2Top)}`} fill="#8CBFA0" stroke="#2A5640" strokeWidth={0.8} />
        <Polygon points={`${ptStr(w3Bot)} ${ptStr(w2Bot)} ${ptStr(w2Top)} ${ptStr(w3Top)}`} fill="#5E9477" stroke="#2A5640" strokeWidth={0.8} />
        <Polygon points={`${ptStr(rStart)} ${ptStr(rEnd)} ${ptStr(w2Top)} ${ptStr(w3Top)}`} fill="#BFE3CC" stroke="#2A5640" strokeWidth={0.8} />
        <Polygon points={`${ptStr(rStart)} ${ptStr(rEnd)} ${ptStr(w1Top)} ${ptStr(w0Top)}`} fill="#CFEFE0" stroke="#2A5640" strokeWidth={0.8} />
      </G>
    );
  };

  const renderTank = (a: number, b: number, key: string) => {
    const baseZ = 7;
    const height = 20;
    const r = 10;
    const ry = r / 2;
    const [cx, cyBase] = project(a, b, baseZ);
    const cyTop = cyBase - height;

    return (
      <G key={key}>
        <Path
          d={`M ${cx - r} ${cyTop} L ${cx - r} ${cyBase} A ${r} ${ry} 0 0 0 ${cx + r} ${cyBase} L ${cx + r} ${cyTop} Z`}
          fill="#4E8DB5"
          stroke="#33698A"
          strokeWidth={0.8}
        />
        <Ellipse cx={cx} cy={cyTop} rx={r} ry={ry} fill="#A9D4F0" stroke="#33698A" strokeWidth={0.8} />
        <Ellipse cx={cx} cy={cyTop + 2.5} rx={r - 1.8} ry={ry - 0.9} fill="#6FB0DA" />
      </G>
    );
  };

  return (
    <View style={{ width: '100%', maxWidth: 320, aspectRatio: 340 / 180, alignSelf: 'center' }}>
      <Svg viewBox="0 0 340 180" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Polygon points={`${ptStr(gTop1)} ${ptStr(gTop2)} ${ptStr(gBot2)} ${ptStr(gBot1)}`} fill="#234632" />
        <Polygon points={`${ptStr(gTop2)} ${ptStr(gTop3)} ${ptStr(gBot3)} ${ptStr(gBot2)}`} fill="#1B3827" />
        <Polygon points={`${ptStr(gTop0)} ${ptStr(gTop1)} ${ptStr(gTop2)} ${ptStr(gTop3)}`} fill="#2E5A3F" />
        {renderGreenhouse(0.5, 0.5, 2.3, 2.1, 'gh-1')}
        {renderGreenhouse(3.0, 0.5, 4.8, 2.1, 'gh-2')}
        {renderGreenhouse(0.5, 2.9, 2.3, 4.5, 'gh-3')}
        {renderTank(4.1, 3.3, 'tank-1')}
        {renderTank(4.1, 4.3, 'tank-2')}
      </Svg>
    </View>
  );
};

export const FarmTwoSvg: React.FC = () => {
  const gTop0 = project(0, 0, 7);
  const gTop1 = project(6, 0, 7);
  const gTop2 = project(6, 5, 7);
  const gTop3 = project(0, 5, 7);

  const gBot1 = project(6, 0, 0);
  const gBot2 = project(6, 5, 0);
  const gBot3 = project(0, 5, 0);

  const renderBox = (
    a0: number,
    b0: number,
    a1: number,
    b1: number,
    h: number,
    frontColor: string,
    sideColor: string,
    topColor: string,
    key: string
  ) => {
    const baseZ = 7;
    const topZ = baseZ + h;

    const p1Bot = project(a1, b0, baseZ);
    const p2Bot = project(a1, b1, baseZ);
    const p3Bot = project(a0, b1, baseZ);

    const p0Top = project(a0, b0, topZ);
    const p1Top = project(a1, b0, topZ);
    const p2Top = project(a1, b1, topZ);
    const p3Top = project(a0, b1, topZ);

    return (
      <G key={key}>
        <Polygon points={`${ptStr(p1Bot)} ${ptStr(p2Bot)} ${ptStr(p2Top)} ${ptStr(p1Top)}`} fill={frontColor} stroke="rgba(0,0,0,0.15)" strokeWidth={0.6} />
        <Polygon points={`${ptStr(p3Bot)} ${ptStr(p2Bot)} ${ptStr(p2Top)} ${ptStr(p3Top)}`} fill={sideColor} stroke="rgba(0,0,0,0.15)" strokeWidth={0.6} />
        <Polygon points={`${ptStr(p0Top)} ${ptStr(p1Top)} ${ptStr(p2Top)} ${ptStr(p3Top)}`} fill={topColor} stroke="rgba(0,0,0,0.15)" strokeWidth={0.6} />
      </G>
    );
  };

  const renderTank = (a: number, b: number, key: string) => {
    const baseZ = 7;
    const height = 16;
    const r = 9;
    const ry = r / 2;
    const [cx, cyBase] = project(a, b, baseZ);
    const cyTop = cyBase - height;

    return (
      <G key={key}>
        <Path
          d={`M ${cx - r} ${cyTop} L ${cx - r} ${cyBase} A ${r} ${ry} 0 0 0 ${cx + r} ${cyBase} L ${cx + r} ${cyTop} Z`}
          fill="#3F9C9A"
          stroke="#2C7574"
          strokeWidth={0.8}
        />
        <Ellipse cx={cx} cy={cyTop} rx={r} ry={ry} fill="#9ADAD6" stroke="#2C7574" strokeWidth={0.8} />
        <Ellipse cx={cx} cy={cyTop + 2.2} rx={r - 1.5} ry={ry - 0.75} fill="#58BDB8" />
      </G>
    );
  };

  return (
    <View style={{ width: '100%', maxWidth: 320, aspectRatio: 340 / 180, alignSelf: 'center' }}>
      <Svg viewBox="0 0 340 180" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Polygon points={`${ptStr(gTop1)} ${ptStr(gTop2)} ${ptStr(gBot2)} ${ptStr(gBot1)}`} fill="#3A4A29" />
        <Polygon points={`${ptStr(gTop2)} ${ptStr(gTop3)} ${ptStr(gBot3)} ${ptStr(gBot2)}`} fill="#2E3B20" />
        <Polygon points={`${ptStr(gTop0)} ${ptStr(gTop1)} ${ptStr(gTop2)} ${ptStr(gTop3)}`} fill="#4A5C34" />
        {renderBox(0.6, 0.5, 4.2, 1.0, 6, '#7A5A3A', '#5E4329', '#5FB36A', 'bed-1')}
        {renderBox(0.6, 1.4, 4.2, 1.9, 6, '#7A5A3A', '#5E4329', '#5FB36A', 'bed-2')}
        {renderBox(4.5, 0.5, 5.6, 2.0, 24, '#DAD5C7', '#B7B1A1', '#EFECE2', 'shed')}
        {renderBox(0.6, 2.3, 4.2, 2.8, 6, '#7A5A3A', '#5E4329', '#5FB36A', 'bed-3')}
        {renderBox(0.6, 3.2, 4.2, 3.7, 6, '#7A5A3A', '#5E4329', '#5FB36A', 'bed-4')}
        {renderTank(1, 4.4, 'tank-1')}
        {renderTank(2, 4.4, 'tank-2')}
        {renderTank(3, 4.4, 'tank-3')}
        {renderTank(4, 4.4, 'tank-4')}
      </Svg>
    </View>
  );
};

interface EcGaugeSvgProps {
  ec: number;
  target: number;
  lowLimit: number;
  highLimit: number;
}

export const EcGaugeSvg: React.FC<EcGaugeSvgProps> = ({ ec, target, lowLimit, highLimit }) => {
  const cx = 150;
  const cy = 150;
  const r = 118;
  const minVal = 1.0;
  const maxVal = 2.6;
  const range = maxVal - minVal;

  const getAngle = (val: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, val));
    return Math.PI * (1 - (clamped - minVal) / range);
  };

  const getPoint = (angle: number, radius: number) => ({
    x: cx + radius * Math.cos(angle),
    y: cy - radius * Math.sin(angle),
  });

  const startBg = getPoint(Math.PI, r);
  const endBg = getPoint(0, r);
  const bgPath = `M ${startBg.x} ${startBg.y} A ${r} ${r} 0 0 1 ${endBg.x} ${endBg.y}`;

  const pSafeStart = getPoint(getAngle(lowLimit), r);
  const pSafeEnd = getPoint(getAngle(highLimit), r);
  const safeArc = `M ${pSafeStart.x} ${pSafeStart.y} A ${r} ${r} 0 0 1 ${pSafeEnd.x} ${pSafeEnd.y}`;

  const endVal = getPoint(getAngle(ec), r);
  const valPath = `M ${startBg.x} ${startBg.y} A ${r} ${r} 0 0 1 ${endVal.x} ${endVal.y}`;

  const renderTick = (val: number, stroke: string, strokeWidth = 3, length = 14) => {
    const angle = getAngle(val);
    const pOuter = getPoint(angle, r + 5);
    const pInner = getPoint(angle, r - length);
    return (
      <Line
        key={String(val)}
        x1={pInner.x}
        y1={pInner.y}
        x2={pOuter.x}
        y2={pOuter.y}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
  };

  return (
    <View style={{ width: '100%', maxWidth: 300, aspectRatio: 300 / 178, alignSelf: 'center' }}>
      <Svg viewBox="0 0 300 178" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Path d={bgPath} fill="none" stroke="#E5E7EB" strokeWidth={14} strokeLinecap="round" />
        <Path d={safeArc} fill="none" stroke="#76b82a" strokeWidth={14} opacity={0.3} />
        <Path d={valPath} fill="none" stroke="#15803D" strokeWidth={14} strokeLinecap="round" />
        {renderTick(lowLimit, '#D97706', 3, 12)}
        {renderTick(highLimit, '#D97706', 3, 12)}
        {renderTick(target, '#111827', 4, 16)}
        <SvgText x={24} y={165} fill="#9CA3AF" fontSize={11} fontWeight="600">
          1.0
        </SvgText>
        <SvgText x={264} y={165} fill="#9CA3AF" fontSize={11} fontWeight="600">
          2.6
        </SvgText>
        <SvgText x={cx} y={cy - 12} textAnchor="middle" fill="#111827" fontSize={40} fontWeight="800">
          {ec.toFixed(2)}
        </SvgText>
        <SvgText x={cx} y={cy + 10} textAnchor="middle" fill="#6B7280" fontSize={12} fontWeight="700">
          mS/cm
        </SvgText>
      </Svg>
    </View>
  );
};

interface TrendSparkChartSvgProps {
  values: number[];
  safeMin: number;
  safeMax: number;
  strokeColor: string;
  bandColor: string;
  labels: string[];
  decimals?: number;
  unit?: string;
  showAllDots?: boolean;
}

export const TrendSparkChartSvg: React.FC<TrendSparkChartSvgProps> = ({
  values,
  safeMin,
  safeMax,
  strokeColor,
  bandColor,
  labels,
  decimals = 2,
  unit = '',
  showAllDots = false,
}) => {
  const w = 324;
  const h = 132;
  const padL = 36;
  const padR = 14;
  const padT = 18;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVals = [...values, safeMin, safeMax];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(0.2, rawMax - rawMin);
  const yMin = rawMin - span * 0.2;
  const yMax = rawMax + span * 0.2;
  const yMid = (yMin + yMax) / 2;

  const toY = (v: number) =>
    padT + plotH - ((v - yMin) / Math.max(0.01, yMax - yMin)) * plotH;
  const toX = (idx: number) =>
    padL + (values.length <= 1 ? plotW / 2 : (idx / (values.length - 1)) * plotW);

  const bandTop = toY(safeMax);
  const bandBot = toY(safeMin);
  const lineD = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(' ');

  return (
    <View style={{ width: '100%', aspectRatio: w / h }}>
      <Svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        {/* Y-Axis baseline & grid */}
        <Line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#CBD5E1" strokeWidth={0.8} />
        <Line x1={padL} y1={padT + plotH} x2={w - padR} y2={padT + plotH} stroke="#CBD5E1" strokeWidth={0.8} />
        <Line x1={padL} y1={toY(yMid)} x2={w - padR} y2={toY(yMid)} stroke="#F1F5F9" strokeWidth={0.8} />

        {/* Y-axis min / mid / max labels */}
        <SvgText x={padL - 4} y={padT + 4} fontSize={8.5} fontWeight="700" fill="#64748B" textAnchor="end">
          {yMax.toFixed(decimals)}
        </SvgText>
        <SvgText x={padL - 4} y={toY(yMid) + 3} fontSize={8} fontWeight="600" fill="#94A3B8" textAnchor="end">
          {yMid.toFixed(decimals)}
        </SvgText>
        <SvgText x={padL - 4} y={padT + plotH} fontSize={8.5} fontWeight="700" fill="#64748B" textAnchor="end">
          {yMin.toFixed(decimals)}
        </SvgText>

        {/* Safe Target Band + Numeric Threshold Labels */}
        <Rect
          x={padL}
          y={bandTop}
          width={plotW}
          height={Math.max(4, bandBot - bandTop)}
          rx={3}
          fill={bandColor}
          opacity={0.45}
        />
        <Line x1={padL} y1={bandTop} x2={w - padR} y2={bandTop} stroke={strokeColor} strokeWidth={0.9} strokeDasharray="3 3" opacity={0.65} />
        <Line x1={padL} y1={bandBot} x2={w - padR} y2={bandBot} stroke={strokeColor} strokeWidth={0.9} strokeDasharray="3 3" opacity={0.65} />
        <SvgText x={w - padR} y={Math.max(9, bandTop - 3)} fontSize={8} fontWeight="800" fill={strokeColor} textAnchor="end">
          {`Max ${safeMax.toFixed(decimals)}${unit ? ` ${unit}` : ''}`}
        </SvgText>
        <SvgText x={w - padR} y={Math.min(padT + plotH - 2, bandBot + 9)} fontSize={8} fontWeight="800" fill={strokeColor} textAnchor="end">
          {`Min ${safeMin.toFixed(decimals)}${unit ? ` ${unit}` : ''}`}
        </SvgText>

        {/* Line Series */}
        <Path d={lineD} fill="none" stroke={strokeColor} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />

        {/* Data Dots + Smart Value Labels (all out-of-target + latest dot, or all points when compact <= 5 pts) */}
        {values.map((v, idx) => {
          const cx = toX(idx);
          const cy = toY(v);
          const isOut = v < safeMin - 0.001 || v > safeMax + 0.001;
          const isLast = idx === values.length - 1;
          const dotColor = isOut ? '#DC2626' : strokeColor;
          const shouldLabel = showAllDots || values.length <= 5 || isOut || isLast;
          const placeAbove = idx % 2 === 0 ? cy > padT + 14 : cy > padT + plotH - 18;
          const lblY = placeAbove ? Math.max(10, cy - 7) : Math.min(padT + plotH - 2, cy + 12);
          return (
            <G key={`pt-${idx}`}>
              {isOut && <Ellipse cx={cx} cy={cy} rx={6.2} ry={6.2} fill="#FEE2E2" />}
              <Ellipse cx={cx} cy={cy} rx={isOut || isLast ? 4 : 3.2} ry={isOut || isLast ? 4 : 3.2} fill={dotColor} stroke="#FFFFFF" strokeWidth={1.2} />
              {shouldLabel && (
                <SvgText
                  x={idx === values.length - 1 ? Math.min(w - padR - 2, cx) : idx === 0 ? Math.max(padL + 2, cx) : cx}
                  y={lblY}
                  fontSize={isOut ? 8.8 : 8.2}
                  fontWeight={isOut || isLast ? '800' : '700'}
                  fill={isOut ? '#DC2626' : '#0F172A'}
                  textAnchor={idx === values.length - 1 ? 'end' : idx === 0 ? 'start' : 'middle'}
                >
                  {v.toFixed(decimals)}
                </SvgText>
              )}
            </G>
          );
        })}

        {/* X-Axis Time Labels */}
        {labels.map((lbl, idx) => {
          const lx = padL + (labels.length <= 1 ? plotW / 2 : (idx / (labels.length - 1)) * plotW);
          return (
            <SvgText
              key={`${lbl}-${idx}`}
              x={lx}
              y={h - 5}
              fontSize={8.8}
              fontWeight="700"
              fill="#64748B"
              textAnchor={idx === 0 ? 'start' : idx === labels.length - 1 ? 'end' : 'middle'}
            >
              {lbl}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
};

export interface FarmDesignBlueprintFacility {
  id: string;
  type: string;
  tileX?: number;
  tileY?: number;
  wTiles?: number;
  hTiles?: number;
  hasAttention?: boolean;
}

function isoTileToScreen(
  tx: number,
  ty: number,
  z: number,
  cols: number,
  rows: number
): [number, number] {
  const originX = 540;
  const originY = 115 - (cols + rows - 22) * 5;
  const x = originX + (tx - ty) * 32;
  const y = originY + (tx + ty) * 16 - z;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

export const FarmDesignSvg: React.FC<{
  facilities: FarmDesignBlueprintFacility[];
  gridCols?: number;
  gridRows?: number;
}> = ({ facilities, gridCols: propCols, gridRows: propRows }) => {
  const normalized = facilities.map((fac, idx) => ({
    id: fac.id,
    type: fac.type,
    tileX: fac.tileX ?? (idx % 2) * 5 + 1,
    tileY: fac.tileY ?? Math.floor(idx / 2) * 4 + 1,
    wTiles: fac.wTiles ?? 4,
    hTiles: fac.hTiles ?? 3,
    hasAttention: Boolean(fac.hasAttention),
  }));

  const maxStructureX = normalized.reduce((m, s) => Math.max(m, s.tileX + s.wTiles), 10);
  const maxStructureY = normalized.reduce((m, s) => Math.max(m, s.tileY + s.hTiles), 8);
  const cols = propCols ?? Math.max(12, maxStructureX + 1);
  const rows = propRows ?? Math.max(10, maxStructureY + 1);

  const pTop0 = isoTileToScreen(0, 0, 0, cols, rows);
  const pTop1 = isoTileToScreen(cols, 0, 0, cols, rows);
  const pTop2 = isoTileToScreen(cols, rows, 0, cols, rows);
  const pTop3 = isoTileToScreen(0, rows, 0, cols, rows);
  const slabDepth = 18;
  const pBot1 = isoTileToScreen(cols, 0, -slabDepth, cols, rows);
  const pBot2 = isoTileToScreen(cols, rows, -slabDepth, cols, rows);
  const pBot3 = isoTileToScreen(0, rows, -slabDepth, cols, rows);

  // Tight bounding box across the 2.5D slab and max ridge height so any estate fills the card cleanly
  const topPeak = isoTileToScreen(0, 0, 58, cols, rows);
  const minX = Math.min(pTop3[0], pBot3[0], pTop0[0]) - 18;
  const maxX = Math.max(pTop1[0], pBot1[0], pTop2[0]) + 18;
  const minY = Math.min(topPeak[1], pTop0[1] - 42) - 10;
  const maxY = pBot2[1] + 16;
  const vbW = Math.max(120, maxX - minX);
  const vbH = Math.max(80, maxY - minY);

  // Painter's order from back-top to front-bottom
  const sorted = [...normalized].sort(
    (a, b) => a.tileX + a.tileY + (a.wTiles + a.hTiles) * 0.5 - (b.tileX + b.tileY + (b.wTiles + b.hTiles) * 0.5)
  );

  const renderTree = (key: string, tx: number, ty: number) => {
    const base = isoTileToScreen(tx + 0.5, ty + 0.5, 0, cols, rows);
    const mid = isoTileToScreen(tx + 0.5, ty + 0.5, 14, cols, rows);
    const tip = isoTileToScreen(tx + 0.5, ty + 0.5, 25, cols, rows);
    return (
      <G key={key}>
        <Ellipse cx={base[0]} cy={base[1]} rx={6.5} ry={3.5} fill="rgba(15, 23, 42, 0.14)" />
        <Line x1={base[0]} y1={base[1]} x2={mid[0]} y2={mid[1]} stroke="#78350F" strokeWidth={2.2} />
        <Polygon points={`${base[0] - 7.5},${base[1] - 4} ${base[0] + 7.5},${base[1] - 4} ${mid[0]},${mid[1] - 7}`} fill="#15803D" stroke="#166534" strokeWidth={0.5} />
        <Polygon points={`${mid[0] - 5.5},${mid[1] - 2} ${mid[0] + 5.5},${mid[1] - 2} ${tip[0]},${tip[1]}`} fill="#22C55E" stroke="#15803D" strokeWidth={0.5} />
      </G>
    );
  };

  return (
    <View style={{ width: '100%', height: '100%' }}>
      <Svg
        viewBox={`${minX.toFixed(1)} ${minY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
      >
        <Rect x={minX} y={minY} width={vbW} height={vbH} fill="#F1F5F9" />

        {/* Console Web 2.5D Isometric Ground Slab */}
        <Polygon points={`${ptStr(pTop1)} ${ptStr(pTop2)} ${ptStr(pBot2)} ${ptStr(pBot1)}`} fill="#CBD5E1" stroke="#94A3B8" strokeWidth={0.9} />
        <Polygon points={`${ptStr(pTop3)} ${ptStr(pTop2)} ${ptStr(pBot2)} ${ptStr(pBot3)}`} fill="#94A3B8" stroke="#64748B" strokeWidth={0.9} />
        <Polygon points={`${ptStr(pTop0)} ${ptStr(pTop1)} ${ptStr(pTop2)} ${ptStr(pTop3)}`} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={1.2} />

        {/* Subtle 2-tile Isometric Grid Lines */}
        {Array.from({ length: cols + 1 }).map((_, cx) => {
          if (cx % 2 !== 0) return null;
          const a = isoTileToScreen(cx, 0, 0, cols, rows);
          const b = isoTileToScreen(cx, rows, 0, cols, rows);
          return <Line key={`gx-${cx}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#E2E8F0" strokeWidth={0.7} />;
        })}
        {Array.from({ length: rows + 1 }).map((_, cy) => {
          if (cy % 2 !== 0) return null;
          const a = isoTileToScreen(0, cy, 0, cols, rows);
          const b = isoTileToScreen(cols, cy, 0, cols, rows);
          return <Line key={`gy-${cy}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#E2E8F0" strokeWidth={0.7} />;
        })}

        {/* Concrete Access Roadway across y = 4..5 */}
        {rows >= 6 &&
          Array.from({ length: cols }).map((_, rx) => {
            const rA = isoTileToScreen(rx, 4, 0.5, cols, rows);
            const rB = isoTileToScreen(rx + 1, 4, 0.5, cols, rows);
            const rC = isoTileToScreen(rx + 1, 5, 0.5, cols, rows);
            const rD = isoTileToScreen(rx, 5, 0.5, cols, rows);
            const mA = isoTileToScreen(rx + 0.2, 4.5, 0.6, cols, rows);
            const mB = isoTileToScreen(rx + 0.8, 4.5, 0.6, cols, rows);
            return (
              <G key={`road-${rx}`}>
                <Polygon points={`${ptStr(rA)} ${ptStr(rB)} ${ptStr(rC)} ${ptStr(rD)}`} fill="#E2E8F0" stroke="#CBD5E1" strokeWidth={0.5} />
                <Line x1={mA[0]} y1={mA[1]} x2={mB[0]} y2={mB[1]} stroke="#FFFFFF" strokeWidth={1.3} />
              </G>
            );
          })}

        {renderTree('tr-1', 0.1, 0.1)}
        {renderTree('tr-2', cols - 0.9, 0.1)}
        {renderTree('tr-3', cols - 0.9, rows - 0.9)}
        {rows >= 6 && renderTree('tr-4', 0.1, 4.9)}

        {/* 2.5D Parametric Isometric Structures matching Console Web */}
        {sorted.map((s) => {
          const baseZ = 2;
          const roofStroke = s.hasAttention ? '#F59E0B' : '#38BDF8';

          if (s.type === 'beds') {
            const p0 = isoTileToScreen(s.tileX, s.tileY, 1, cols, rows);
            const p1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, 1, cols, rows);
            const p2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, 1, cols, rows);
            const p3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, 1, cols, rows);
            const chCount = Math.max(3, s.hTiles * 2);
            return (
              <G key={s.id}>
                <Polygon
                  points={`${ptStr(p0)} ${ptStr(p1)} ${ptStr(p2)} ${ptStr(p3)}`}
                  fill="rgba(255, 255, 255, 0.96)"
                  stroke={s.hasAttention ? '#F59E0B' : '#CBD5E1'}
                  strokeWidth={1.3}
                />
                {Array.from({ length: chCount }).map((_, gi) => {
                  const sy = s.tileY + (gi + 0.5) * (s.hTiles / chCount);
                  const gs = isoTileToScreen(s.tileX + 0.12, sy, 2, cols, rows);
                  const ge = isoTileToScreen(s.tileX + s.wTiles - 0.12, sy, 2, cols, rows);
                  return <Line key={`ch-${gi}`} x1={gs[0]} y1={gs[1]} x2={ge[0]} y2={ge[1]} stroke="#E2E8F0" strokeWidth={3.2} strokeLinecap="round" />;
                })}
                {Array.from({ length: s.wTiles * 2 }).map((_, ci) =>
                  Array.from({ length: Math.max(2, s.hTiles * 2) }).map((__, rj) => {
                    const pt = isoTileToScreen(s.tileX + (ci + 0.5) * 0.5, s.tileY + (rj + 0.5) * 0.5, 4.5, cols, rows);
                    return <Circle key={`cr-${ci}-${rj}`} cx={pt[0]} cy={pt[1]} r={3.1} fill={s.hasAttention ? '#F59E0B' : '#10B981'} stroke="#047857" strokeWidth={0.5} />;
                  })
                )}
              </G>
            );
          }

          if (s.type === 'silos' || s.type === 'water_tank') {
            const p0 = isoTileToScreen(s.tileX, s.tileY, 1, cols, rows);
            const p1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, 1, cols, rows);
            const p2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, 1, cols, rows);
            const p3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, 1, cols, rows);
            const t1 = isoTileToScreen(s.tileX + 0.8, s.tileY + s.hTiles / 2, 2, cols, rows);
            const t2 = isoTileToScreen(s.tileX + s.wTiles - 0.8, s.tileY + s.hTiles / 2, 2, cols, rows);
            const sh = 40;
            return (
              <G key={s.id}>
                <Polygon points={`${ptStr(p0)} ${ptStr(p1)} ${ptStr(p2)} ${ptStr(p3)}`} fill="rgba(226, 232, 240, 0.88)" stroke={s.hasAttention ? '#F59E0B' : '#94A3B8'} strokeWidth={1.1} />
                {[t1, t2].map((tb, idx) => (
                  <G key={`tank-${idx}`}>
                    <Ellipse cx={tb[0]} cy={tb[1]} rx={13} ry={6.5} fill="#64748B" opacity={0.35} />
                    <Path
                      d={`M ${tb[0] - 12},${tb[1]} L ${tb[0] - 12},${tb[1] - sh} A 12,6 0 0,1 ${tb[0] + 12},${tb[1] - sh} L ${tb[0] + 12},${tb[1]} A 12,6 0 0,1 ${tb[0] - 12},${tb[1]} Z`}
                      fill="#CBD5E1"
                      stroke="#64748B"
                      strokeWidth={0.8}
                    />
                    <Rect x={tb[0] - 5} y={tb[1] - sh + 2} width={5} height={sh - 3} fill="#F1F5F9" opacity={0.55} />
                    <Ellipse cx={tb[0]} cy={tb[1] - sh} rx={12} ry={6} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={0.8} />
                    <Rect x={tb[0] - 1} y={tb[1] - sh * 0.72} width={2.2} height={sh * 0.62} rx={1} fill={idx === 0 ? '#38BDF8' : '#F59E0B'} />
                  </G>
                ))}
              </G>
            );
          }

          if (s.type === 'headhouse') {
            const hh = 28;
            const p1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, baseZ, cols, rows);
            const p2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, baseZ, cols, rows);
            const p3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, baseZ, cols, rows);
            const w0 = isoTileToScreen(s.tileX, s.tileY, hh, cols, rows);
            const w1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, hh, cols, rows);
            const w2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, hh, cols, rows);
            const w3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, hh, cols, rows);
            return (
              <G key={s.id}>
                <Polygon points={`${ptStr(p1)} ${ptStr(p2)} ${ptStr(w2)} ${ptStr(w1)}`} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={0.9} />
                <Polygon points={`${ptStr(p3)} ${ptStr(p2)} ${ptStr(w2)} ${ptStr(w3)}`} fill="#CBD5E1" stroke="#94A3B8" strokeWidth={0.9} />
                <Polygon points={`${ptStr(w0)} ${ptStr(w1)} ${ptStr(w2)} ${ptStr(w3)}`} fill="#F1F5F9" stroke={s.hasAttention ? '#F59E0B' : '#94A3B8'} strokeWidth={1.1} />
              </G>
            );
          }

          if (s.type === 'controller_station') {
            const c = isoTileToScreen(s.tileX + 0.5, s.tileY + 0.5, baseZ, cols, rows);
            return (
              <G key={s.id}>
                <Circle cx={c[0]} cy={c[1]} r={11} fill="rgba(241, 245, 249, 0.9)" stroke="#10B981" strokeWidth={1.5} />
                <Line x1={c[0]} y1={c[1]} x2={c[0]} y2={c[1] - 18} stroke="#475569" strokeWidth={2.2} />
                <Rect x={c[0] - 8} y={c[1] - 32} width={16} height={14} rx={2.5} fill="#FFFFFF" stroke="#0F172A" strokeWidth={0.9} />
                <Rect x={c[0] - 5} y={c[1] - 29} width={10} height={5} rx={1} fill="#0F2B1D" />
              </G>
            );
          }

          // Venlo Glasshouse / High-Tunnel Polyhouse
          const wallH = 34;
          const ridgeH = 50;
          const p0 = isoTileToScreen(s.tileX, s.tileY, baseZ, cols, rows);
          const p1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, baseZ, cols, rows);
          const p2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, baseZ, cols, rows);
          const p3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, baseZ, cols, rows);
          const w0 = isoTileToScreen(s.tileX, s.tileY, wallH, cols, rows);
          const w1 = isoTileToScreen(s.tileX + s.wTiles, s.tileY, wallH, cols, rows);
          const w2 = isoTileToScreen(s.tileX + s.wTiles, s.tileY + s.hTiles, wallH, cols, rows);
          const w3 = isoTileToScreen(s.tileX, s.tileY + s.hTiles, wallH, cols, rows);
          const midY1 = s.tileY + s.hTiles * 0.25;
          const midY2 = s.tileY + s.hTiles * 0.75;
          const r1s = isoTileToScreen(s.tileX, midY1, ridgeH, cols, rows);
          const r1e = isoTileToScreen(s.tileX + s.wTiles, midY1, ridgeH, cols, rows);
          const r2s = isoTileToScreen(s.tileX, midY2, ridgeH, cols, rows);
          const r2e = isoTileToScreen(s.tileX + s.wTiles, midY2, ridgeH, cols, rows);
          const mast = isoTileToScreen(s.tileX + s.wTiles / 2, s.tileY + s.hTiles / 2, ridgeH + 14, cols, rows);

          return (
            <G key={s.id}>
              <Polygon
                points={`${ptStr(p0)} ${ptStr(p1)} ${ptStr(p2)} ${ptStr(p3)}`}
                fill="rgba(240, 253, 244, 0.78)"
                stroke={s.hasAttention ? '#F59E0B' : '#CBD5E1'}
                strokeWidth={1.1}
              />
              <Polygon points={`${ptStr(p1)} ${ptStr(p2)} ${ptStr(w2)} ${ptStr(w1)}`} fill="rgba(241, 245, 249, 0.68)" stroke="#94A3B8" strokeWidth={0.8} />
              <Polygon points={`${ptStr(p3)} ${ptStr(p2)} ${ptStr(w2)} ${ptStr(w3)}`} fill="rgba(203, 213, 225, 0.74)" stroke="#64748B" strokeWidth={0.8} />
              <Polygon points={`${ptStr(w0)} ${ptStr(w1)} ${ptStr(r1e)} ${ptStr(r1s)}`} fill={s.hasAttention ? 'rgba(254, 243, 199, 0.65)' : 'rgba(186, 230, 253, 0.55)'} stroke={roofStroke} strokeWidth={0.9} />
              <Polygon points={`${ptStr(r1s)} ${ptStr(r1e)} ${ptStr(r2e)} ${ptStr(r2s)}`} fill={s.hasAttention ? 'rgba(253, 230, 138, 0.45)' : 'rgba(224, 242, 254, 0.45)'} stroke={roofStroke} strokeWidth={0.9} />
              <Polygon points={`${ptStr(r2s)} ${ptStr(r2e)} ${ptStr(w2)} ${ptStr(w3)}`} fill={s.hasAttention ? 'rgba(254, 243, 199, 0.65)' : 'rgba(186, 230, 253, 0.55)'} stroke={roofStroke} strokeWidth={0.9} />
              <Circle cx={mast[0]} cy={mast[1]} r={6} fill="#0F172A" stroke={s.hasAttention ? '#F59E0B' : '#10B981'} strokeWidth={1.2} />
              <Circle cx={mast[0]} cy={mast[1]} r={2.2} fill={s.hasAttention ? '#F59E0B' : '#10B981'} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
};
