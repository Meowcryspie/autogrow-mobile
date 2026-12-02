import React from 'react';
import { View } from 'react-native';
import Svg, { Path, Polygon, Ellipse, Line, G, Rect, Text as SvgText } from 'react-native-svg';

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

export const FarmDesignSvg: React.FC<{ facilities: FarmDesignBlueprintFacility[] }> = ({
  facilities,
}) => {
  const w = 320;
  const h = 132;
  const normalized = facilities.map((fac, idx) => ({
    id: fac.id,
    type: fac.type,
    x: fac.tileX ?? (idx % 3) * 5 + 1,
    y: fac.tileY ?? Math.floor(idx / 3) * 4 + 1,
    wt: fac.wTiles ?? 4,
    ht: fac.hTiles ?? 3,
    hasAttention: Boolean(fac.hasAttention),
  }));

  const minX = normalized.length > 0 ? Math.min(...normalized.map((n) => n.x)) : 0;
  const minY = normalized.length > 0 ? Math.min(...normalized.map((n) => n.y)) : 0;
  const maxX = normalized.length > 0 ? Math.max(...normalized.map((n) => n.x + n.wt)) : 12;
  const maxY = normalized.length > 0 ? Math.max(...normalized.map((n) => n.y + n.ht)) : 8;

  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const padX = 18;
  const padY = 14;
  const scale = Math.min((w - padX * 2) / spanX, (h - padY * 2) / spanY);
  const offsetX = (w - spanX * scale) / 2;
  const offsetY = (h - spanY * scale) / 2;

  return (
    <View style={{ width: '100%', height: '100%' }}>
      <Svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <Rect x={0} y={0} width={w} height={h} fill="#0F172A" />
        {/* CAD Site Grid Hairlines */}
        {[0.2, 0.4, 0.6, 0.8].map((r) => (
          <Line key={`gx-${r}`} x1={w * r} y1={0} x2={w * r} y2={h} stroke="#1E293B" strokeWidth={0.8} />
        ))}
        {[0.25, 0.5, 0.75].map((r) => (
          <Line key={`gy-${r}`} x1={0} y1={h * r} x2={w} y2={h * r} stroke="#1E293B" strokeWidth={0.8} />
        ))}

        {normalized.map((item) => {
          const rx = offsetX + (item.x - minX) * scale;
          const ry = offsetY + (item.y - minY) * scale;
          const rw = Math.max(12, item.wt * scale - 2);
          const rh = Math.max(10, item.ht * scale - 2);
          const stroke = item.hasAttention ? '#F59E0B' : '#34D399';

          if (item.type === 'silos' || item.type === 'water_tank') {
            const cy = ry + rh / 2;
            const rTank = Math.min(rw / 4.4, rh / 2.3);
            return (
              <G key={item.id}>
                <Rect x={rx} y={ry} width={rw} height={rh} rx={4} fill="#1E293B" stroke={item.hasAttention ? '#F59E0B' : '#38BDF8'} strokeWidth={1.1} />
                <Ellipse cx={rx + rw * 0.33} cy={cy} rx={rTank} ry={rTank} fill="#0EA5E9" stroke="#BAE6FD" strokeWidth={0.9} />
                <Ellipse cx={rx + rw * 0.68} cy={cy} rx={rTank} ry={rTank} fill="#0284C7" stroke="#BAE6FD" strokeWidth={0.9} />
              </G>
            );
          }

          if (item.type === 'beds') {
            return (
              <G key={item.id}>
                <Rect x={rx} y={ry} width={rw} height={rh} rx={3} fill="#143322" stroke={item.hasAttention ? '#F59E0B' : '#4ADE80'} strokeWidth={1.1} />
                {[0.28, 0.5, 0.72].map((f) => (
                  <Line key={f} x1={rx + 3} y1={ry + rh * f} x2={rx + rw - 3} y2={ry + rh * f} stroke="#4ADE80" strokeWidth={1.2} opacity={0.8} />
                ))}
              </G>
            );
          }

          if (item.type === 'headhouse') {
            return (
              <G key={item.id}>
                <Rect x={rx} y={ry} width={rw} height={rh} rx={3} fill="#334155" stroke={item.hasAttention ? '#F59E0B' : '#94A3B8'} strokeWidth={1.2} />
                <Line x1={rx + 4} y1={ry + 4} x2={rx + rw - 4} y2={ry + rh - 4} stroke="#64748B" strokeWidth={0.8} />
              </G>
            );
          }

          if (item.type === 'polyhouse') {
            return (
              <G key={item.id}>
                <Rect x={rx} y={ry} width={rw} height={rh} rx={6} fill="#164E63" stroke={item.hasAttention ? '#F59E0B' : '#38BDF8'} strokeWidth={1.2} />
                {[0.25, 0.5, 0.75].map((f) => (
                  <Line key={f} x1={rx + rw * f} y1={ry + 2} x2={rx + rw * f} y2={ry + rh - 2} stroke="#7DD3FC" strokeWidth={0.8} opacity={0.75} />
                ))}
              </G>
            );
          }

          return (
            <G key={item.id}>
              <Rect x={rx} y={ry} width={rw} height={rh} rx={3} fill="#14532D" stroke={stroke} strokeWidth={1.2} />
              <Line x1={rx + 2} y1={ry + rh * 0.5} x2={rx + rw - 2} y2={ry + rh * 0.5} stroke="#A7F3D0" strokeWidth={1.1} />
              <Line x1={rx + rw * 0.5} y1={ry + 2} x2={rx + rw * 0.5} y2={ry + rh - 2} stroke="#6EE7B7" strokeWidth={0.8} opacity={0.5} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
};
