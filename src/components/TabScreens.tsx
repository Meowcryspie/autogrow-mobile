import React, { useState } from 'react';
import { Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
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
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Wifi,
} from 'lucide-react-native';
import * as Updates from 'expo-updates';
import type {
  AlarmEvent,
  ConnectionMode,
  ControllerSettings,
  CropRecipe,
  FacilityNode,
  FarmEstate,
  HistoricalAlarmRecord,
  IntelliLinkGateway,
  OperatorProfile,
  YieldBatchRecord,
} from '../types/telemetry';
import type {
  DerivedThresholdBreach,
  RecordHarvestInput,
} from '../hooks/useMobileTelemetry';
import { TrendSparkChartSvg } from './graphics/NativeGraphics';
import { calculateHarvestMetrics } from '../utils/qrParser';
import { mobileStyles as styles } from '../styles/mobileStyles';

/* ==================== TAB 1: TRENDS (FARM DROPDOWN + 24H/7D SLIDE + SCHEMATIC) ==================== */
interface TrendsHubViewProps {
  farms: FarmEstate[];
  gateways: IntelliLinkGateway[];
  onInspectFacility: (farmId: string, facilityId: string) => void;
}

export const TrendsHubView: React.FC<TrendsHubViewProps> = ({
  farms,
  gateways,
  onInspectFacility,
}) => {
  const [selectedFarmId, setSelectedFarmId] = useState<string>(farms[0]?.id || '');
  const [farmMenuOpen, setFarmMenuOpen] = useState(false);
  const [timeframe, setTimeframe] = useState<'24H' | '7D'>('24H');

  const activeFarm = farms.find((f) => f.id === selectedFarmId) || farms[0];

  const growingFacs = activeFarm.facilities.filter((fac) => fac.metrics.ec > 0);
  const avgEc =
    growingFacs.length > 0
      ? growingFacs.reduce((s, fac) => s + fac.metrics.ec, 0) / growingFacs.length
      : 2.0;
  const avgPh =
    growingFacs.length > 0
      ? growingFacs.reduce((s, fac) => s + fac.metrics.ph, 0) / growingFacs.length
      : 5.85;
  const avgVpd =
    growingFacs.length > 0
      ? growingFacs.reduce((s, fac) => s + fac.metrics.vpd, 0) / growingFacs.length
      : 1.05;

  const ecSeries =
    timeframe === '24H'
      ? [avgEc - 0.14, avgEc - 0.08, avgEc - 0.02, avgEc + 0.06, avgEc + 0.03, avgEc - 0.04, avgEc]
      : [avgEc - 0.22, avgEc - 0.12, avgEc + 0.05, avgEc + 0.11, avgEc - 0.06, avgEc + 0.02, avgEc];
  const phSeries =
    timeframe === '24H'
      ? [avgPh - 0.1, avgPh - 0.04, avgPh + 0.05, avgPh + 0.11, avgPh + 0.04, avgPh - 0.02, avgPh]
      : [avgPh - 0.15, avgPh - 0.05, avgPh + 0.12, avgPh + 0.08, avgPh - 0.06, avgPh + 0.03, avgPh];
  const vpdSeries =
    timeframe === '24H'
      ? [avgVpd - 0.18, avgVpd - 0.06, avgVpd + 0.14, avgVpd + 0.21, avgVpd + 0.09, avgVpd - 0.03, avgVpd]
      : [avgVpd - 0.12, avgVpd + 0.08, avgVpd + 0.18, avgVpd - 0.05, avgVpd + 0.1, avgVpd + 0.02, avgVpd];

  const timeLabels =
    timeframe === '24H' ? ['00:00', '08:00', '16:00', 'Now'] : ['7d', '5d', '2d', 'Today'];

  const farmGateways = gateways.filter((g) => g.farmId === activeFarm.id);

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={styles.sectionHeading}>Trends & Link Health</Text>
          <Text style={styles.mutedSmall}>
            Farm-Specific EC · pH · VPD & IntelliLink Schematic
          </Text>
        </View>
        {/* Compact Slide Switch: 24H | 7D */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#E5E7EB',
            borderRadius: 999,
            padding: 3,
          }}
        >
          {(['24H', '7D'] as const).map((tf) => {
            const active = timeframe === tf;
            return (
              <TouchableOpacity
                key={tf}
                onPress={() => setTimeframe(tf)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: active ? '#0F172A' : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: active ? '#FFFFFF' : '#4B5563',
                  }}
                >
                  {tf}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Farm Dropdown Selector (scales cleanly to any number of farms) */}
      <View style={styles.whiteCard}>
        <Text style={styles.inputLabel}>Selected Farm</Text>
        <TouchableOpacity
          onPress={() => setFarmMenuOpen((v) => !v)}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#CBD5E1',
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: 10,
            backgroundColor: '#F8FAFC',
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1 }}>
            {activeFarm.name}
          </Text>
          <ChevronDown size={16} color="#4B5563" />
        </TouchableOpacity>
        {farmMenuOpen && (
          <View
            style={{
              marginTop: 6,
              borderWidth: 1,
              borderColor: '#E5E7EB',
              borderRadius: 10,
              backgroundColor: '#FFFFFF',
              overflow: 'hidden',
            }}
          >
            {farms.map((f) => {
              const isSel = f.id === activeFarm.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  onPress={() => {
                    setSelectedFarmId(f.id);
                    setFarmMenuOpen(false);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    backgroundColor: isSel ? '#F0FDF4' : '#FFFFFF',
                    borderBottomWidth: 1,
                    borderBottomColor: '#F3F4F6',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: isSel ? '800' : '600',
                      color: isSel ? '#15803D' : '#111827',
                    }}
                  >
                    {f.name}
                  </Text>
                  <Text style={styles.mutedSmall}>{f.location}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* 3 Essential Farm-Specific Charts */}
      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 140 }}>
            EC Conductivity
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: '#15803D' }}>
            {avgEc.toFixed(2)} mS/cm
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          Plant Food Strength in Water · {activeFarm.name} · Target: 1.4 – 2.6 mS
        </Text>
        <TrendSparkChartSvg
          values={ecSeries}
          safeMin={1.4}
          safeMax={2.6}
          strokeColor="#15803D"
          bandColor="#BBF7D0"
          labels={timeLabels}
        />
      </View>

      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 140 }}>
            pH Acidity Drift
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: '#0284C7' }}>
            {avgPh.toFixed(2)} pH
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          How easily roots absorb food · Safe Band: 5.5 – 6.2 pH
        </Text>
        <TrendSparkChartSvg
          values={phSeries}
          safeMin={5.5}
          safeMax={6.2}
          strokeColor="#0284C7"
          bandColor="#BAE6FD"
          labels={timeLabels}
        />
      </View>

      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 150 }}>
            Vapor Pressure Deficit (VPD)
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '900', color: '#D97706' }}>
            {avgVpd.toFixed(2)} kPa
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          How fast leaves pull water & breathe · Ideal: 0.8 – 1.2 kPa
        </Text>
        <TrendSparkChartSvg
          values={vpdSeries}
          safeMin={0.8}
          safeMax={1.2}
          strokeColor="#D97706"
          bandColor="#FDE68A"
          labels={timeLabels}
        />
      </View>

      {/* IntelliLink Connection Schematic for Selected Farm */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 6 }]}>
          <Activity size={16} color="#15803D" />
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827' }}>
            IntelliLink Connection Schematic
          </Text>
        </View>
        <Text style={[styles.mutedSmall, { marginBottom: 10 }]}>
          Live path from Cloud → Raspberry Pi Gateway → {activeFarm.name}
        </Text>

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
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                  Cloud ──TLS──▶ {gw.id} ({gw.ipAddress})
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
                    onPress={() => onInspectFacility(activeFarm.id, l.facilityId)}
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

