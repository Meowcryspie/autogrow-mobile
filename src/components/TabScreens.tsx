import React, { useEffect, useState } from 'react';
import { Linking, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { hasNativeCameraDriver, LATEST_CAMERA_APK_URL } from './QrScannerModal';
import {
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Cpu,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Wifi,
} from 'lucide-react-native';
import * as Updates from 'expo-updates';
import { isGrowFacilityType } from '../types/telemetry';
import type {
  AlarmEvent,
  AttachedController,
  ConnectionMode,
  CropCycleRecord,
  CropRecipe,
  FacilityNode,
  FarmEstate,
  GatewayLicenseInfo,
  GatewayRouteMode,
  GatewayRuntimeStatus,
  HistoricalAlarmRecord,
  IntelliLinkGateway,
  OperatorProfile,
  StandardTimeFilter,
  TelemetryHistoryPoint,
  TelemetryMetrics,
  YieldBatchRecord,
} from '../types/telemetry';
import type { MobileAppRole } from '../utils/authSession';
import type {
  DerivedThresholdBreach,
  RecordHarvestInput,
  UnconfiguredAlarmDevice,
} from '../hooks/useMobileTelemetry';
import { getTimeFilterLabel, getTimeFilterMaxDays } from '../data/farmsSeed';
import { TrendSparkChartSvg } from './graphics/NativeGraphics';
import { calculateHarvestMetrics } from '../utils/qrParser';
import {
  buildCropBatchComparison,
  canonicalizeCropName,
  getControllerSensorSummary,
  normalizeCropKey,
  resolveControllerHardwareContext,
} from '../utils/cropCatalog';
import { mobileStyles as styles } from '../styles/mobileStyles';

const formatCompactK = (val: number): string => {
  if (val >= 1000) return `${Number((val / 1000).toFixed(1))}K`;
  return String(Math.round(val));
};

/* ==================== TAB 1: TRENDS (FILTER IN DOCK + STANDARD TIME WORDING) ==================== */
interface TrendsHubViewProps {
  farms: FarmEstate[];
  selectedFarmId: string;
  timeframe: StandardTimeFilter;
  gateways: IntelliLinkGateway[];
  telemetryHistory?: Record<string, TelemetryHistoryPoint[]>;
  hasRealLiveTelemetry?: boolean;
  liveMetrics?: TelemetryMetrics;
  testGeneratorEnabled?: boolean;
  onInspectFacility: (farmId: string, facilityId: string, controllerId?: string) => void;
}

export const TrendsHubView: React.FC<TrendsHubViewProps> = ({
  farms,
  selectedFarmId,
  timeframe,
  gateways,
  telemetryHistory = {},
  hasRealLiveTelemetry = false,
  liveMetrics,
  testGeneratorEnabled = false,
  onInspectFacility,
}) => {
  const activeFarm = farms.find((f) => f.id === selectedFarmId) || farms[0];

  const growingFacs = activeFarm.facilities.filter((fac) => fac.metrics.ec > 0);
  const ecHist = telemetryHistory.ec || [];
  const phHist = telemetryHistory.ph || [];
  const vpdHist = telemetryHistory.vpd || [];

  const isDemoFarm = activeFarm.id === 'farm-cameron-01';
  const hasLiveTick = Boolean(
    hasRealLiveTelemetry &&
      liveMetrics &&
      (liveMetrics.ec > 0 || liveMetrics.ph > 0 || liveMetrics.vpd > 0)
  );
  const hasTrendData = isDemoFarm || ecHist.length > 0 || hasLiveTick || growingFacs.length > 0;

  const avgEc: number | null = !hasTrendData
    ? null
    : hasLiveTick && liveMetrics!.ec > 0
      ? liveMetrics!.ec
      : ecHist.length > 0
        ? ecHist[ecHist.length - 1].value
        : growingFacs.length > 0
          ? growingFacs.reduce((s, fac) => s + fac.metrics.ec, 0) / growingFacs.length
          : isDemoFarm
            ? 2.0
            : null;
  const avgPh: number | null = !hasTrendData
    ? null
    : hasLiveTick && liveMetrics!.ph > 0
      ? liveMetrics!.ph
      : phHist.length > 0
        ? phHist[phHist.length - 1].value
        : growingFacs.length > 0
          ? growingFacs.reduce((s, fac) => s + fac.metrics.ph, 0) / growingFacs.length
          : isDemoFarm
            ? 5.85
            : null;
  const avgVpd: number | null = !hasTrendData
    ? null
    : hasLiveTick && liveMetrics!.vpd > 0
      ? liveMetrics!.vpd
      : vpdHist.length > 0
        ? vpdHist[vpdHist.length - 1].value
        : growingFacs.length > 0
          ? growingFacs.reduce((s, fac) => s + fac.metrics.vpd, 0) / growingFacs.length
          : isDemoFarm
            ? 1.05
            : null;

  const hasAttn = activeFarm.facilities.some((f) =>
    f.controllers.some((c) => c.status === 'ATTENTION')
  );
  const ecSeries =
    ecHist.length >= 2
      ? ecHist.slice(-14).map((p) => p.value)
      : avgEc === null
        ? []
        : !isDemoFarm
          ? [avgEc, avgEc]
          : timeframe === '24H'
            ? [avgEc - 0.14, avgEc - 0.08, avgEc - 0.02, hasAttn ? 1.32 : avgEc + 0.09, avgEc + 0.03, avgEc - 0.04, avgEc]
            : timeframe === '7D'
              ? [avgEc - 0.22, hasAttn ? 1.34 : avgEc - 0.12, avgEc + 0.08, avgEc + 0.15, avgEc - 0.06, avgEc + 0.04, avgEc]
              : [avgEc - 0.26, avgEc - 0.15, avgEc + 0.11, hasAttn ? 1.36 : avgEc + 0.18, avgEc - 0.05, avgEc + 0.06, avgEc];
  const phSeries =
    phHist.length >= 2
      ? phHist.slice(-14).map((p) => p.value)
      : avgPh === null
        ? []
        : !isDemoFarm
          ? [avgPh, avgPh]
          : timeframe === '24H'
            ? [avgPh - 0.12, avgPh - 0.04, avgPh + 0.05, hasAttn ? 6.28 : avgPh + 0.12, avgPh + 0.04, avgPh - 0.02, avgPh]
            : timeframe === '7D'
              ? [avgPh - 0.18, avgPh - 0.05, avgPh + 0.14, hasAttn ? 6.32 : avgPh + 0.09, avgPh - 0.08, avgPh + 0.03, avgPh]
              : [avgPh - 0.14, avgPh + 0.06, hasAttn ? 6.31 : avgPh + 0.11, avgPh - 0.09, avgPh + 0.05, avgPh + 0.02, avgPh];
  const vpdSeries =
    vpdHist.length >= 2
      ? vpdHist.slice(-14).map((p) => p.value)
      : avgVpd === null
        ? []
        : !isDemoFarm
          ? [avgVpd, avgVpd]
          : timeframe === '24H'
            ? [avgVpd - 0.18, avgVpd - 0.06, avgVpd + 0.14, avgVpd + 0.21, avgVpd + 0.09, avgVpd - 0.03, avgVpd]
            : [avgVpd - 0.12, avgVpd + 0.08, avgVpd + 0.18, avgVpd - 0.05, avgVpd + 0.1, avgVpd + 0.02, avgVpd];

  const timeLabels =
    ecHist.length >= 2
      ? [
        ecHist[0].recorded_at.slice(11, 16),
        `${ecHist.length} SQLite pts${testGeneratorEnabled ? ' (TEST)' : ''}`,
        ecHist[ecHist.length - 1].recorded_at.slice(11, 16),
      ]
      : hasLiveTick
        ? ['Standby', 'Live Pi Stream', 'Now']
        : timeframe === '24H'
          ? ['00:00', '08:00', '16:00', 'Now']
          : timeframe === '7D'
            ? ['7d', '5d', '2d', 'Today']
            : timeframe === '30D'
              ? ['30d', '20d', '10d', 'Today']
              : timeframe === '90D'
                ? ['90d', '60d', '30d', 'Today']
                : ['12m', '8m', '4m', 'Now'];

  const farmGateways = gateways.filter((g) => g.farmId === activeFarm.id);

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D', letterSpacing: 0.4 }}>
            TRENDS & LINK HEALTH
          </Text>
          <Text style={styles.sectionHeading}>{activeFarm.name}</Text>
        </View>
        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#334155', paddingTop: 4 }}>
          {getTimeFilterLabel(timeframe)}
        </Text>
      </View>

      {/* 3 Essential Farm-Specific Charts */}
      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 140 }}>
            EC Conductivity
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: avgEc !== null ? '#15803D' : '#64748B' }}>
            {avgEc !== null ? `${avgEc.toFixed(2)} mS/cm` : '-- mS/cm'}
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          Plant Food Strength in Water · {activeFarm.name} · Target: 1.4 – 2.6 mS
        </Text>
        {ecSeries.length > 0 ? (
          <TrendSparkChartSvg
            values={ecSeries}
            safeMin={1.4}
            safeMax={2.6}
            strokeColor="#15803D"
            bandColor="#BBF7D0"
            labels={timeLabels}
            decimals={2}
            unit="mS"
          />
        ) : (
          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 8, padding: 12, marginTop: 6 }}>
            <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600', textAlign: 'center' }}>
              No live EC readings yet · Pair Pi / enable Test Readings in Profile to verify sensor stream.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 140 }}>
            pH Acidity Drift
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: avgPh !== null ? '#0284C7' : '#64748B' }}>
            {avgPh !== null ? `${avgPh.toFixed(2)} pH` : '-- pH'}
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          How easily roots absorb food · Safe Band: 5.5 – 6.2 pH
        </Text>
        {phSeries.length > 0 ? (
          <TrendSparkChartSvg
            values={phSeries}
            safeMin={5.5}
            safeMax={6.2}
            strokeColor="#0284C7"
            bandColor="#BAE6FD"
            labels={timeLabels}
            decimals={2}
            unit="pH"
          />
        ) : (
          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 8, padding: 12, marginTop: 6 }}>
            <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600', textAlign: 'center' }}>
              No live pH readings yet · Waiting for IntelliLink Pi telemetry.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 150 }}>
            Vapor Pressure Deficit (VPD)
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: avgVpd !== null ? '#D97706' : '#64748B' }}>
            {avgVpd !== null ? `${avgVpd.toFixed(2)} kPa` : '-- kPa'}
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          How fast leaves pull water & breathe · Ideal: 0.8 – 1.2 kPa
        </Text>
        {vpdSeries.length > 0 ? (
          <TrendSparkChartSvg
            values={vpdSeries}
            safeMin={0.8}
            safeMax={1.2}
            strokeColor="#D97706"
            bandColor="#FDE68A"
            labels={timeLabels}
            decimals={2}
            unit="kPa"
          />
        ) : (
          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 8, padding: 12, marginTop: 6 }}>
            <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600', textAlign: 'center' }}>
              No live VPD readings yet · Waiting for IntelliLink Pi telemetry.
            </Text>
          </View>
        )}
      </View>

      {/* IntelliLink Connection Schematic by Physical Port (IP hidden inside Config) */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 6 }]}>
          <Activity size={16} color="#15803D" />
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827' }}>
            IntelliLink Port Connections
          </Text>
        </View>
        <Text style={[styles.mutedSmall, { marginBottom: 10 }]}>
          Devices attached by port on {activeFarm.name} (network IP kept inside Config)
        </Text>

        {farmGateways.length === 0 && (
          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 8, padding: 12 }}>
            <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600', textAlign: 'center' }}>
              No IntelliLink gateways paired to {activeFarm.name} yet.
            </Text>
          </View>
        )}

        {farmGateways.map((gw) => {
          const links: {
            facilityId: string;
            facilityName: string;
            ctrl: FacilityNode['controllers'][number];
          }[] = [];
          activeFarm.facilities.forEach((fac) =>
            fac.controllers.forEach((c) => {
              if (c.intelliLinkId === gw.id) {
                links.push({ facilityId: fac.id, facilityName: fac.name, ctrl: c });
              }
            })
          );
          const hasIssue =
            gw.status === 'OFFLINE' || links.some((l) => l.ctrl.status === 'ATTENTION');

          return (
            <View
              key={gw.id}
              style={{
                borderWidth: 1,
                borderColor: hasIssue ? '#F59E0B' : '#E5E7EB',
                backgroundColor: hasIssue ? '#FFFBEB' : '#F8FAFC',
                borderRadius: 10,
                padding: 10,
                marginBottom: 8,
                gap: 6,
              }}
            >
              <View style={styles.rowBetweenCenter}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827', flex: 1, minWidth: 150 }}>
                  {gw.name} ({gw.id})
                </Text>
                <View
                  style={[
                    styles.pillBadge,
                    { backgroundColor: gw.status === 'ONLINE' ? '#DCFCE7' : '#FEE2E2' },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillBadgeText,
                      { color: gw.status === 'ONLINE' ? '#15803D' : '#DC2626' },
                    ]}
                  >
                    {gw.status}
                  </Text>
                </View>
              </View>

              {links.map((l) => {
                const isErr = l.ctrl.status === 'ATTENTION';
                return (
                  <TouchableOpacity
                    key={l.ctrl.id}
                    onPress={() => onInspectFacility(activeFarm.id, l.facilityId, l.ctrl.id)}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingLeft: 10,
                      paddingVertical: 4,
                      borderLeftWidth: 2,
                      borderLeftColor: isErr ? '#DC2626' : '#15803D',
                    }}
                  >
                    <Text style={{ fontSize: 11.5, color: '#334155', flex: 1 }}>
                      └─ {l.ctrl.usbPort} ──▶ {l.ctrl.serial} ({l.facilityName})
                    </Text>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '800',
                        color: isErr ? '#DC2626' : '#15803D',
                      }}
                    >
                      {isErr ? 'ISSUE ›' : 'OK ›'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
      </View>
    </View>
  );
};

/* ==================== TAB 2: YIELD OVERVIEW (TAP CARD TO EXPAND/HIGHLIGHT -> OPEN CROP PAGE) ==================== */
interface YieldTabViewProps {
  farms: FarmEstate[];
  selectedFarmId: string;
  cropFilter: string;
  timeframe: StandardTimeFilter;
  batches: YieldBatchRecord[];
  onOpenCropDetail: (cropName: string) => void;
}

export const YieldTabView: React.FC<YieldTabViewProps> = ({
  farms,
  selectedFarmId,
  cropFilter,
  timeframe,
  batches,
  onOpenCropDetail,
}) => {
  const [expandedCrops, setExpandedCrops] = useState<Record<string, boolean>>({});

  const selectedFarm = farms.find((f) => f.id === selectedFarmId) || farms[0];
  const maxDays = getTimeFilterMaxDays(timeframe);
  const isWithinPeriod = (isoDate: string): boolean => {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return true;
    const ageDays = Math.max(0, (Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
    return ageDays <= maxDays;
  };

  const farmBatchesAll = batches.filter((b) => b.farmId === selectedFarm.id);
  const periodBatches = farmBatchesAll.filter((b) => isWithinPeriod(b.harvestDate));
  const growFacilities = selectedFarm.facilities.filter((fac) => isGrowFacilityType(fac.type));

  // Deduplicate crops by normalized cropKey so typos/case never create split Yield cards
  const cropMap = new Map<string, string>();
  const registerCanonicalCrop = (raw?: string) => {
    if (!raw || !raw.trim()) return;
    const { cropName, cropKey } = canonicalizeCropName(raw);
    if (cropKey && !cropMap.has(cropKey)) cropMap.set(cropKey, cropName);
  };
  for (const fac of growFacilities) {
    registerCanonicalCrop(fac.crop);
    (fac.crops || []).forEach(registerCanonicalCrop);
    for (const ctrl of fac.controllers) {
      registerCanonicalCrop(ctrl.crop);
      (ctrl.crops || []).forEach(registerCanonicalCrop);
    }
  }
  farmBatchesAll.forEach((b) => registerCanonicalCrop(b.crop));
  const farmCropOptions = Array.from(cropMap.values());

  const effectiveCrops =
    cropFilter === 'ALL'
      ? farmCropOptions
      : farmCropOptions.filter(
        (c) =>
          normalizeCropKey(c) === normalizeCropKey(cropFilter) ||
          c.toLowerCase().includes(cropFilter.toLowerCase().split(' ')[0])
      );
  const displayCrops =
    effectiveCrops.length > 0 ? effectiveCrops : cropFilter !== 'ALL' ? [cropFilter] : [];

  const yieldTrendLabels =
    timeframe === '24H'
      ? ['00:00', '12:00', 'Now']
      : timeframe === '7D'
        ? ['7d', '4d', 'Today']
        : timeframe === '30D'
          ? ['W1', 'W2', 'W3', 'Now']
          : ['P1', 'P2', 'P3', 'Now'];

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D', letterSpacing: 0.4 }}>
            {cropFilter === 'ALL' ? 'YIELD & CALCULATOR' : `YIELD · ${cropFilter.toUpperCase()}`}
          </Text>
          <Text style={styles.sectionHeading}>{selectedFarm.name}</Text>
        </View>
        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#334155', paddingTop: 4 }}>
          {getTimeFilterLabel(timeframe)}
        </Text>
      </View>

      {/* Per-Crop Cards: Collapsed White by Default · Tap Card to Expand & Highlight Green · Button Opens Crop Records */}
      {displayCrops.length === 0 && (
        <View style={[styles.whiteCard, { alignItems: 'center', paddingVertical: 20, gap: 6 }]}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' }}>
            No Crops Registered on {selectedFarm.name} Yet
          </Text>
          <Text style={[styles.mutedSmall, { textAlign: 'center' }]}>
            Open Farms › Add a Facility › open Device Link › attach a controller and type any crop(s) it monitors. Your live Yield tracker will appear here automatically.
          </Text>
        </View>
      )}

      {displayCrops.map((cropName) => {
        const comp = buildCropBatchComparison(batches, selectedFarm.id, cropName, maxDays);
        const cropBatchesPeriod = comp.batches;
        const totalKgCrop = cropBatchesPeriod.reduce((s, b) => s + b.totalKg, 0);
        const meanCropDensity =
          cropBatchesPeriod.length > 0
            ? cropBatchesPeriod.reduce((s, b) => s + b.yieldDensity, 0) / cropBatchesPeriod.length
            : 0;
        const avgCropGradeA =
          cropBatchesPeriod.length > 0
            ? (
              cropBatchesPeriod.reduce((s, b) => s + b.gradeAPercent, 0) / cropBatchesPeriod.length
            ).toFixed(1)
            : '0.0';
        const isExpanded = Boolean(expandedCrops[cropName]);

        const baseSeries =
          cropBatchesPeriod.length >= 2
            ? [...cropBatchesPeriod].reverse().map((b) => b.yieldDensity)
            : cropBatchesPeriod.length === 1
              ? [meanCropDensity, meanCropDensity]
              : [];
        const cropLabels =
          cropBatchesPeriod.length >= 2
            ? [...cropBatchesPeriod].reverse().map((b) => b.harvestDate.slice(5))
            : yieldTrendLabels.slice(0, baseSeries.length);

        const targetLow = Number((meanCropDensity * 0.88).toFixed(1));
        const targetHigh = Number((meanCropDensity * 1.08).toFixed(1));
        const linkedGrowRooms = growFacilities.filter((fac) => {
          const allFacCrops = [
            fac.crop,
            ...(fac.crops || []),
            ...fac.controllers.flatMap((c) => [c.crop, ...(c.crops || [])]),
          ]
            .filter(Boolean)
            .map((x) => normalizeCropKey(x));
          return allFacCrops.includes(normalizeCropKey(cropName));
        });
        const linkedAllCtrls = linkedGrowRooms.flatMap((fac) => fac.controllers);
        const linkedDosingCtrls = linkedAllCtrls.filter((c) => c.model !== 'IntelliClimate Pro');
        const hasSharedController = linkedAllCtrls.some((c) => (c.crops || []).length > 1);
        const climateCtrls = linkedGrowRooms.flatMap((fac) =>
          resolveControllerHardwareContext(
            selectedFarm,
            fac,
            fac.controllers[0],
            cropName
          ).climateCtrl || []
        );
        const hasSharedClimate = climateCtrls.length > 0;

        return (
          <View
            key={cropName}
            style={[styles.whiteCard, isExpanded && styles.listCardSelected]}
          >
            <TouchableOpacity
              onPress={() =>
                setExpandedCrops((prev) => ({ ...prev, [cropName]: !prev[cropName] }))
              }
              activeOpacity={0.85}
              style={{ gap: 8 }}
            >
              <View style={styles.rowBetweenCenter}>
                <View style={[styles.rowGap8, { flex: 1, minWidth: 140 }]}>
                  <TrendingUp size={16} color="#15803D" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
                      {cropName}
                    </Text>
                    <Text style={styles.mutedSmall}>
                      {cropBatchesPeriod.length}{' '}
                      {cropBatchesPeriod.length === 1 ? 'record' : 'records'}
                      {linkedDosingCtrls.length > 0
                        ? ` · ${linkedDosingCtrls.map((c) => c.serial).join(', ')} · EC ${linkedGrowRooms[0].metrics.ec.toFixed(2)}`
                        : ''}
                    </Text>
                    {(comp.bestBatch || hasSharedClimate || hasSharedController) && (
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#0369A1', marginTop: 2 }}>
                        {comp.bestBatch ? `Best: ${comp.bestBatch.yieldDensity} kg/m²` : ''}
                        {comp.deltaPct > 0 ? ` (+${comp.deltaPct}%)` : ''}
                        {hasSharedClimate ? `${comp.bestBatch ? ' · ' : ''}Shared Climate` : ''}
                        {hasSharedController ? ' · Shared Multi-Crop Unit' : ''}
                      </Text>
                    )}
                  </View>
                </View>
                <ChevronDown
                  size={17}
                  color={isExpanded ? '#15803D' : '#4B5563'}
                  style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
                />
              </View>

              {isExpanded && (
                <View style={{ gap: 8, marginTop: 4 }}>
                  <View style={styles.kpiRow3}>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>Harvest (kg)</Text>
                      <Text style={styles.kpiValue}>{formatCompactK(totalKgCrop)}</Text>
                    </View>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>Density (kg/m²)</Text>
                      <Text style={styles.kpiValue}>{meanCropDensity.toFixed(1)}</Text>
                    </View>
                    <View style={styles.kpiCard}>
                      <Text style={styles.kpiLabel}>Grade A (%)</Text>
                      <Text style={[styles.kpiValue, { color: '#15803D' }]}>{avgCropGradeA}</Text>
                    </View>
                  </View>

                  {baseSeries.length >= 2 ? (
                    <>
                      <Text style={styles.monoSmall}>
                        Output Trend ({getTimeFilterLabel(timeframe)}) · Target: {targetLow}–{targetHigh} kg/m²
                      </Text>
                      <TrendSparkChartSvg
                        values={baseSeries}
                        safeMin={targetLow}
                        safeMax={targetHigh}
                        strokeColor="#15803D"
                        bandColor="#BBF7D0"
                        labels={cropLabels}
                        decimals={1}
                        unit="kg/m²"
                        showAllDots
                      />
                    </>
                  ) : (
                    <Text style={styles.mutedSmall}>
                      No harvest batches logged for {cropName} yet — open Crop Records to record your first harvest.
                    </Text>
                  )}
                </View>
              )}
            </TouchableOpacity>

            <View
              style={[
                styles.farmCardFooter,
                { marginTop: 10, justifyContent: 'flex-end' },
              ]}
            >
              <TouchableOpacity
                onPress={() => onOpenCropDetail(cropName)}
                style={styles.drillBadge}
              >
                <Text style={styles.drillBadgeText}>Open Crop Records</Text>
                <ChevronRight size={12} color="#34D399" />
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
};

/* ==================== SUB-SCREEN: CROP YIELD RECORDS, AI RECIPES & RECORD CREATOR ==================== */
interface YieldCropDetailViewProps {
  farm: FarmEstate;
  cropName: string;
  timeframe: StandardTimeFilter;
  batches: YieldBatchRecord[];
  cropRecipes: CropRecipe[];
  cropCycles?: CropCycleRecord[];
  showRecorder: boolean;
  onToggleRecorder: (open: boolean) => void;
  onAddBatch: (input: RecordHarvestInput) => { ok: true } | { ok: false; error: string };
  onUpdateBatch: (
    batchId: string,
    updates: { crop: string; totalKg: number; areaSqM: number; gradeAPercent: number }
  ) => void;
  onDeleteBatch: (batchId: string) => void;
  onApplyRecipe: (farmId: string, facilityId: string, recipe: CropRecipe) => void;
  onApplyWinningBatch?: (farmId: string, facilityId: string, batch: YieldBatchRecord) => void;
}

export const YieldCropDetailView: React.FC<YieldCropDetailViewProps> = ({
  farm,
  cropName,
  timeframe,
  batches,
  cropRecipes,
  cropCycles = [],
  showRecorder,
  onToggleRecorder,
  onAddBatch,
  onUpdateBatch,
  onDeleteBatch,
  onApplyRecipe,
  onApplyWinningBatch,
}) => {
  const maxDays = getTimeFilterMaxDays(timeframe);
  const growFacilities = farm.facilities.filter((f) => isGrowFacilityType(f.type));
  const facilityPool = growFacilities.length > 0 ? growFacilities : farm.facilities;
  const controllerChoices = facilityPool.flatMap<{
    key: string;
    fac: FacilityNode;
    ctrl?: AttachedController;
  }>((fac) => {
    if (fac.controllers.length === 0) {
      return [{ key: `${fac.id}::none`, fac, ctrl: undefined }];
    }
    return fac.controllers.map((ctrl) => ({
      key: `${fac.id}::${ctrl.id}`,
      fac,
      ctrl,
    }));
  });
  const cropKeyTarget = normalizeCropKey(cropName);
  const matchingChoices = controllerChoices.filter(({ fac, ctrl }) => {
    const crops = [
      ctrl?.crop,
      ...(ctrl?.crops || []),
      fac.crop,
      ...(fac.crops || []),
    ]
      .filter(Boolean)
      .map((x) => normalizeCropKey(x));
    return crops.includes(cropKeyTarget);
  });
  const scopedChoices =
    matchingChoices.length > 0 ? matchingChoices : controllerChoices;
  const defaultChoice = scopedChoices[0];

  const [showAiRecipes, setShowAiRecipes] = useState(false);
  const [recipeTargetFacId, setRecipeTargetFacId] = useState(defaultChoice?.fac.id || '');
  const [appliedRecipeMsg, setAppliedRecipeMsg] = useState<string | null>(null);
  const [appliedWinMsg, setAppliedWinMsg] = useState<string | null>(null);

  const [selectedSourceKey, setSelectedSourceKey] = useState(defaultChoice?.key || '');
  const activeChoice =
    scopedChoices.find((c) => c.key === selectedSourceKey) || defaultChoice;
  const selectedFac = activeChoice?.fac || facilityPool[0];
  const selectedCtrl = activeChoice?.ctrl;
  const selectedSensorInfo = selectedCtrl ? getControllerSensorSummary(selectedCtrl) : null;
  const hwCtx = selectedFac && selectedCtrl
    ? resolveControllerHardwareContext(farm, selectedFac, selectedCtrl, cropName)
    : undefined;
  const activeCycle = cropCycles.find(
    (cy) =>
      cy.status === 'ACTIVE' &&
      (!selectedCtrl || cy.controller_serial === selectedCtrl.serial) &&
      (cy.crop_key === cropKeyTarget || cy.crop_name.toLowerCase() === cropName.toLowerCase())
  );

  const isDemoFarm = farm.id === 'farm-cameron-01';
  const hasTelemetry =
    isDemoFarm ||
    Boolean(selectedFac && selectedFac.metrics.ec > 0) ||
    Boolean(activeCycle && (activeCycle.summary?.avg_ec || 0) > 0);
  const cycleDaysAuto = activeCycle?.summary?.days_elapsed ?? (isDemoFarm ? 45 : 1);
  const areaSqMAuto = selectedCtrl?.areaSqM || activeCycle?.area_sqm || selectedFac?.areaSqM || 200;
  const avgEcAuto = activeCycle?.summary?.avg_ec ?? (selectedFac?.metrics.ec || (isDemoFarm ? 2.2 : 0));
  const avgPhAuto = activeCycle?.summary?.avg_ph ?? (selectedFac?.metrics.ph || (isDemoFarm ? 5.8 : 0));
  const avgVpdAuto = activeCycle?.summary?.avg_vpd ?? (selectedFac?.metrics.vpd || (isDemoFarm ? 1.15 : 0));
  const avgVwcAuto = activeCycle?.summary?.avg_vwc ?? (selectedFac?.metrics.vwc || (isDemoFarm ? 64.0 : 0));
  const avgTempAuto = activeCycle?.summary?.avg_temp_air ?? (hasTelemetry ? 24.0 : 0);
  const inTargetAuto = activeCycle?.summary?.in_target_pct ?? (hasTelemetry ? 94.5 : 0);
  const doseAAuto = selectedSensorInfo?.isClimateOnly ? 0 : activeCycle?.summary?.dose_a_count ?? (isDemoFarm ? 180 : 0);
  const doseBAuto = selectedSensorInfo?.isClimateOnly ? 0 : activeCycle?.summary?.dose_b_count ?? (isDemoFarm ? 180 : 0);
  const doseAcidAuto = selectedSensorInfo?.isClimateOnly ? 0 : activeCycle?.summary?.dose_acid_count ?? (isDemoFarm ? 40 : 0);
  const totalDosesAuto = selectedSensorInfo?.isClimateOnly
    ? 0
    : activeCycle?.summary?.total_doses ?? doseAAuto + doseBAuto + doseAcidAuto;
  const targetEcAuto = activeCycle?.target_ec ?? (selectedFac?.metrics.targetEc || (isDemoFarm ? 2.2 : 0));
  const targetPhAuto = activeCycle?.target_ph ?? (selectedFac?.metrics.targetPh || (isDemoFarm ? 5.8 : 0));

  const envSnapshot = selectedFac
    ? !hasTelemetry
      ? 'No live telemetry captured yet (Connect Pi / enable Test Readings to link sensor readings)'
      : selectedSensorInfo?.isClimateOnly
        ? `Air Temp ${avgTempAuto.toFixed(1)}°C · VPD ${avgVpdAuto.toFixed(2)} kPa (${selectedCtrl?.serial}) · Misters/Fans`
        : `EC ${avgEcAuto.toFixed(2)} · pH ${avgPhAuto.toFixed(2)} · VPD ${avgVpdAuto.toFixed(2)}${hwCtx?.climateCtrl ? ` (${hwCtx.climateCtrl.serial})` : ''} · ${totalDosesAuto} doses`
    : undefined;

  const [facilityName, setFacilityName] = useState(
    selectedFac?.name || farm.name
  );
  const [batchCode, setBatchCode] = useState('');
  const [totalKgInput, setTotalKgInput] = useState('1200');
  const [areaInput, setAreaInput] = useState(String(areaSqMAuto));
  const [cycleInput, setCycleInput] = useState(String(cycleDaysAuto));
  const [gradeAKgInput, setGradeAKgInput] = useState('1140');
  const [brixInput, setBrixInput] = useState('8.2');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setAreaInput(String(areaSqMAuto));
    setCycleInput(String(cycleDaysAuto));
  }, [selectedSourceKey, cropName, areaSqMAuto, cycleDaysAuto]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKg, setEditKg] = useState('');
  const [editArea, setEditArea] = useState('');

  const matchedRecipes = cropRecipes.filter((rec) => {
    const firstWord = cropName.toLowerCase().split(' ')[0];
    return (
      normalizeCropKey(rec.crop) === cropKeyTarget ||
      rec.crop.toLowerCase().includes(firstWord) ||
      cropName.toLowerCase().includes(rec.crop.toLowerCase().split(' ')[0])
    );
  });
  const cropSpecificRecipes =
    matchedRecipes.length > 0 ? matchedRecipes : cropRecipes.slice(0, 1);

  const comparison = buildCropBatchComparison(batches, farm.id, cropName, maxDays);
  const cropBatches = comparison.batches;

  const totalKgCrop = cropBatches.reduce((s, b) => s + b.totalKg, 0);
  const meanCropDensity =
    cropBatches.length > 0
      ? cropBatches.reduce((s, b) => s + b.yieldDensity, 0) / cropBatches.length
      : 0;
  const avgCropGradeA =
    cropBatches.length > 0
      ? (cropBatches.reduce((s, b) => s + b.gradeAPercent, 0) / cropBatches.length).toFixed(1)
      : '0.0';

  const previewCalc = calculateHarvestMetrics({
    totalKg: parseFloat(totalKgInput) || 0,
    areaSqM: parseFloat(areaInput) || 1,
    cycleDays: parseFloat(cycleInput) || 1,
    gradeAKg: parseFloat(gradeAKgInput) || 0,
  });
  const previewDosesPerKg =
    previewCalc.totalKg > 0 ? (totalDosesAuto / previewCalc.totalKg).toFixed(2) : '0.00';

  const handleSaveBatch = () => {
    setErrMsg(null);
    const res = onAddBatch({
      batchCode,
      cycleId: activeCycle?.cycle_id,
      farmId: farm.id,
      facilityId: selectedFac?.id,
      facilityName: selectedFac?.name || facilityName,
      controllerSerial: selectedCtrl?.serial,
      climateSerial: hwCtx?.climateCtrl?.serial || activeCycle?.climate_serial,
      sharedClimateWith: hwCtx?.sharedClimateWith.join(', ') || undefined,
      sharedDosingWith: hwCtx?.sharedControllerWith.join(', ') || undefined,
      crop: cropName,
      startedAt: activeCycle?.started_at,
      totalKg: parseFloat(totalKgInput) || 0,
      areaSqM: parseFloat(areaInput) || 0,
      cycleDays: parseFloat(cycleInput) || cycleDaysAuto,
      gradeAKg: parseFloat(gradeAKgInput) || 0,
      avgBrix: parseFloat(brixInput) || 7.5,
      targetEc: targetEcAuto,
      targetPh: targetPhAuto,
      avgEc: avgEcAuto,
      avgPh: avgPhAuto,
      avgVpd: avgVpdAuto,
      avgVwc: avgVwcAuto,
      avgTempAir: avgTempAuto,
      inTargetPct: inTargetAuto,
      doseACount: doseAAuto,
      doseBCount: doseBAuto,
      doseAcidCount: doseAcidAuto,
      totalDoses: totalDosesAuto,
      envSummary: envSnapshot,
    });
    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    setBatchCode('');
    onToggleRecorder(false);
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D', letterSpacing: 0.4 }}>
            {farm.name}
          </Text>
          <Text style={styles.sectionHeading}>{cropName}</Text>
        </View>
        <View style={[styles.rowGap8, { flexWrap: 'wrap', paddingTop: 2 }]}>
          <TouchableOpacity
            onPress={() => setShowAiRecipes((v) => !v)}
            style={styles.crumbChip}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Sparkles size={12} color="#15803D" />
              <Text style={[styles.crumbChipText, { color: '#15803D' }]}>
                {showAiRecipes ? 'Hide AI' : 'AI'}
              </Text>
            </View>
          </TouchableOpacity>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#334155' }}>
            {getTimeFilterLabel(timeframe)}
          </Text>
        </View>
      </View>

      {showAiRecipes && (
        <View style={[styles.whiteCard, { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4', gap: 8 }]}>
          <View style={styles.rowGap8}>
            <Sparkles size={15} color="#15803D" />
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#14532D' }}>
              AI Crop Feeding Recipes ({cropName})
            </Text>
          </View>
          <View style={styles.presetRow}>
            {facilityPool.slice(0, 4).map((fac) => {
              const active = fac.id === (recipeTargetFacId || facilityPool[0]?.id);
              return (
                <TouchableOpacity
                  key={fac.id}
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                  onPress={() => setRecipeTargetFacId(fac.id)}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {fac.name.split('·')[0].trim()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {appliedRecipeMsg && <Text style={styles.successText}>{appliedRecipeMsg}</Text>}
          {cropSpecificRecipes.map((rec) => (
            <View
              key={rec.id}
              style={{
                borderWidth: 1,
                borderColor: '#BBF7D0',
                backgroundColor: '#FFFFFF',
                borderRadius: 10,
                padding: 10,
                gap: 4,
              }}
            >
              <View style={styles.rowBetweenCenter}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1 }}>
                  {rec.crop}
                </Text>
                <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
                    {rec.stage.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.mutedSmall}>{rec.note}</Text>
              <View style={[styles.rowBetweenCenter, { marginTop: 4 }]}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A', flex: 1 }}>
                  EC {rec.targetEc.toFixed(1)} · pH {rec.targetPh.toFixed(1)} · VPD {rec.targetVpd.toFixed(2)}
                </Text>
                <TouchableOpacity
                  style={styles.smallPulseBtn}
                  onPress={() => {
                    const targetFac =
                      farm.facilities.find((f) => f.id === recipeTargetFacId) ||
                      farm.facilities[0];
                    if (!targetFac) return;
                    onApplyRecipe(farm.id, targetFac.id, rec);
                    setAppliedRecipeMsg(
                      `Applied ${rec.stage} recipe (${rec.targetEc.toFixed(1)} mS / pH ${rec.targetPh.toFixed(1)}) to ${targetFac.name.split('·')[0].trim()}`
                    );
                  }}
                >
                  <Text style={styles.smallPulseBtnText}>Apply Recipe</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Harvest (kg)</Text>
          <Text style={styles.kpiValue}>{formatCompactK(totalKgCrop)}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Density (kg/m²)</Text>
          <Text style={styles.kpiValue}>{meanCropDensity.toFixed(1)}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Grade A (%)</Text>
          <Text style={[styles.kpiValue, { color: '#15803D' }]}>{avgCropGradeA}</Text>
        </View>
      </View>

      {showRecorder ? (
        <View style={styles.whiteCard}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 8 }}>
            Create Yield Record ({cropName})
          </Text>
          <Text style={styles.inputLabel}>Linked Controller & Grow Room (Auto-Fills Environment)</Text>
          <View style={[styles.presetRow, { marginBottom: 8 }]}>
            {scopedChoices.slice(0, 6).map(({ key, fac, ctrl }) => {
              const active = activeChoice?.key === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                  onPress={() => {
                    setSelectedSourceKey(key);
                    setFacilityName(fac.name);
                  }}
                >
                  <Text
                    style={[
                      styles.presetText,
                      active && styles.presetTextActive,
                    ]}
                  >
                    {fac.name.split('·')[0].trim()}
                    {ctrl ? ` · ${ctrl.serial}` : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {selectedFac && (
            <View
              style={{
                marginBottom: 8,
                padding: 9,
                borderRadius: 10,
                backgroundColor: '#F8FAFC',
                borderWidth: 1,
                borderColor: '#E2E8F0',
                gap: 3,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
                Auto-Filled Cycle & {selectedSensorInfo?.isClimateOnly ? 'Climate Sensors' : 'Dosing'} {selectedCtrl ? `· ${selectedCtrl.label || selectedCtrl.model} (${selectedCtrl.serial})` : ''}
              </Text>
              <Text style={styles.monoSmall}>
                {selectedSensorInfo?.isClimateOnly
                  ? `${cycleDaysAuto}d cycle · Climate only (no nutrient pumps on IntelliClimate)`
                  : `${cycleDaysAuto}d cycle · Target EC ${targetEcAuto.toFixed(1)} / pH ${targetPhAuto.toFixed(1)} · ${inTargetAuto}% in-target`}
              </Text>
              <Text style={styles.monoSmall}>{envSnapshot}</Text>
              {!selectedSensorInfo?.isClimateOnly && (
                <Text style={{ fontSize: 10, color: '#475569' }}>
                  Pumps: Nut A {doseAAuto}x · Nut B {doseBAuto}x · Acid {doseAcidAuto}x
                  {hwCtx?.climateCtrl ? ` · Shared Climate: ${hwCtx.climateCtrl.serial}` : ''}
                </Text>
              )}
              {hwCtx && hwCtx.sharedControllerWith.length > 0 && (
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#0369A1' }}>
                  Shared {selectedSensorInfo?.isClimateOnly ? 'climate sensor' : 'dosing line'} with {hwCtx.sharedControllerWith.join(', ')} — enter only {cropName} area & kg below.
                </Text>
              )}
              {hwCtx && hwCtx.sharedClimateWith.length > 0 && (
                <Text style={{ fontSize: 10, color: '#1D4ED8' }}>
                  Shared bay climate ({hwCtx.climateCtrl?.serial}) also covers {hwCtx.sharedClimateWith.join(', ')}.
                </Text>
              )}
            </View>
          )}

          <View style={styles.grid2}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Text style={styles.inputLabel}>Total Harvest (kg) *</Text>
              <TextInput
                value={totalKgInput}
                onChangeText={setTotalKgInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Text style={styles.inputLabel}>Grow Area (m²) *</Text>
              <TextInput
                value={areaInput}
                onChangeText={setAreaInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
          </View>

          <View style={[styles.grid2, { marginTop: 8 }]}>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Text style={styles.inputLabel}>Grade A Weight (kg)</Text>
              <TextInput
                value={gradeAKgInput}
                onChangeText={setGradeAKgInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
            <View style={{ flex: 1, minWidth: 120 }}>
              <Text style={styles.inputLabel}>Cycle Days / BRIX</Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <TextInput
                  value={cycleInput}
                  onChangeText={setCycleInput}
                  keyboardType="numeric"
                  style={[styles.textInput, { flex: 1, minWidth: 0 }]}
                />
                <TextInput
                  value={brixInput}
                  onChangeText={setBrixInput}
                  keyboardType="numeric"
                  style={[styles.textInput, { flex: 1, minWidth: 0 }]}
                />
              </View>
            </View>
          </View>

          <View
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 10,
              backgroundColor: '#F0FDF4',
              borderWidth: 1,
              borderColor: '#BBF7D0',
              gap: 3,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
              Calculated Yield Preview:
            </Text>
            <Text style={styles.monoSmall}>
              Density = {previewCalc.totalKg} kg ÷ {previewCalc.areaSqM} m² ={' '}
              {previewCalc.yieldDensity} kg/m²
            </Text>
            <Text style={styles.monoSmall}>
              Grade A Packout = {previewCalc.gradeAPercent}% · {previewCalc.dailyRateKg} kg/day · {previewDosesPerKg} doses/kg
            </Text>
          </View>

          {errMsg && <Text style={styles.errorText}>{errMsg}</Text>}
          <TouchableOpacity
            style={[styles.primaryDarkBtn, { marginTop: 10 }]}
            onPress={handleSaveBatch}
          >
            <Text style={styles.primaryDarkBtnText}>Save Harvest Record</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.primaryEmeraldBtn}
          onPress={() => onToggleRecorder(true)}
        >
          <Text style={styles.primaryDarkBtnText}>+ Create Yield Record for {cropName}</Text>
        </TouchableOpacity>
      )}

      {comparison.bestBatch && (
        <View style={[styles.whiteCard, { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4', gap: 6 }]}>
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#14532D' }}>
            Winning Recipe ({comparison.bestBatch.batchCode}) · {comparison.bestBatch.yieldDensity} kg/m²
            {comparison.deltaPct > 0 ? ` (+${comparison.deltaPct}% vs prior)` : ''}
          </Text>
          <Text style={{ fontSize: 11, color: '#15803D', fontWeight: '700' }}>
            Dosed: Target EC {(comparison.bestBatch.targetEc ?? comparison.bestBatch.avgEc ?? 2.4).toFixed(1)} · {comparison.bestBatch.totalDoses ?? 0} doses ({comparison.bestBatch.inTargetPct ?? 95}% in-target)
          </Text>
          <Text style={{ fontSize: 10.5, color: '#334155' }}>
            Read: Avg EC {(comparison.bestBatch.avgEc ?? 2.4).toFixed(2)} · pH {(comparison.bestBatch.avgPh ?? 5.8).toFixed(2)} · VPD {(comparison.bestBatch.avgVpd ?? 1.15).toFixed(2)}
            {comparison.bestBatch.climateSerial ? ` (${comparison.bestBatch.climateSerial})` : ''} → Got {comparison.bestBatch.gradeAPercent}% Grade A
          </Text>
          {appliedWinMsg && <Text style={styles.successText}>{appliedWinMsg}</Text>}
          {selectedFac && (
            <TouchableOpacity
              style={[styles.primaryDarkBtn, { marginTop: 2 }]}
              onPress={() => {
                if (onApplyWinningBatch) {
                  onApplyWinningBatch(farm.id, selectedFac.id, comparison.bestBatch!);
                } else {
                  onApplyRecipe(farm.id, selectedFac.id, {
                    id: `win-${comparison.bestBatch!.id}`,
                    crop: cropName,
                    stage: 'Peak',
                    targetEc: comparison.bestBatch!.targetEc ?? comparison.bestBatch!.avgEc ?? 2.4,
                    targetPh: comparison.bestBatch!.targetPh ?? comparison.bestBatch!.avgPh ?? 5.8,
                    targetVpd: comparison.bestBatch!.avgVpd ?? 1.15,
                    historicalDensity: comparison.bestBatch!.yieldDensity,
                    note: `Winning recipe from ${comparison.bestBatch!.batchCode}`,
                  });
                }
                setAppliedWinMsg(
                  `Applied ${comparison.bestBatch!.batchCode} targets (EC ${(comparison.bestBatch!.targetEc ?? comparison.bestBatch!.avgEc ?? 2.4).toFixed(1)} / pH ${(comparison.bestBatch!.targetPh ?? comparison.bestBatch!.avgPh ?? 5.8).toFixed(1)}) to ${selectedFac.name.split('·')[0].trim()}`
                );
              }}
            >
              <Text style={styles.primaryDarkBtnText}>
                Apply Winning Recipe to {selectedCtrl?.serial || selectedFac.name.split('·')[0].trim()}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <View style={styles.whiteCard}>
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 8 }}>
          Recorded Batches ({cropBatches.length})
        </Text>
        {cropBatches.length === 0 ? (
          <Text style={styles.mutedSmall}>
            No harvest batches logged in {getTimeFilterLabel(timeframe)}. Tap + or "Create Yield Record" above.
          </Text>
        ) : (
          <View style={{ gap: 8 }}>
            {cropBatches.map((b) => {
              const isEditing = editingId === b.id;
              return (
                <View
                  key={b.id}
                  style={{
                    borderWidth: 1,
                    borderColor: '#E5E7EB',
                    borderRadius: 10,
                    padding: 10,
                    backgroundColor: '#F8FAFC',
                    gap: 4,
                  }}
                >
                  <View style={styles.rowBetweenCenter}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#111827', flex: 1 }}>
                      {b.facilityName} · {b.harvestDate}
                    </Text>
                    <View style={styles.pinBadge}>
                      <Text style={styles.pinBadgeText}>{b.batchCode}</Text>
                    </View>
                  </View>
                  {(b.controllerSerial || b.envSummary || b.totalDoses) && (
                    <Text style={[styles.monoSmall, { color: '#15803D' }]}>
                      {b.controllerSerial ? `${b.controllerSerial} · ` : ''}
                      {b.avgEc !== undefined
                        ? `Target EC ${(b.targetEc ?? b.avgEc).toFixed(1)} · Avg EC ${b.avgEc.toFixed(2)} / pH ${(b.avgPh ?? 5.8).toFixed(2)}${b.totalDoses ? ` · ${b.totalDoses} doses` : ''}`
                        : b.envSummary || ''}
                    </Text>
                  )}
                  {(b.sharedDosingWith || b.sharedClimateWith || b.climateSerial) && (
                    <Text style={{ fontSize: 10, color: '#0369A1', fontWeight: '700' }}>
                      {b.sharedDosingWith ? `Shared dosing (${b.sharedDosingWith})` : ''}
                      {b.sharedDosingWith && (b.sharedClimateWith || b.climateSerial) ? ' · ' : ''}
                      {b.climateSerial ? `Climate: ${b.climateSerial}` : ''}
                      {b.sharedClimateWith ? ` (shared w/ ${b.sharedClimateWith})` : ''}
                    </Text>
                  )}
                  <View style={styles.farmCardFooter}>
                    <Text style={styles.farmMeta}>
                      <Text style={{ fontWeight: '800', color: '#111827' }}>
                        {b.totalKg.toLocaleString()} kg
                      </Text>{' '}
                      ({b.areaSqM} m²) · {b.yieldDensity} kg/m² · {b.gradeAPercent}% Gr A
                    </Text>
                    <TouchableOpacity
                      style={styles.crumbChip}
                      onPress={() => {
                        if (isEditing) setEditingId(null);
                        else {
                          setEditingId(b.id);
                          setEditKg(String(b.totalKg));
                          setEditArea(String(b.areaSqM));
                        }
                      }}
                    >
                      <Text style={styles.crumbChipText}>{isEditing ? 'Close' : 'Edit'}</Text>
                    </TouchableOpacity>
                  </View>

                  {isEditing && (
                    <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 6 }}>
                      <View style={styles.grid2}>
                        <TextInput value={editKg} onChangeText={setEditKg} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                        <TextInput value={editArea} onChangeText={setEditArea} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                      </View>
                      <View style={styles.actionPairRow}>
                        <TouchableOpacity
                          style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                          onPress={() => {
                            onUpdateBatch(b.id, {
                              crop: b.crop,
                              totalKg: parseFloat(editKg) || b.totalKg,
                              areaSqM: parseFloat(editArea) || b.areaSqM,
                              gradeAPercent: b.gradeAPercent,
                            });
                            setEditingId(null);
                          }}
                        >
                          <Text style={styles.primaryDarkBtnText}>Update Record</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.secondaryOutlineBtn, { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }]}
                          onPress={() => {
                            onDeleteBatch(b.id);
                            setEditingId(null);
                          }}
                        >
                          <Trash2 size={14} color="#DC2626" />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

/* ==================== TAB 4: ALARMS (CLEAN HEADER WORDING + FILTERED STATS + HISTORY) ==================== */
interface AlarmsViewProps {
  farms: FarmEstate[];
  selectedFarmId: string;
  timeframe: StandardTimeFilter;
  activeAlarms: AlarmEvent[];
  thresholdBreaches: DerivedThresholdBreach[];
  unconfiguredDevices: UnconfiguredAlarmDevice[];
  historicalAlarms: HistoricalAlarmRecord[];
  onAcknowledgeAlarm: (alarmId: string) => Promise<void>;
  onInspectController: (
    farmId: string,
    facilityId: string,
    controllerId: string,
    openConfig?: boolean
  ) => void;
}

export const AlarmsView: React.FC<AlarmsViewProps> = ({
  farms,
  selectedFarmId,
  timeframe,
  activeAlarms,
  thresholdBreaches,
  unconfiguredDevices,
  historicalAlarms,
  onAcknowledgeAlarm,
  onInspectController,
}) => {
  const [alarmSubTab, setAlarmSubTab] = useState<'active' | 'history'>('active');

  const selectedFarmObj = farms.find((f) => f.id === selectedFarmId);
  const filteredBreaches =
    selectedFarmId === 'ALL'
      ? thresholdBreaches
      : thresholdBreaches.filter((b) => b.farmId === selectedFarmId);
  const filteredUnconfigured =
    selectedFarmId === 'ALL'
      ? unconfiguredDevices
      : unconfiguredDevices.filter((u) => u.farmId === selectedFarmId);
  const filteredHistory = historicalAlarms.filter((h) => {
    const matchFarm =
      selectedFarmId === 'ALL' || !selectedFarmObj || h.farmName === selectedFarmObj.name;
    const matchTime = timeframe === '24H' ? h.timeframe === '24H' : true;
    return matchFarm && matchTime;
  });

  const activeCount =
    activeAlarms.length + filteredBreaches.length + filteredUnconfigured.length;
  const totalEventsCount = filteredHistory.length + activeCount;
  const criticalCount =
    filteredHistory.filter((h) => h.severity === 'CRITICAL').length + filteredBreaches.length;
  const resolvedCount = filteredHistory.filter((h) => h.resolution !== 'LOCKOUT').length;

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D', letterSpacing: 0.4 }}>
            ALARMS & ALERTS
          </Text>
          <Text style={styles.sectionHeading}>
            {selectedFarmObj ? selectedFarmObj.name : 'All Farms'}
          </Text>
        </View>
        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#334155', paddingTop: 4 }}>
          {getTimeFilterLabel(timeframe)}
        </Text>
      </View>

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{timeframe} Events</Text>
          <Text style={styles.kpiValue}>{totalEventsCount}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: '#DC2626' }]}>Lockouts</Text>
          <Text style={[styles.kpiValue, { color: '#DC2626' }]}>{criticalCount}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: '#15803D' }]}>Resolved</Text>
          <Text style={[styles.kpiValue, { color: '#15803D' }]}>{resolvedCount}</Text>
        </View>
      </View>

      {/* Active & Limits vs Historical Record Sub-Tabs */}
      <View style={styles.actionPairRow}>
        <TouchableOpacity
          style={[styles.presetBtn, alarmSubTab === 'active' && styles.presetBtnActive]}
          onPress={() => setAlarmSubTab('active')}
        >
          <Text style={[styles.presetText, alarmSubTab === 'active' && styles.presetTextActive]}>
            Active & Alerts ({activeCount})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.presetBtn, alarmSubTab === 'history' && styles.presetBtnActive]}
          onPress={() => setAlarmSubTab('history')}
        >
          <Text style={[styles.presetText, alarmSubTab === 'history' && styles.presetTextActive]}>
            Historical Record ({filteredHistory.length})
          </Text>
        </TouchableOpacity>
      </View>

      {alarmSubTab === 'history' ? (
        <View style={{ gap: 10 }}>
          {filteredHistory.map((item) => (
            <View key={item.id} style={styles.whiteCard}>
              <View style={styles.rowBetweenCenter}>
                <View
                  style={[
                    styles.pillBadge,
                    {
                      backgroundColor:
                        item.resolution === 'LOCKOUT' ? '#FEE2E2' : '#DCFCE7',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillBadgeText,
                      {
                        color: item.resolution === 'LOCKOUT' ? '#DC2626' : '#15803D',
                      },
                    ]}
                  >
                    {item.resolution}
                  </Text>
                </View>
                <Text style={styles.mutedSmall}>{item.timestamp}</Text>
              </View>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginTop: 6 }}>
                {item.controllerSerial} · {item.reason}
              </Text>
              <Text style={[styles.mutedSmall, { marginTop: 2 }]}>
                {item.farmName} · {item.facilityName} · Duration: {item.duration}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <>
          {/* Controllers Missing Alarm Configuration -> Jump Straight to Device Config */}
          {filteredUnconfigured.map((dev) => (
            <TouchableOpacity
              key={`${dev.controllerId}-unconfigured`}
              style={[styles.whiteCard, { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' }]}
              onPress={() =>
                onInspectController(dev.farmId, dev.facilityId, dev.controllerId, true)
              }
            >
              <View style={styles.rowBetweenCenter}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309', flex: 1, minWidth: 0 }}>
                  ATTENTION · ALARM NOT SET UP
                </Text>
                <ChevronRight size={14} color="#B45309" />
              </View>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginTop: 3 }}>
                {dev.controllerName} ({dev.controllerSerial})
              </Text>
              <Text style={{ fontSize: 11.5, color: '#78350F', marginTop: 2 }}>
                {dev.farmName} · {dev.facilityName}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', marginTop: 4 }}>
                Tap here to go to device & set alarm thresholds ›
              </Text>
            </TouchableOpacity>
          ))}

          {/* Active Threshold Breaches */}
          {filteredBreaches.map((breach) => (
            <TouchableOpacity
              key={`${breach.controllerId}-breach`}
              style={[styles.whiteCard, { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }]}
              onPress={() =>
                onInspectController(breach.farmId, breach.facilityId, breach.controllerId, true)
              }
            >
              <View style={styles.rowBetweenCenter}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626', flex: 1, minWidth: 0 }}>
                  THRESHOLD ALARM · DOSING PAUSED
                </Text>
                <ChevronRight size={14} color="#DC2626" />
              </View>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginTop: 3 }}>
                {breach.controllerName} ({breach.controllerSerial})
              </Text>
              <Text style={{ fontSize: 11.5, color: '#7F1D1D', marginTop: 2 }}>
                {breach.farmName} · {breach.facilityName}
              </Text>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 }}>
                {breach.reason}
              </Text>
            </TouchableOpacity>
          ))}

          {activeAlarms.length === 0 &&
            filteredBreaches.length === 0 &&
            filteredUnconfigured.length === 0 && (
              <View style={[styles.whiteCardCenter, { paddingVertical: 20 }]}>
                <CircleCheck size={32} color="#15803D" />
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 8 }}>
                  All Devices Configured & Safe
                </Text>
              </View>
            )}

          {activeAlarms.map((alarm) => (
            <View key={alarm.alarm_id} style={[styles.whiteCard, { borderColor: '#FCA5A5' }]}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626' }}>{alarm.severity}</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginVertical: 4 }}>{alarm.code}</Text>
              <Text style={{ fontSize: 12, color: '#4B5563', marginBottom: 10 }}>{alarm.message}</Text>
              <TouchableOpacity
                style={styles.smallPulseBtn}
                onPress={() => onAcknowledgeAlarm(alarm.alarm_id)}
              >
                <Text style={styles.smallPulseBtnText}>Acknowledge Alarm</Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
    </View>
  );
};

/* ==================== TAB 5: REAL GROWER PROFILE + COLLAPSED TECHNICIAN LINK ==================== */
interface ProfileViewProps {
  operatorProfile: OperatorProfile;
  cropRecipes: CropRecipe[];
  endpointUrl: string;
  cloudEndpointUrl: string;
  hasToken: boolean;
  connectionMode: ConnectionMode;
  routeMode: GatewayRouteMode;
  gatewayRuntime: GatewayRuntimeStatus | null;
  linkNotice: string | null;
  userRole?: MobileAppRole;
  authEmail?: string;
  onSignOut?: () => void;
  onToggleTestTelemetry?: (opts: { enabled?: boolean; clearTestData?: boolean }) => Promise<{
    ok: boolean;
    testGeneratorEnabled?: boolean;
    testRowCount?: number;
    error?: string;
  }>;
  onScanWifi?: () => Promise<{
    ok: boolean;
    networks: Array<{ ssid: string; signal_dbm?: number | null; encrypted?: boolean }>;
    error?: string;
  }>;
  onConfigureWifi?: (ssid: string, password: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUpdateLicense?: (patch: Partial<GatewayLicenseInfo>) => Promise<{ ok: boolean; license?: GatewayLicenseInfo; error?: string }>;
  onUpdateProfile: (
    nextProfile: OperatorProfile
  ) => { ok: true } | { ok: false; error: string };
  onConfigureConnection: (
    rawEndpoint: string,
    token: string,
    rawCloudEndpoint?: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onResetCredentials: () => Promise<void>;
  onSendPing: (msg?: string) => Promise<boolean>;
  onScanUsb: () => Promise<{ ok: boolean; message: string }>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  operatorProfile,
  cropRecipes,
  endpointUrl,
  cloudEndpointUrl,
  hasToken,
  connectionMode,
  routeMode,
  gatewayRuntime,
  linkNotice,
  userRole = 'superadmin',
  authEmail,
  onSignOut,
  onToggleTestTelemetry,
  onScanWifi,
  onConfigureWifi,
  onUpdateLicense,
  onUpdateProfile,
  onConfigureConnection,
  onResetCredentials,
  onSendPing,
  onScanUsb,
}) => {
  const isSuperAdmin = userRole === 'superadmin';
  const [showSuperadminTools, setShowSuperadminTools] = useState(false);
  const [wifiSsids, setWifiSsids] = useState<Array<{ ssid: string; signal_dbm?: number | null }>>([]);
  const [wifiSsidInput, setWifiSsidInput] = useState('');
  const [wifiPassInput, setWifiPassInput] = useState('');
  const [adminMsg, setAdminMsg] = useState<string | null>(null);
  const [adminErr, setAdminErr] = useState<string | null>(null);
  const [approvedVerInput, setApprovedVerInput] = useState('1.1.0');
  const [planTierInput, setPlanTierInput] = useState('Commercial Pro');
  const [showSiteWalkthrough, setShowSiteWalkthrough] = useState(false);
  const [showRecipeManual, setShowRecipeManual] = useState(false);
  const [fullName, setFullName] = useState(operatorProfile.fullName);
  const [email, setEmail] = useState(operatorProfile.email);
  const [organization, setOrganization] = useState(operatorProfile.organization);
  const [role, setRole] = useState(operatorProfile.role);
  const [tempUnit, setTempUnit] = useState<OperatorProfile['tempUnit']>(
    operatorProfile.tempUnit
  );
  const [ecUnit, setEcUnit] = useState<OperatorProfile['ecUnit']>(operatorProfile.ecUnit);
  const [pushNotifications, setPushNotifications] = useState(
    operatorProfile.pushNotifications
  );
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [showTechLink, setShowTechLink] = useState(false);
  const [showAdvancedCloud, setShowAdvancedCloud] = useState(false);
  const [urlInput, setUrlInput] = useState(endpointUrl);
  const [cloudUrlInput, setCloudUrlInput] = useState(cloudEndpointUrl);

  useEffect(() => {
    setUrlInput(endpointUrl);
  }, [endpointUrl]);

  useEffect(() => {
    setCloudUrlInput(cloudEndpointUrl);
  }, [cloudEndpointUrl]);
  const [tokenInput, setTokenInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [otaStatusMsg, setOtaStatusMsg] = useState<string | null>(null);
  const [isCheckingOta, setIsCheckingOta] = useState(false);

  const handleSaveUserProfile = () => {
    setProfileErr(null);
    setProfileMsg(null);
    const res = onUpdateProfile({
      fullName,
      email,
      organization,
      role,
      tempUnit,
      ecUnit,
      pushNotifications,
    });
    if (!res.ok) {
      setProfileErr(res.error);
      return;
    }
    setProfileMsg('User profile and preferences saved.');
  };

  const handleSaveEdge = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const activeCloud = showAdvancedCloud ? cloudUrlInput.trim() : '';
    const res = await onConfigureConnection(urlInput, showAdvancedCloud ? tokenInput : '', activeCloud);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setTokenInput('');
    if (!showAdvancedCloud) setCloudUrlInput('');
    setStatusMsg(
      urlInput.trim() || activeCloud
        ? 'Connected live to IntelliLink Pi.'
        : 'Disconnected. No live Pi IP saved.'
    );
  };

  const handleWipe = async () => {
    await onResetCredentials();
    setUrlInput('');
    setCloudUrlInput('');
    setTokenInput('');
    setErrorMsg(null);
    setStatusMsg('Saved Pi IP cleared. Not connected.');
  };

  const handleCheckOtaUpdate = async () => {
    if (Platform.OS === 'web' || !Updates.isEnabled) {
      setOtaStatusMsg('OTA updates run automatically inside installed APK / store builds.');
      return;
    }
    setIsCheckingOta(true);
    setOtaStatusMsg('Checking Expo Cloud CDN for updates...');
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        const shortId = Updates.updateId ? Updates.updateId.slice(0, 8) : 'embedded';
        setOtaStatusMsg(`Already on latest OTA (${shortId}). Note: native features like Camera QR require the latest APK.`);
        return;
      }
      setOtaStatusMsg('Downloading new update from Expo Cloud CDN...');
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {
      setOtaStatusMsg('Unable to reach Expo Cloud CDN right now. Try again later.');
    } finally {
      setIsCheckingOta(false);
    }
  };

  return (
    <View style={styles.screenGap}>
      {/* User / Grower Account Header */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 10 }]}>
          <UserCheck size={20} color="#15803D" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>
              My User Profile
            </Text>
            <Text style={styles.mutedSmall}>
              {operatorProfile.role} · Mode: {connectionMode}
            </Text>
          </View>
        </View>

        <Text style={styles.inputLabel}>Full Name *</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          placeholder="Your Name"
          style={[styles.textInput, { marginBottom: 8 }]}
        />

        <Text style={styles.inputLabel}>Email Address</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="operator@company.com"
          autoCapitalize="none"
          style={[styles.textInput, { marginBottom: 8 }]}
        />

        <View style={{ gap: 8 }}>
          <View>
            <Text style={styles.inputLabel}>Farm Organization</Text>
            <TextInput
              value={organization}
              onChangeText={setOrganization}
              style={styles.textInput}
            />
          </View>
          {isSuperAdmin && (
            <View>
              <Text style={styles.inputLabel}>Role</Text>
              <TextInput value={role} onChangeText={setRole} style={styles.textInput} />
            </View>
          )}
        </View>

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>Display Units</Text>
        <View style={styles.presetRow}>
          {(['°C', '°F'] as const).map((u) => (
            <TouchableOpacity
              key={u}
              style={[styles.presetBtn, tempUnit === u && styles.presetBtnActive]}
              onPress={() => setTempUnit(u)}
            >
              <Text style={[styles.presetText, tempUnit === u && styles.presetTextActive]}>
                Temp {u}
              </Text>
            </TouchableOpacity>
          ))}
          {(['mS/cm', 'ppm (500)'] as const).map((e) => (
            <TouchableOpacity
              key={e}
              style={[styles.presetBtn, ecUnit === e && styles.presetBtnActive]}
              onPress={() => setEcUnit(e)}
            >
              <Text style={[styles.presetText, ecUnit === e && styles.presetTextActive]}>
                {e}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[
            styles.presetBtn,
            { marginTop: 8 },
            pushNotifications && styles.presetBtnActive,
          ]}
          onPress={() => setPushNotifications((v) => !v)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Bell size={13} color={pushNotifications ? '#15803D' : '#4B5563'} />
            <Text
              style={[
                styles.presetText,
                pushNotifications && styles.presetTextActive,
              ]}
            >
              Alarm Push Notifications: {pushNotifications ? 'Enabled' : 'Muted'}
            </Text>
          </View>
        </TouchableOpacity>

        {profileErr && <Text style={styles.errorText}>{profileErr}</Text>}
        {profileMsg && <Text style={styles.successText}>{profileMsg}</Text>}

        <TouchableOpacity
          style={[styles.primaryEmeraldBtn, { marginTop: 12 }]}
          onPress={handleSaveUserProfile}
        >
          <Text style={styles.primaryDarkBtnText}>Save Profile & Preferences</Text>
        </TouchableOpacity>
      </View>

      {/* On-Site Quick Walkthrough for Beginners */}
      <View style={styles.whiteCard}>
        <TouchableOpacity
          style={styles.rowBetweenCenter}
          onPress={() => setShowSiteWalkthrough((v) => !v)}
        >
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 0 }}>
            On-Site Walkthrough (New Staff Guide)
          </Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', flexShrink: 0 }}>
            {showSiteWalkthrough ? 'Hide' : 'Read'}
          </Text>
        </TouchableOpacity>
        {showSiteWalkthrough && (
          <View style={{ marginTop: 8, gap: 4 }}>
            <Text style={styles.mutedSmall}>
              • What you control on site: One small Raspberry Pi (IntelliLink) plugs via USB into dosing pumps/boxes (IntelliDose).
            </Text>
            <Text style={styles.mutedSmall}>
              • If water food (EC) is low → pumps add Nutrient A & B automatically. If pH is high → pump adds Acid automatically.
            </Text>
            <Text style={styles.mutedSmall}>
              • Emergency stop: Switch Dosing Mode to OFF on any controller to immediately freeze all pumps.
            </Text>
          </View>
        )}
      </View>

      {/* Recipe Manual (Full Crop Feeding Reference Library) */}
      <View style={styles.whiteCard}>
        <TouchableOpacity
          style={styles.rowBetweenCenter}
          onPress={() => setShowRecipeManual((v) => !v)}
        >
          <View style={[styles.rowGap8, { flex: 1, minWidth: 0 }]}>
            <BookOpen size={16} color="#15803D" />
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, flexShrink: 1 }}>
              Recipe Manual (All Crop Libraries)
            </Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', flexShrink: 0 }}>
            {showRecipeManual ? 'Hide' : 'Open'}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.mutedSmall, { marginTop: 4 }]}>
          Reference EC / pH / VPD recipes for all crops, including varieties not planted on your active farm.
        </Text>
        {showRecipeManual && (
          <View style={{ marginTop: 10, gap: 8 }}>
            {cropRecipes.map((rec) => (
              <View
                key={`manual-${rec.id}`}
                style={{
                  borderWidth: 1,
                  borderColor: '#E5E7EB',
                  backgroundColor: '#F8FAFC',
                  borderRadius: 8,
                  padding: 9,
                  gap: 2,
                }}
              >
                <View style={styles.rowBetweenCenter}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827', flex: 1 }}>
                    {rec.crop}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#15803D' }}>
                    {rec.stage.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F172A' }}>
                  EC {rec.targetEc.toFixed(1)} mS · pH {rec.targetPh.toFixed(1)} · VPD {rec.targetVpd.toFixed(2)} kPa
                </Text>
                <Text style={styles.mutedSmall}>{rec.note}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Signed-In Session, Plan & Sign Out (Visible to Both Customer and Superadmin) */}
      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827' }}>
              Account Access · {isSuperAdmin ? 'SUPERADMIN' : 'CUSTOMER'}
            </Text>
            {authEmail ? (
              <Text style={[styles.mutedSmall, { marginTop: 2 }]}>{authEmail}</Text>
            ) : null}
          </View>
          {onSignOut && (
            <TouchableOpacity
              onPress={onSignOut}
              style={{
                paddingVertical: 6,
                paddingHorizontal: 11,
                borderRadius: 7,
                borderWidth: 1,
                borderColor: '#CBD5E1',
                backgroundColor: '#F8FAFC',
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155' }}>Sign Out</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={[styles.mutedSmall, { marginTop: 6 }]}>
          Plan: {gatewayRuntime?.license?.plan_tier || 'Commercial Pro'} ({gatewayRuntime?.license?.contract_status || 'ACTIVE'}) · Software v{gatewayRuntime?.license?.approved_version || '1.0.0'}
        </Text>
      </View>

      {/* Expo Cloud CDN OTA Updater (Superadmin Only) */}
      {isSuperAdmin && (
        <View style={styles.whiteCard}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 4 }}>
            App Version, Camera Driver & OTA Updates
          </Text>
          <Text style={{ fontSize: 11.5, color: '#6B7280', marginBottom: 4 }}>
            Version 1.0.0 · Channel:{' '}
            {Updates.channel || (Platform.OS === 'web' ? 'web' : 'expo-go / local')}
            {Updates.updateId ? ` · OTA ${Updates.updateId.slice(0, 8)}` : ''}
          </Text>
          <Text
            style={{
              fontSize: 11.5,
              fontWeight: '700',
              color: hasNativeCameraDriver() ? '#15803D' : '#B45309',
              marginBottom: 8,
            }}
          >
            {Platform.OS === 'web'
              ? 'Web QR Mode: Browser Camera + Payload Input'
              : hasNativeCameraDriver()
                ? 'Native Camera QR Driver: Installed & Ready'
                : 'Native Drivers Missing (Old APK blocks Camera & http:// Pi IP — install new APK below)'}
          </Text>
          {otaStatusMsg && (
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#15803D', marginBottom: 8 }}>
              {otaStatusMsg}
            </Text>
          )}
          <View style={{ gap: 8 }}>
            {!hasNativeCameraDriver() && Platform.OS !== 'web' && (
              <TouchableOpacity
                style={[styles.primaryEmeraldBtn, { paddingVertical: 10 }]}
                onPress={() => {
                  void Linking.openURL(LATEST_CAMERA_APK_URL);
                }}
              >
                <Text style={styles.primaryDarkBtnText}>Download Latest Camera APK</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.secondaryOutlineBtn, { marginTop: 0 }]}
              disabled={isCheckingOta}
              onPress={handleCheckOtaUpdate}
            >
              <Text style={styles.secondaryOutlineText}>
                {isCheckingOta ? 'Checking...' : 'Check for OTA Update'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Superadmin Commissioning: Test Readings ON/OFF, Wi-Fi Setup & Contract Upgrades */}
      {isSuperAdmin && (
        <View style={styles.whiteCard}>
          <TouchableOpacity
            style={styles.rowBetweenCenter}
            onPress={() => setShowSuperadminTools((v) => !v)}
          >
            <View style={[styles.rowGap8, { flex: 1, minWidth: 0 }]}>
              <ShieldCheck size={16} color="#15803D" />
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A', flex: 1 }}>
                Superadmin · Test Readings, Wi-Fi & Upgrades
              </Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
              {showSuperadminTools ? 'Hide' : 'Open'}
            </Text>
          </TouchableOpacity>

          {showSuperadminTools && (
            <View style={{ marginTop: 10, gap: 10 }}>
              {/* 1. Test Reading Generator (Pi SQLite FIFO Ring Buffer) */}
              <View
                style={{
                  borderWidth: 1,
                  borderColor: gatewayRuntime?.testGeneratorEnabled ? '#F59E0B' : '#E2E8F0',
                  backgroundColor: gatewayRuntime?.testGeneratorEnabled ? '#FFFBEB' : '#F8FAFC',
                  borderRadius: 10,
                  padding: 10,
                  gap: 6,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                  Test Sensor Generator ({gatewayRuntime?.testGeneratorEnabled ? 'ON' : 'OFF'})
                </Text>
                <Text style={styles.mutedSmall}>
                  Writes real 5s readings to Pi SQLite FIFO ({gatewayRuntime?.testRowCount ?? 0} / {gatewayRuntime?.maxTestRows ?? 2000} rows) so Trends & Charts show stored history.
                </Text>
                <View style={styles.actionPairRow}>
                  <TouchableOpacity
                    style={[
                      styles.primaryEmeraldBtn,
                      {
                        flex: 1,
                        paddingVertical: 8,
                        backgroundColor: gatewayRuntime?.testGeneratorEnabled ? '#B45309' : '#15803D',
                      },
                    ]}
                    onPress={async () => {
                      setAdminErr(null);
                      setAdminMsg(null);
                      if (!onToggleTestTelemetry) return;
                      const nextOn = !gatewayRuntime?.testGeneratorEnabled;
                      const res = await onToggleTestTelemetry({ enabled: nextOn });
                      if (!res.ok) setAdminErr(res.error || 'Failed to toggle test readings.');
                      else setAdminMsg(`Test Readings turned ${nextOn ? 'ON' : 'OFF'} (${res.testRowCount ?? 0} rows).`);
                    }}
                  >
                    <Text style={styles.primaryDarkBtnText}>
                      {gatewayRuntime?.testGeneratorEnabled ? 'Turn Test Readings OFF' : 'Turn Test Readings ON'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', paddingHorizontal: 12 },
                    ]}
                    onPress={async () => {
                      setAdminErr(null);
                      setAdminMsg(null);
                      if (!onToggleTestTelemetry) return;
                      const res = await onToggleTestTelemetry({ clearTestData: true });
                      if (!res.ok) setAdminErr(res.error || 'Clear failed.');
                      else setAdminMsg('Cleared all TEST_GENERATOR rows from Pi SQLite.');
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626' }}>Clear</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 2. On-Site 2.4 GHz Pi Wi-Fi Provisioning */}
              <View style={{ borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 10, gap: 6 }}>
                <View style={styles.rowBetweenCenter}>
                  <Text style={styles.inputLabel}>On-Site Pi Wi-Fi Setup (2.4 GHz)</Text>
                  <TouchableOpacity
                    onPress={async () => {
                      setAdminErr(null);
                      setAdminMsg(null);
                      if (!onScanWifi) return;
                      const res = await onScanWifi();
                      if (!res.ok) setAdminErr(res.error || 'Wi-Fi scan failed.');
                      else {
                        setWifiSsids(res.networks);
                        setAdminMsg(`Scanned ${res.networks.length} nearby Wi-Fi network(s).`);
                      }
                    }}
                    style={styles.crumbChip}
                  >
                    <Text style={[styles.crumbChipText, { color: '#0369A1' }]}>Scan Wi-Fi</Text>
                  </TouchableOpacity>
                </View>
                {wifiSsids.length > 0 && (
                  <View style={styles.presetRow}>
                    {wifiSsids.map((n) => (
                      <TouchableOpacity
                        key={n.ssid}
                        style={[styles.presetBtn, wifiSsidInput === n.ssid && styles.presetBtnActive]}
                        onPress={() => setWifiSsidInput(n.ssid)}
                      >
                        <Text style={[styles.presetText, wifiSsidInput === n.ssid && styles.presetTextActive]}>
                          {n.ssid}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <TextInput
                  value={wifiSsidInput}
                  onChangeText={setWifiSsidInput}
                  placeholder="Farm 2.4 GHz Wi-Fi SSID"
                  placeholderTextColor="#9CA3AF"
                  autoCapitalize="none"
                  style={styles.textInput}
                />
                <TextInput
                  value={wifiPassInput}
                  onChangeText={setWifiPassInput}
                  placeholder="Wi-Fi Password"
                  placeholderTextColor="#9CA3AF"
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.textInput}
                />
                <TouchableOpacity
                  style={styles.primaryDarkBtn}
                  onPress={async () => {
                    setAdminErr(null);
                    setAdminMsg(null);
                    if (!onConfigureWifi) return;
                    const res = await onConfigureWifi(wifiSsidInput.trim(), wifiPassInput);
                    if (!res.ok) setAdminErr(res.error || 'Wi-Fi config failed.');
                    else {
                      setWifiPassInput('');
                      setAdminMsg(res.message || 'Saved farm Wi-Fi on Pi.');
                    }
                  }}
                >
                  <Wifi size={14} color="#34D399" />
                  <Text style={styles.primaryDarkBtnText}>Save Wi-Fi to Pi</Text>
                </TouchableOpacity>
              </View>

              {/* 3. Contract & Paid Upgrade Approval */}
              <View style={{ borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 10, gap: 6 }}>
                <Text style={styles.inputLabel}>Contract Tier & Paid Software Upgrade</Text>
                <View style={styles.presetRow}>
                  {['Starter Single-Bay', 'Commercial Pro', 'Enterprise Multi-Farm'].map((tier) => (
                    <TouchableOpacity
                      key={tier}
                      style={[styles.presetBtn, planTierInput === tier && styles.presetBtnActive]}
                      onPress={() => setPlanTierInput(tier)}
                    >
                      <Text style={[styles.presetText, planTierInput === tier && styles.presetTextActive]}>
                        {tier}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  value={approvedVerInput}
                  onChangeText={setApprovedVerInput}
                  placeholder="Approved version (e.g. 1.1.0)"
                  style={styles.textInput}
                />
                <View style={styles.actionPairRow}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1, paddingVertical: 8 }]}
                    onPress={async () => {
                      setAdminErr(null);
                      setAdminMsg(null);
                      if (!onUpdateLicense) return;
                      const res = await onUpdateLicense({
                        plan_tier: planTierInput,
                        contract_status: 'UPGRADE_READY',
                        approved_version: approvedVerInput.trim() || '1.1.0',
                      });
                      if (!res.ok) setAdminErr(res.error || 'License update failed.');
                      else setAdminMsg(`Approved ${planTierInput} upgrade v${approvedVerInput.trim() || '1.1.0'}.`);
                    }}
                  >
                    <Text style={styles.primaryDarkBtnText}>Approve Paid Upgrade</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {adminErr && <Text style={styles.errorText}>{adminErr}</Text>}
              {adminMsg && <Text style={styles.successText}>{adminMsg}</Text>}
            </View>
          )}
        </View>
      )}

      {/* Direct IntelliLink Pi Connection (Superadmin Only) */}
      {isSuperAdmin && (
        <View style={styles.whiteCard}>
          <TouchableOpacity
            style={styles.rowBetweenCenter}
            onPress={() => setShowTechLink((v) => !v)}
          >
            <View style={[styles.rowGap8, { flex: 1, minWidth: 0 }]}>
              <ShieldCheck size={16} color={connectionMode === 'CONNECTED' ? '#15803D' : '#4B5563'} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#374151', flex: 1, flexShrink: 1 }}>
                IntelliLink Pi Connection
              </Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', flexShrink: 0 }}>
              {showTechLink ? 'Hide' : 'Configure'}
            </Text>
          </TouchableOpacity>

          {showTechLink && (
            <View style={{ marginTop: 10 }}>
              <Text style={{ fontSize: 11, color: '#4B5563', lineHeight: 16, marginBottom: 8 }}>
                Enter your Raspberry Pi IP address on the same Wi-Fi / hotspot to connect directly.
              </Text>

              <View style={[styles.presetRow, { marginBottom: 8 }]}>
                <TouchableOpacity
                  style={styles.presetBtn}
                  onPress={() => {
                    setUrlInput('10.60.23.237');
                    setErrorMsg(null);
                  }}
                >
                  <Text style={styles.presetText}>Fill Test Pi IP (10.60.23.237)</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>IntelliLink Pi IP Address</Text>
              <TextInput
                value={urlInput}
                onChangeText={setUrlInput}
                placeholder="e.g. 10.60.23.237"
                placeholderTextColor="#9CA3AF"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.textInput}
              />

              <TouchableOpacity
                onPress={() => setShowAdvancedCloud((v) => !v)}
                style={{ marginTop: 10, alignSelf: 'flex-start' }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>
                  {showAdvancedCloud ? '▾ Hide Optional Cloud Relay / Token' : '▸ Optional Cloud Relay / Token'}
                </Text>
              </TouchableOpacity>

              {showAdvancedCloud && (
                <View style={{ marginTop: 6 }}>
                  <Text style={styles.inputLabel}>Remote Cloud Relay URL (Optional)</Text>
                  <TextInput
                    value={cloudUrlInput}
                    onChangeText={setCloudUrlInput}
                    placeholder="https://api.autogrow.my"
                    placeholderTextColor="#9CA3AF"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.textInput}
                  />

                  <Text style={[styles.inputLabel, { marginTop: 10 }]}>
                    API Bearer Token {hasToken ? '(Saved)' : '(Optional)'}
                  </Text>
                  <TextInput
                    value={tokenInput}
                    onChangeText={setTokenInput}
                    placeholder="Paste bearer token"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.textInput}
                  />
                </View>
              )}

              {connectionMode !== 'DEMO_SAFE' && gatewayRuntime && (
                <View style={{ marginTop: 10, padding: 10, borderRadius: 8, backgroundColor: '#0F172A', gap: 4 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#34D399' }}>
                    {routeMode === 'CLOUD_RELAY' ? 'CLOUD RELAY ACTIVE' : 'ON-SITE DIRECT ACTIVE'} · {gatewayRuntime.gatewayId}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: '#CBD5E1' }}>
                    CPU {gatewayRuntime.cpuTempC ?? '--'}°C · Free {gatewayRuntime.memFreeMb ?? '--'} MB · SCADA ({gatewayRuntime.scadaClients}) · Mobile ({gatewayRuntime.mobileClients})
                  </Text>
                  <Text style={{ fontSize: 10.5, color: gatewayRuntime.controllerAttached ? '#34D399' : '#FBBF24' }}>
                    USB: {gatewayRuntime.controllerAttached ? `${gatewayRuntime.usbDevices.length} Attached` : '0 USB Controllers Attached'}
                  </Text>
                  <View style={[styles.actionPairRow, { marginTop: 4 }]}>
                    <TouchableOpacity
                      style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
                      onPress={async () => {
                        const ok = await onSendPing('Ping from Mobile Profile');
                        setStatusMsg(ok ? 'Ping sent to Pi & SCADA.' : 'Ping failed — check gateway link.');
                      }}
                    >
                      <Text style={[styles.crumbChipText, { color: '#0369A1' }]}>Ping Pi</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
                      onPress={async () => {
                        const res = await onScanUsb();
                        setStatusMsg(res.message);
                      }}
                    >
                      <Text style={[styles.crumbChipText, { color: '#15803D' }]}>Scan USB</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {(errorMsg || linkNotice) && (
                <Text style={styles.errorText}>{errorMsg || linkNotice}</Text>
              )}
              {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}

              <TouchableOpacity
                style={[styles.primaryDarkBtn, { marginTop: 12 }]}
                onPress={handleSaveEdge}
              >
                <Wifi size={15} color="#34D399" />
                <Text style={styles.primaryDarkBtnText}>Connect to Pi</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.secondaryOutlineBtn} onPress={handleWipe}>
                <Text style={styles.secondaryOutlineText}>
                  Disconnect / Clear Saved IP
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
};