/* ==================== TAB 2: YIELD CALCULATOR & HARVEST LOG CRUD ==================== */
interface YieldTabViewProps {
  farms: FarmEstate[];
  batches: YieldBatchRecord[];
  cropRecipes: CropRecipe[];
  showRecorder: boolean;
  onCloseRecorder: () => void;
  onAddBatch: (input: RecordHarvestInput) => { ok: true } | { ok: false; error: string };
  onUpdateBatch: (
    batchId: string,
    updates: { crop: string; totalKg: number; areaSqM: number; gradeAPercent: number }
  ) => void;
  onDeleteBatch: (batchId: string) => void;
  onApplyRecipe: (farmId: string, facilityId: string, recipe: CropRecipe) => void;
}

export const YieldTabView: React.FC<YieldTabViewProps> = ({
  farms,
  batches,
  cropRecipes,
  showRecorder,
  onCloseRecorder,
  onAddBatch,
  onUpdateBatch,
  onDeleteBatch,
  onApplyRecipe,
}) => {
  const [recipeTargetFacId, setRecipeTargetFacId] = useState(
    farms[0]?.facilities[0]?.id || ''
  );
  const [appliedRecipeMsg, setAppliedRecipeMsg] = useState<string | null>(null);
  const [farmId, setFarmId] = useState(farms[0]?.id || '');
  const [yieldFarmMenuOpen, setYieldFarmMenuOpen] = useState(false);
  const [yieldCropFilter, setYieldCropFilter] = useState<string>('ALL');
  const [yieldCropMenuOpen, setYieldCropMenuOpen] = useState(false);
  const [yieldPeriod, setYieldPeriod] = useState<'Month' | 'Quarter' | 'Year'>('Month');

  const selectedFarm = farms.find((f) => f.id === farmId) || farms[0];
  const farmCropOptions = Array.from(
    new Set([
      ...selectedFarm.facilities.map((fac) => fac.crop).filter(Boolean),
      ...batches.filter((b) => b.farmId === selectedFarm.id).map((b) => b.crop),
    ])
  );
  const filteredBatches = batches.filter((b) => {
    if (b.farmId !== selectedFarm.id) return false;
    if (yieldCropFilter === 'ALL') return true;
    return b.crop.toLowerCase().includes(yieldCropFilter.toLowerCase().split(' ')[0]);
  });
  const matchingRecipes = cropRecipes.filter((rec) => {
    const firstWord = rec.crop.toLowerCase().split(' ')[0];
    if (yieldCropFilter !== 'ALL') {
      return (
        rec.crop.toLowerCase().includes(yieldCropFilter.toLowerCase().split(' ')[0]) ||
        yieldCropFilter.toLowerCase().includes(firstWord)
      );
    }
    const farmText = `${selectedFarm.crop} ${selectedFarm.facilities.map((f) => f.crop).join(' ')}`.toLowerCase();
    return farmText.includes(firstWord) || rec.crop.toLowerCase().split(' ').some((w) => w.length > 4 && farmText.includes(w));
  });
  const visibleRecipes = matchingRecipes.length > 0 ? matchingRecipes : cropRecipes.slice(0, 1);

  const [facilityName, setFacilityName] = useState(
    selectedFarm?.facilities[0]?.name || 'Venlo Bay 01'
  );
  const [crop, setCrop] = useState('Vine Tomatoes');
  const [batchCode, setBatchCode] = useState('');
  const [totalKgInput, setTotalKgInput] = useState('1200');
  const [areaInput, setAreaInput] = useState('40');
  const [cycleInput, setCycleInput] = useState('45');
  const [gradeAKgInput, setGradeAKgInput] = useState('1140');
  const [brixInput, setBrixInput] = useState('8.2');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCrop, setEditCrop] = useState('');
  const [editKg, setEditKg] = useState('');
  const [editArea, setEditArea] = useState('');

  const previewCalc = calculateHarvestMetrics({
    totalKg: parseFloat(totalKgInput) || 0,
    areaSqM: parseFloat(areaInput) || 1,
    cycleDays: parseFloat(cycleInput) || 1,
    gradeAKg: parseFloat(gradeAKgInput) || 0,
  });

  const displayBatches = filteredBatches.length > 0 ? filteredBatches : batches.filter((b) => b.farmId === selectedFarm.id);
  const totalKgAll = displayBatches.reduce((sum, b) => sum + b.totalKg, 0);
  const meanDensityNum =
    displayBatches.reduce((sum, b) => sum + b.yieldDensity, 0) / Math.max(1, displayBatches.length);
  const meanDensity = meanDensityNum.toFixed(1);
  const avgGradeA = (
    displayBatches.reduce((sum, b) => sum + b.gradeAPercent, 0) / Math.max(1, displayBatches.length)
  ).toFixed(1);

  const yieldTrendValues =
    yieldPeriod === 'Month'
      ? [meanDensityNum * 0.84, meanDensityNum * 0.9, meanDensityNum * 0.95, meanDensityNum * 0.98, meanDensityNum]
      : yieldPeriod === 'Quarter'
        ? [meanDensityNum * 0.78, meanDensityNum * 0.88, meanDensityNum * 0.94, meanDensityNum]
        : [meanDensityNum * 0.72, meanDensityNum * 0.86, meanDensityNum];
  const yieldTrendLabels =
    yieldPeriod === 'Month'
      ? ['M1', 'M2', 'M3', 'M4', 'Now']
      : yieldPeriod === 'Quarter'
        ? ['Q1', 'Q2', 'Q3', 'Q4']
        : ['2024', '2025', '2026'];

  const handleSaveBatch = () => {
    setErrMsg(null);
    const res = onAddBatch({
      batchCode,
      farmId: selectedFarm.id,
      facilityName,
      crop,
      totalKg: parseFloat(totalKgInput) || 0,
      areaSqM: parseFloat(areaInput) || 0,
      cycleDays: parseFloat(cycleInput) || 30,
      gradeAKg: parseFloat(gradeAKgInput) || 0,
      avgBrix: parseFloat(brixInput) || 7.5,
    });
    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    setBatchCode('');
    onCloseRecorder();
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionHeading}>Farm Yield & Calculator</Text>
          <Text style={styles.mutedSmall}>
            Output Trend (Month / Quarter / Year) & Farm Recipes
          </Text>
        </View>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            {displayBatches.length} BATCHES
          </Text>
        </View>
      </View>

      {/* Farm & Product Filters + Period Slide Toggle */}
      <View style={styles.whiteCard}>
        <View style={styles.grid2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Farm</Text>
            <TouchableOpacity
              onPress={() => {
                setYieldFarmMenuOpen((v) => !v);
                setYieldCropMenuOpen(false);
              }}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#CBD5E1',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: '#F8FAFC',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#111827', flex: 1 }} numberOfLines={1}>
                {selectedFarm.name.split(' ')[0]}
              </Text>
              <ChevronDown size={14} color="#4B5563" />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Product / Crop</Text>
            <TouchableOpacity
              onPress={() => {
                setYieldCropMenuOpen((v) => !v);
                setYieldFarmMenuOpen(false);
              }}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#CBD5E1',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: '#F8FAFC',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#111827', flex: 1 }} numberOfLines={1}>
                {yieldCropFilter === 'ALL' ? 'All Crops' : yieldCropFilter}
              </Text>
              <ChevronDown size={14} color="#4B5563" />
            </TouchableOpacity>
          </View>
        </View>

        {yieldFarmMenuOpen && (
          <View style={{ marginTop: 6, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8, overflow: 'hidden' }}>
            {farms.map((f) => (
              <TouchableOpacity
                key={f.id}
                onPress={() => {
                  setFarmId(f.id);
                  setYieldCropFilter('ALL');
                  if (f.facilities[0]) setFacilityName(f.facilities[0].name);
                  setYieldFarmMenuOpen(false);
                }}
                style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: f.id === selectedFarm.id ? '#F0FDF4' : '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#111827' }}>{f.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {yieldCropMenuOpen && (
          <View style={{ marginTop: 6, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8, overflow: 'hidden' }}>
            <TouchableOpacity
              onPress={() => {
                setYieldCropFilter('ALL');
                setYieldCropMenuOpen(false);
              }}
              style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: yieldCropFilter === 'ALL' ? '#F0FDF4' : '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#111827' }}>All Farm Crops</Text>
            </TouchableOpacity>
            {farmCropOptions.map((cOpt) => (
              <TouchableOpacity
                key={cOpt}
                onPress={() => {
                  setYieldCropFilter(cOpt);
                  setYieldCropMenuOpen(false);
                }}
                style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: yieldCropFilter === cOpt ? '#F0FDF4' : '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#111827' }}>{cOpt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={[styles.actionPairRow, { marginTop: 10 }]}>
          {(['Month', 'Quarter', 'Year'] as const).map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.presetBtn, yieldPeriod === p && styles.presetBtnActive]}
              onPress={() => setYieldPeriod(p)}
            >
              <Text style={[styles.presetText, yieldPeriod === p && styles.presetTextActive]}>
                {p}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Yield Output Trend Chart */}
      <View style={styles.whiteCard}>
        <View style={styles.rowBetweenCenter}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827', flex: 1, minWidth: 140 }}>
            Yield Output Trend ({yieldPeriod})
          </Text>
          <Text style={{ fontSize: 13.5, fontWeight: '900', color: '#15803D' }}>
            {meanDensity} kg/m²
          </Text>
        </View>
        <Text style={styles.mutedSmall}>
          {selectedFarm.name} · {yieldCropFilter === 'ALL' ? 'All Products' : yieldCropFilter}
        </Text>
        <TrendSparkChartSvg
          values={yieldTrendValues}
          safeMin={Math.max(10, meanDensityNum * 0.8)}
          safeMax={Math.max(20, meanDensityNum * 1.1)}
          strokeColor="#15803D"
          bandColor="#BBF7D0"
          labels={yieldTrendLabels}
        />
      </View>

      {showRecorder && (
        <View style={styles.whiteCard}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 8 }}>
            Harvest Calculator & Log Form
          </Text>
          <Text style={styles.inputLabel}>Select Farm</Text>
          <View style={[styles.presetRow, { marginBottom: 8 }]}>
            {farms.map((f) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.presetBtn, selectedFarm.id === f.id && styles.presetBtnActive]}
                onPress={() => {
                  setFarmId(f.id);
                  if (f.facilities[0]) setFacilityName(f.facilities[0].name);
                }}
              >
                <Text
                  style={[
                    styles.presetText,
                    selectedFarm.id === f.id && styles.presetTextActive,
                  ]}
                >
                  {f.name.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>Crop Name *</Text>
          <TextInput
            value={crop}
            onChangeText={setCrop}
            placeholder="e.g. Vine Tomatoes"
            style={[styles.textInput, { marginBottom: 8 }]}
          />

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

          {/* Auto-Calculated Formula Box */}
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
              Grade A Packout = {previewCalc.gradeAPercent}% · Daily Rate ={' '}
              {previewCalc.dailyRateKg} kg/day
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
      )}

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Cumulative</Text>
          <Text style={styles.kpiValue}>{(totalKgAll / 1000).toFixed(1)}t</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Mean Density</Text>
          <Text style={styles.kpiValue}>{meanDensity} kg/m²</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Grade A</Text>
          <Text style={[styles.kpiValue, { color: '#15803D' }]}>{avgGradeA}%</Text>
        </View>
      </View>

      {displayBatches.map((b) => {
        const farmName = farms.find((f) => f.id === b.farmId)?.name || 'Farm Estate';
        const isEditing = editingId === b.id;
        return (
          <View key={b.id} style={styles.listCard}>
            <View style={styles.rowBetweenCenter}>
              <View style={[styles.rowGap8, { flex: 1 }]}>
                <TrendingUp size={15} color="#15803D" />
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', flex: 1 }}>
                  {b.crop}
                </Text>
              </View>
              <View style={styles.pinBadge}>
                <Text style={styles.pinBadgeText}>{b.batchCode}</Text>
              </View>
            </View>
            <Text style={styles.mutedSmall}>
              {farmName} · {b.facilityName} · {b.harvestDate}
            </Text>
            <View style={styles.farmCardFooter}>
              <Text style={styles.farmMeta}>
                <Text style={{ fontWeight: '800', color: '#111827' }}>
                  {b.totalKg.toLocaleString()} kg
                </Text>{' '}
                ({b.areaSqM} m²) · {b.yieldDensity} kg/m²
              </Text>
              <TouchableOpacity
                style={styles.crumbChip}
                onPress={() => {
                  if (isEditing) setEditingId(null);
                  else {
                    setEditingId(b.id);
                    setEditCrop(b.crop);
                    setEditKg(String(b.totalKg));
                    setEditArea(String(b.areaSqM));
                  }
                }}
              >
                <Text style={styles.crumbChipText}>{isEditing ? 'Close' : 'Edit'}</Text>
              </TouchableOpacity>
            </View>

            {isEditing && (
              <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 6 }}>
                <TextInput value={editCrop} onChangeText={setEditCrop} style={styles.textInput} />
                <View style={styles.grid2}>
                  <TextInput value={editKg} onChangeText={setEditKg} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                  <TextInput value={editArea} onChangeText={setEditArea} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                </View>
                <View style={styles.actionPairRow}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => {
                      onUpdateBatch(b.id, {
                        crop: editCrop,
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

      {/* AI Crop Feeding Recipes (Synced with Historical Yield & Growth Stage) */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 4 }]}>
          <Sparkles size={16} color="#15803D" />
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
            AI Crop Feeding Recipes
          </Text>
        </View>
        <Text style={[styles.mutedSmall, { marginBottom: 8 }]}>
          Showing recipes for {selectedFarm.name} ({yieldCropFilter === 'ALL' ? selectedFarm.crop : yieldCropFilter}). Browse other crops in Profile → Recipe Manual.
        </Text>

        <Text style={styles.inputLabel}>Apply Target to Facility ({selectedFarm.name})</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {selectedFarm.facilities.slice(0, 4).map((fac) => {
            const active = fac.id === (recipeTargetFacId || selectedFarm.facilities[0]?.id);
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

        {appliedRecipeMsg && (
          <Text style={[styles.successText, { marginBottom: 8 }]}>{appliedRecipeMsg}</Text>
        )}

        <View style={{ gap: 8 }}>
          {visibleRecipes.map((rec) => (
            <View
              key={rec.id}
              style={{
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#F8FAFC',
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
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A', flex: 1, minWidth: 140 }}>
                  EC {rec.targetEc.toFixed(1)} · pH {rec.targetPh.toFixed(1)} · VPD {rec.targetVpd.toFixed(2)}
                </Text>
                <TouchableOpacity
                  style={styles.smallPulseBtn}
                  onPress={() => {
                    const targetFac =
                      selectedFarm.facilities.find((f) => f.id === recipeTargetFacId) ||
                      selectedFarm.facilities[0];
                    if (!targetFac) return;
                    onApplyRecipe(selectedFarm.id, targetFac.id, rec);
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
      </View>
    </View>
  );
};

/* ==================== TAB 4: ALARMS & INTERACTIVE THRESHOLD RULES ==================== */
interface AlarmsViewProps {
  farms: FarmEstate[];
  activeAlarms: AlarmEvent[];
  thresholdBreaches: DerivedThresholdBreach[];
  historicalAlarms: HistoricalAlarmRecord[];
  onAcknowledgeAlarm: (alarmId: string) => Promise<void>;
  onInspectController: (farmId: string, facilityId: string, controllerId: string) => void;
  onUpdateControllerSettings: (
    farmId: string,
    facilityId: string,
    controllerId: string,
    nextSettings: ControllerSettings
  ) => void;
}

export const AlarmsView: React.FC<AlarmsViewProps> = ({
  farms,
  activeAlarms,
  thresholdBreaches,
  historicalAlarms,
  onAcknowledgeAlarm,
  onInspectController,
  onUpdateControllerSettings,
}) => {
  const [alarmSubTab, setAlarmSubTab] = useState<'active' | 'history'>('active');
  const [timeframeFilter, setTimeframeFilter] = useState<'24H' | '7D'>('24H');

  const filteredHistory = historicalAlarms.filter((h) =>
    timeframeFilter === '24H' ? h.timeframe === '24H' : true
  );
  const activeCount = activeAlarms.length + thresholdBreaches.length;
  const totalEventsCount = filteredHistory.length + (timeframeFilter === '24H' ? activeCount : activeCount);
  const criticalCount =
    filteredHistory.filter((h) => h.severity === 'CRITICAL').length + thresholdBreaches.length;
  const resolvedCount = filteredHistory.filter((h) => h.resolution !== 'LOCKOUT').length;
  const flatControllers: {
    farmId: string;
    facilityId: string;
    ctrl: FacilityNode['controllers'][number];
  }[] = [];

  farms.forEach((f) =>
    f.facilities.forEach((fac) =>
      fac.controllers.forEach((ctrl) =>
        flatControllers.push({ farmId: f.id, facilityId: fac.id, ctrl })
      )
    )
  );

  const [ruleTargetId, setRuleTargetId] = useState(flatControllers[0]?.ctrl.id || '');
  const selectedRuleEntry =
    flatControllers.find((item) => item.ctrl.id === ruleTargetId) || flatControllers[0];

  const adjust = (
    patch: Partial<ControllerSettings>
  ) => {
    if (!selectedRuleEntry) return;
    onUpdateControllerSettings(
      selectedRuleEntry.farmId,
      selectedRuleEntry.facilityId,
      selectedRuleEntry.ctrl.id,
      { ...selectedRuleEntry.ctrl.settings, ...patch }
    );
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={styles.sectionHeading}>Alarms & Limit Setup</Text>
          <Text style={styles.mutedSmall}>Threshold Monitoring & Auto Dosing Lockouts</Text>
        </View>
        <View
          style={[
            styles.pillBadge,
            {
              backgroundColor:
                activeAlarms.length + thresholdBreaches.length > 0 ? '#FEE2E2' : '#DCFCE7',
            },
          ]}
        >
          <Text
            style={[
              styles.pillBadgeText,
              {
                color:
                  activeAlarms.length + thresholdBreaches.length > 0 ? '#DC2626' : '#15803D',
              },
            ]}
          >
            {activeAlarms.length + thresholdBreaches.length > 0
              ? `${activeAlarms.length + thresholdBreaches.length} ALERTS`
              : 'ALL CLEAR'}
          </Text>
        </View>
      </View>

      {/* 24H / 7D Filter + Dynamic Stat Cards */}
      <View style={styles.actionPairRow}>
        {(['24H', '7D'] as const).map((tf) => (
          <TouchableOpacity
            key={tf}
            style={[styles.presetBtn, timeframeFilter === tf && styles.presetBtnActive]}
            onPress={() => setTimeframeFilter(tf)}
          >
            <Text style={[styles.presetText, timeframeFilter === tf && styles.presetTextActive]}>
              {tf === '24H' ? 'Last 24 Hours' : 'Last 7 Days'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{timeframeFilter} Events</Text>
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
            Active & Limits ({activeCount})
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
          {/* Active Threshold Breaches */}
      {thresholdBreaches.map((breach) => (
        <TouchableOpacity
          key={`${breach.controllerId}-breach`}
          style={[styles.whiteCard, { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' }]}
          onPress={() =>
            onInspectController(breach.farmId, breach.facilityId, breach.controllerId)
          }
        >
          <View style={styles.rowBetweenCenter}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309', flex: 1, minWidth: 0 }}>
              THRESHOLD ALARM · DOSING PAUSED
            </Text>
            <ChevronRight size={14} color="#B45309" />
          </View>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginTop: 3 }}>
            {breach.controllerName} ({breach.controllerSerial})
          </Text>
          <Text style={{ fontSize: 11.5, color: '#78350F', marginTop: 2 }}>
            {breach.farmName} · {breach.facilityName}
          </Text>
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 }}>
            {breach.reason}
          </Text>
        </TouchableOpacity>
      ))}

      {activeAlarms.length === 0 && thresholdBreaches.length === 0 && (
        <View style={[styles.whiteCardCenter, { paddingVertical: 20 }]}>
          <CircleCheck size={32} color="#15803D" />
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 8 }}>
            All Controllers Within Safe Limits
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

      {/* Interactive High / Low Alarm Rules Setter */}
      {selectedRuleEntry && (
        <View style={styles.whiteCard}>
          <View style={[styles.rowGap8, { marginBottom: 6 }]}>
            <Sliders size={16} color="#15803D" />
            <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
              Configure Alarm Thresholds
            </Text>
          </View>
          <Text style={[styles.mutedSmall, { marginBottom: 8 }]}>
            Select a controller below to set EC / pH High-Low alarm limits and safety lockout:
          </Text>

          <View style={[styles.presetRow, { marginBottom: 12 }]}>
            {flatControllers.slice(0, 6).map(({ ctrl }) => {
              const active = ctrl.id === selectedRuleEntry.ctrl.id;
              return (
                <TouchableOpacity
                  key={ctrl.id}
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                  onPress={() => setRuleTargetId(ctrl.id)}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {ctrl.serial}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ gap: 10 }}>
            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>EC Low Limit (mS)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecLowLimit: Number(
                        Math.max(0.2, selectedRuleEntry.ctrl.settings.ecLowLimit - 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.ecLowLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecLowLimit: Number(
                        Math.min(
                          selectedRuleEntry.ctrl.settings.ecHighLimit - 0.2,
                          selectedRuleEntry.ctrl.settings.ecLowLimit + 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>EC High Limit (mS)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecHighLimit: Number(
                        Math.max(
                          selectedRuleEntry.ctrl.settings.ecLowLimit + 0.2,
                          selectedRuleEntry.ctrl.settings.ecHighLimit - 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.ecHighLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecHighLimit: Number(
                        Math.min(5.0, selectedRuleEntry.ctrl.settings.ecHighLimit + 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>pH Low Limit</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phLowLimit: Number(
                        Math.max(4.0, selectedRuleEntry.ctrl.settings.phLowLimit - 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.phLowLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phLowLimit: Number(
                        Math.min(
                          selectedRuleEntry.ctrl.settings.phHighLimit - 0.2,
                          selectedRuleEntry.ctrl.settings.phLowLimit + 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>pH High Limit</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phHighLimit: Number(
                        Math.max(
                          selectedRuleEntry.ctrl.settings.phLowLimit + 0.2,
                          selectedRuleEntry.ctrl.settings.phHighLimit - 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.phHighLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phHighLimit: Number(
                        Math.min(8.5, selectedRuleEntry.ctrl.settings.phHighLimit + 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.presetBtn,
                selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm && styles.presetBtnActive,
              ]}
              onPress={() =>
                adjust({
                  autoLockoutOnAlarm: !selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm,
                })
              }
            >
              <Text
                style={[
                  styles.presetText,
                  selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm && styles.presetTextActive,
                ]}
              >
                Auto-Pause Dosing on Alarm Breach:{' '}
                {selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm ? 'ON' : 'OFF'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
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
  hasToken: boolean;
  connectionMode: ConnectionMode;
  onUpdateProfile: (
    nextProfile: OperatorProfile
  ) => { ok: true } | { ok: false; error: string };
  onConfigureConnection: (
    rawEndpoint: string,
    token: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onResetCredentials: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  operatorProfile,
  cropRecipes,
  endpointUrl,
  hasToken,
  connectionMode,
  onUpdateProfile,
  onConfigureConnection,
  onResetCredentials,
}) => {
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
  const [urlInput, setUrlInput] = useState(endpointUrl);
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
    const res = await onConfigureConnection(urlInput, tokenInput);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setTokenInput('');
    setStatusMsg(
      urlInput.trim()
        ? 'Site bridge TLS connection saved securely.'
        : 'Switched to Safe Demo Simulation Mode.'
    );
  };

  const handleWipe = async () => {
    await onResetCredentials();
    setUrlInput('');
    setTokenInput('');
    setErrorMsg(null);
    setStatusMsg('Credentials cleared. Running in Safe Demo Mode.');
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
        setOtaStatusMsg('You already have the latest version installed.');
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
          <View>
            <Text style={styles.inputLabel}>Role</Text>
            <TextInput value={role} onChangeText={setRole} style={styles.textInput} />
          </View>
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

      {/* Expo Cloud CDN OTA Updater */}
      <View style={styles.whiteCard}>
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 4 }}>
          App Version & Cloud OTA Updates
        </Text>
        <Text style={{ fontSize: 11.5, color: '#6B7280', marginBottom: 8 }}>
          Version 1.0.0 · Channel:{' '}
          {Updates.channel || (Platform.OS === 'web' ? 'web' : 'expo-go / local')}
        </Text>
        {otaStatusMsg && (
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#15803D', marginBottom: 8 }}>
            {otaStatusMsg}
          </Text>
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

      {/* Collapsed Technician / Server Link Settings */}
      <View style={styles.whiteCard}>
        <TouchableOpacity
          style={styles.rowBetweenCenter}
          onPress={() => setShowTechLink((v) => !v)}
        >
          <View style={[styles.rowGap8, { flex: 1, minWidth: 0 }]}>
            <ShieldCheck size={16} color="#4B5563" />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#374151', flex: 1, flexShrink: 1 }}>
              Advanced · Site Technician Server Link
            </Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D', flexShrink: 0 }}>
            {showTechLink ? 'Hide' : 'Show'}
          </Text>
        </TouchableOpacity>

        {showTechLink && (
          <View style={{ marginTop: 10 }}>
            <Text style={{ fontSize: 11, color: '#4B5563', lineHeight: 16, marginBottom: 8 }}>
              Optional: connect directly to a custom on-site IntelliLink Raspberry Pi API
              using HTTPS encryption (cleartext public HTTP is blocked for safety).
            </Text>

            <Text style={styles.inputLabel}>Site Server URL (HTTPS or Private LAN)</Text>
            <TextInput
              value={urlInput}
              onChangeText={setUrlInput}
              placeholder="https://edge.yourfarm.com or http://192.168.1.50:8080"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.textInput}
            />

            <Text style={[styles.inputLabel, { marginTop: 10 }]}>
              Technician API Bearer Token {hasToken ? '(Saved in Vault)' : '(Optional)'}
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

            {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
            {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}

            <TouchableOpacity
              style={[styles.primaryDarkBtn, { marginTop: 12 }]}
              onPress={handleSaveEdge}
            >
              <Wifi size={15} color="#34D399" />
              <Text style={styles.primaryDarkBtnText}>Save & Connect Safely</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryOutlineBtn} onPress={handleWipe}>
              <Text style={styles.secondaryOutlineText}>
                Wipe Credentials & Use Safe Demo
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};
