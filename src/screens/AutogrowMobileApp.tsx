import React, { useState, useEffect } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  CircleCheck,
  Cpu,
  Droplet,
  Layers,
  Lock,
  ShieldCheck,
  Sliders,
  Thermometer,
  TrendingUp,
  User,
} from 'lucide-react-native';
import { useMobileTelemetry } from '../hooks/useMobileTelemetry';
import { EcGaugeSvg } from '../components/graphics/NativeGraphics';
import {
  AddFarmView,
  ControllersListView,
  DeviceHubView,
  FacilitiesListView,
  FarmsHomeView,
  LinkControllerView,
  ProfileView,
  YieldTabView,
} from '../components/HierarchyScreens';
import type {
  ActuatorId,
  AttachedSensor,
  DosingMode,
  ScreenTab,
} from '../types/telemetry';
import { clampTargetEc } from '../utils/security';
import { mobileStyles as styles } from '../styles/mobileStyles';

export const AutogrowMobileApp: React.FC = () => {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width > 560;

  const {
    farms,
    gateways,
    yieldBatches,
    attentionCount,
    selectedFarm,
    selectedFacility,
    selectedController,
    isControllerThresholdLocked,
    selectFarm,
    selectFacility,
    selectController,
    selectControllerByLocation,
    addFarm,
    addFacility,
    linkControllerToFacility,
    updateControllerSettings,
    metrics,
    actuators,
    activeAlarms,
    setpoint,
    connectionMode,
    endpointUrl,
    hasToken,
    configureConnection,
    resetToDemoMode,
    triggerActuatorPulse,
    acknowledgeAlarm,
  } = useMobileTelemetry();

  // Farms is the default main page (center tab of bottom nav: Device | Yield | Farms | Alarms | Profile)
  const [activeScreen, setActiveScreen] = useState<ScreenTab>('farms');
  const [dosingMode, setDosingMode] = useState<DosingMode>('Auto');
  const [selectedStage, setSelectedStage] = useState<string>('Bloom');
  const [targetEC, setTargetEC] = useState<number>(setpoint.target_ec || 1.8);
  const [lastDoseMsg, setLastDoseMsg] = useState<string>('12 mins ago');
  const [showControllerConfig, setShowControllerConfig] = useState<boolean>(false);

  useEffect(() => {
    setTargetEC(clampTargetEc(setpoint.target_ec || 1.8));
    setShowControllerConfig(false);
  }, [setpoint.target_ec, selectedFacility.id, selectedController.id]);

  // Mandatory Two-Step Safety Confirmation before any pump/valve command
  const [pendingPulse, setPendingPulse] = useState<{
    actuatorId: ActuatorId;
    label: string;
    durationSec: number;
  } | null>(null);
  const [pulseFeedback, setPulseFeedback] = useState<string | null>(null);

  const stagePresets = [
    { label: 'Seedling', target: 0.8 },
    { label: 'Veg', target: 1.4 },
    { label: 'Bloom', target: 1.8 },
    { label: 'Peak', target: 2.2 },
  ];

  const isInterlockLocked = dosingMode === 'Off' || isControllerThresholdLocked;

  const requestSafePulse = (actuatorId: ActuatorId, label: string, durationSec: number) => {
    if (dosingMode === 'Off') {
      setPulseFeedback('Blocked: Dosing mode is set to OFF (Safety Lock active).');
      setTimeout(() => setPulseFeedback(null), 2600);
      return;
    }
    if (isControllerThresholdLocked) {
      setPulseFeedback('Blocked: Alarm Lockout active — readings out of High/Low bounds.');
      setTimeout(() => setPulseFeedback(null), 2600);
      return;
    }
    setPendingPulse({ actuatorId, label, durationSec });
  };

  const confirmAndRunPulse = async () => {
    if (!pendingPulse) return;
    const { actuatorId, label, durationSec } = pendingPulse;
    setPendingPulse(null);
    const ok = await triggerActuatorPulse(actuatorId, durationSec);
    if (ok) {
      setLastDoseMsg(`Just now (${selectedController.serial} · ${label} · ${durationSec}s)`);
      setPulseFeedback(`Dispatched ${durationSec}s bounded pulse to ${label}`);
    } else {
      setPulseFeedback('Command rejected or Edge Server unreachable.');
    }
    setTimeout(() => setPulseFeedback(null), 2800);
  };

  const statusBadgeText =
    connectionMode === 'CONNECTED'
      ? 'TLS EDGE ONLINE'
      : connectionMode === 'CONNECTING'
        ? 'CONNECTING...'
        : connectionMode === 'OFFLINE'
          ? 'EDGE OFFLINE'
          : 'SAFE DEMO MODE';

  const statusBadgeColor =
    connectionMode === 'CONNECTED'
      ? '#15803D'
      : connectionMode === 'DEMO_SAFE'
        ? '#0369A1'
        : '#B45309';

  const statusBadgeBg =
    connectionMode === 'CONNECTED'
      ? '#DCFCE7'
      : connectionMode === 'DEMO_SAFE'
        ? '#E0F2FE'
        : '#FEF3C7';

  const getLiveSensorDisplayValue = (sensor: AttachedSensor): string => {
    switch (sensor.type) {
      case 'ec':
        return metrics.ec.toFixed(2);
      case 'ph':
        return metrics.ph.toFixed(2);
      case 'vpd':
        return metrics.vpd.toFixed(2);
      case 'vwc':
        return metrics.vwc.toFixed(1);
      case 'temp':
        return metrics.temp_water.toFixed(1);
      case 'co2':
        return String(metrics.co2);
      default:
        return String(sensor.value);
    }
  };

  const ctrlSettings = selectedController.settings;

  return (
    <SafeAreaView style={[styles.safeRoot, isWideWeb && styles.wideRoot]}>
      <View style={[styles.phoneContainer, isWideWeb && styles.phoneDesktopFrame]}>
        <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
          {/* ================= TAB 1: DEVICE (INTELLILINK GATEWAYS) ================= */}
          {activeScreen === 'device' && (
            <DeviceHubView
              farms={farms}
              gateways={gateways}
              onInspectController={(farmId, facilityId, controllerId) => {
                selectControllerByLocation(farmId, facilityId, controllerId);
                setActiveScreen('controller_detail');
              }}
            />
          )}

          {/* ================= TAB 2: YIELD (HARVEST ANALYTICS) ================= */}
          {activeScreen === 'yield' && (
            <YieldTabView farms={farms} batches={yieldBatches} />
          )}

          {/* ================= TAB 3 (DEFAULT MAIN): FARMS ================= */}
          {activeScreen === 'farms' && (
            <FarmsHomeView
              farms={farms}
              attentionCount={attentionCount}
              connectionMode={connectionMode}
              statusBadgeText={statusBadgeText}
              statusBadgeColor={statusBadgeColor}
              statusBadgeBg={statusBadgeBg}
              onOpenFarm={(farmId) => {
                selectFarm(farmId);
                setActiveScreen('facilities');
              }}
              onOpenAddFarm={() => setActiveScreen('add_farm')}
            />
          )}

          {/* ================= ADD FARM / PLACE SCREEN ================= */}
          {activeScreen === 'add_farm' && (
            <AddFarmView
              onBack={() => setActiveScreen('farms')}
              onCreateFarm={(input) => {
                const res = addFarm(input);
                if (res.ok) {
                  setActiveScreen('facilities');
                }
                return res;
              }}
            />
          )}

          {/* ================= DRILL-DOWN LEVEL 2: FACILITIES ================= */}
          {activeScreen === 'facilities' && (
            <FacilitiesListView
              farm={selectedFarm}
              onBackToFarms={() => setActiveScreen('farms')}
              onOpenFacility={(facilityId) => {
                selectFacility(facilityId);
                setActiveScreen('controllers');
              }}
              onAddFacility={(farmId, input) => {
                const res = addFacility(farmId, input);
                if (res.ok) {
                  setActiveScreen('controllers');
                }
                return res;
              }}
            />
          )}

          {/* ================= DRILL-DOWN LEVEL 3: CONTROLLERS ================= */}
          {activeScreen === 'controllers' && (
            <ControllersListView
              farm={selectedFarm}
              facility={selectedFacility}
              selectedControllerId={selectedController.id}
              onBackToFacilities={() => setActiveScreen('facilities')}
              onJumpToFarms={() => setActiveScreen('farms')}
              onSelectController={(controllerId) => {
                selectController(controllerId);
                setActiveScreen('controller_detail');
              }}
              onOpenLinkController={() => setActiveScreen('link_controller')}
            />
          )}

          {/* ================= LINK CONTROLLER VIA INTELLILINK (WITHIN FACILITY) ================= */}
          {activeScreen === 'link_controller' && (
            <LinkControllerView
              farm={selectedFarm}
              facility={selectedFacility}
              gateways={gateways}
              onBack={() => setActiveScreen('controllers')}
              onLink={(input) => {
                const res = linkControllerToFacility(input);
                if (res.ok) {
                  setActiveScreen('controller_detail');
                }
                return res;
              }}
            />
          )}

          {/* ================= DRILL-DOWN LEVEL 4: CONTROLLER (CONTROLS ABOVE -> SENSOR READINGS BELOW) ================= */}
          {activeScreen === 'controller_detail' && (
            <View style={styles.screenGap}>
              <View style={styles.rowBetweenCenter}>
                <TouchableOpacity
                  onPress={() => setActiveScreen('controllers')}
                  style={styles.backLinkRow}
                >
                  <ArrowLeft size={14} color="#15803D" />
                  <Text style={styles.backLinkText}>Controllers</Text>
                </TouchableOpacity>
                <View style={styles.rowGap8}>
                  <TouchableOpacity
                    onPress={() => setActiveScreen('facilities')}
                    style={styles.crumbChip}
                  >
                    <Text style={styles.crumbChipText}>Facilities</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setActiveScreen('farms')}
                    style={styles.crumbChip}
                  >
                    <Text style={styles.crumbChipText}>All Farms</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Controller & IntelliLink Identity Card (No +Attach Sensor or Link Edge/OTA buttons) */}
              <View style={styles.scopeBanner}>
                <Text style={styles.scopePathText}>
                  {selectedFarm.name} › {selectedFacility.name}
                </Text>
                <View style={styles.rowBetweenCenter}>
                  <Text style={styles.scopeCtrlTitle}>{selectedController.model}</Text>
                  <Text style={styles.scopeCtrlMeta}>{selectedController.serial}</Text>
                </View>
                <Text style={{ fontSize: 11, color: '#CBD5E1' }}>
                  Bridged via {selectedController.intelliLinkId} ({selectedController.usbPort}) · IP{' '}
                  {selectedController.ipAddress} · FW {selectedController.firmware}
                </Text>
                <View style={[styles.rowBetweenCenter, { marginTop: 4 }]}>
                  <View
                    style={[
                      styles.pillBadge,
                      {
                        backgroundColor: isInterlockLocked ? '#FEE2E2' : '#065F46',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: isInterlockLocked ? '#DC2626' : '#34D399' },
                      ]}
                    >
                      {dosingMode === 'Off'
                        ? 'LOCKED (OFF)'
                        : isControllerThresholdLocked
                          ? 'ALARM LOCKOUT · PAUSED'
                          : 'INTELLILINK INTERLOCK SAFE'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => setShowControllerConfig((v) => !v)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: '#1E293B',
                      borderWidth: 1,
                      borderColor: '#334155',
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                    }}
                  >
                    <Sliders size={11} color="#34D399" />
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' }}>
                      {showControllerConfig ? 'Hide Config' : 'Config & Wiring'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Expandable Edenic-style Device Settings & Wiring Diagram Panel */}
              {showControllerConfig && (
                <View style={styles.whiteCard}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 6 }}>
                    Controller Dosing Profile & Wiring Pinout
                  </Text>
                  <Text style={[styles.inputLabel, { marginTop: 4 }]}>Dosing Method</Text>
                  <View style={styles.presetRow}>
                    {(['Sequential', 'Proportional'] as const).map((pattern) => {
                      const active = ctrlSettings.dosingPattern === pattern;
                      return (
                        <TouchableOpacity
                          key={pattern}
                          style={[styles.presetBtn, active && styles.presetBtnActive]}
                          onPress={() =>
                            updateControllerSettings(
                              selectedFarm.id,
                              selectedFacility.id,
                              selectedController.id,
                              { ...ctrlSettings, dosingPattern: pattern }
                            )
                          }
                        >
                          <Text style={[styles.presetText, active && styles.presetTextActive]}>
                            {pattern}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.mutedSmall, { marginTop: 8 }]}>
                    Dose Interval: {ctrlSettings.doseIntervalSec}s · Day Cycle:{' '}
                    {ctrlSettings.dayStart}–{ctrlSettings.dayStop}
                  </Text>
                  <Text style={[styles.mutedSmall, { marginTop: 2 }]}>
                    Safety Cutoffs: EC {ctrlSettings.ecLowLimit.toFixed(1)}–
                    {ctrlSettings.ecHighLimit.toFixed(1)} mS · pH{' '}
                    {ctrlSettings.phLowLimit.toFixed(1)}–{ctrlSettings.phHighLimit.toFixed(1)}
                  </Text>

                  <View
                    style={{
                      marginTop: 10,
                      paddingTop: 8,
                      borderTopWidth: 1,
                      borderTopColor: '#E5E7EB',
                      gap: 3,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#111827' }}>
                      Terminal Wiring Diagram ({selectedController.serial}):
                    </Text>
                    <Text style={styles.monoSmall}>
                      OUT-1: Nutrient A · OUT-2: Nutrient B · OUT-3: Acid · OUT-4: Irrigation Valve
                    </Text>
                    <Text style={styles.monoSmall}>
                      IN: {selectedController.sensors.map((s) => `${s.pin}=${s.type.toUpperCase()}`).join(' · ')}
                    </Text>
                  </View>
                </View>
              )}

              {/* ==================== ABOVE: DOSING & CONTROLLER CONTROLS ==================== */}
              <View style={styles.rowBetweenCenter}>
                <Text style={styles.sectionHeading}>Controller & Dosing Controls</Text>
                <Text style={styles.monoSmall}>{selectedController.doseCountHour} DC/h</Text>
              </View>

              {isControllerThresholdLocked && (
                <View
                  style={{
                    backgroundColor: '#FEF3C7',
                    borderWidth: 1,
                    borderColor: '#F59E0B',
                    borderRadius: 10,
                    padding: 10,
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400E' }}>
                    Safety Lockout Active: Sensor readings exceeded High/Low threshold bounds. Dosing is paused to prevent overdose.
                  </Text>
                </View>
              )}

              {pulseFeedback && (
                <View style={styles.feedbackBanner}>
                  <Text style={styles.feedbackBannerText}>{pulseFeedback}</Text>
                </View>
              )}

              {/* Dosing Mode Interlock Switch */}
              <View style={[styles.whiteCard, styles.rowBetweenCenter]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Lock size={14} color="#374151" />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#374151' }}>
                    Dosing Mode:
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(['Auto', 'Manual', 'Off'] as const).map((mode) => {
                    const active = dosingMode === mode;
                    return (
                      <TouchableOpacity
                        key={mode}
                        style={[
                          styles.modeChip,
                          active && {
                            backgroundColor: mode === 'Off' ? '#DC2626' : '#111827',
                          },
                        ]}
                        onPress={() => setDosingMode(mode)}
                      >
                        <Text
                          style={[styles.modeChipText, active && { color: '#FFFFFF' }]}
                        >
                          {mode}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Target EC & Crop Stage Controls */}
              <View style={styles.whiteCard}>
                <View style={styles.rowBetweenCenter}>
                  <Text style={styles.cardSubTitle}>Target EC Setpoint:</Text>
                  <View style={styles.stepperRow}>
                    <TouchableOpacity
                      style={styles.stepCircleBtn}
                      onPress={() => setTargetEC((prev) => clampTargetEc(prev - 0.1))}
                    >
                      <Text style={styles.stepCircleText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.targetLabel}>
                      <Text style={{ color: '#15803D', fontWeight: '800' }}>
                        {targetEC.toFixed(1)}
                      </Text>{' '}
                      mS
                    </Text>
                    <TouchableOpacity
                      style={styles.stepCircleBtn}
                      onPress={() => setTargetEC((prev) => clampTargetEc(prev + 0.1))}
                    >
                      <Text style={styles.stepCircleText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[styles.presetRow, { marginTop: 10 }]}>
                  {stagePresets.map((st) => {
                    const active = selectedStage === st.label;
                    return (
                      <TouchableOpacity
                        key={st.label}
                        style={[styles.presetBtn, active && styles.presetBtnActive]}
                        onPress={() => {
                          setSelectedStage(st.label);
                          setTargetEC(clampTargetEc(st.target));
                        }}
                      >
                        <Text
                          style={[
                            styles.presetText,
                            active && styles.presetTextActive,
                          ]}
                        >
                          {st.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 4-Channel Pump Overrides (Two-Step Bounded Safety Modal) */}
              <View style={styles.pumpGrid}>
                {(
                  [
                    { id: 'pump-nutrient-a', name: 'Nutrient A (NPK)' },
                    { id: 'pump-nutrient-b', name: 'Nutrient B (Micro)' },
                    { id: 'pump-acid', name: 'pH Down (Acid)' },
                    { id: 'valve-irrigation-1', name: 'Irrigation Valve' },
                  ] as const
                ).map((ch) => {
                  const st = actuators[ch.id];
                  const isActive = st?.status === 'ACTIVE' && st.remaining_seconds > 0;
                  return (
                    <View
                      key={ch.id}
                      style={[styles.pumpCard, isActive && styles.pumpCardActive]}
                    >
                      <Text style={styles.pumpIdLabel}>{ch.id.toUpperCase()}</Text>
                      <Text style={styles.pumpName}>{ch.name}</Text>
                      <View style={styles.rowBetweenCenter}>
                        <Text style={[styles.pumpState, isActive && { color: '#15803D' }]}>
                          {isActive ? `RUNNING (${st.remaining_seconds}s)` : 'STANDBY'}
                        </Text>
                        <TouchableOpacity
                          style={[
                            styles.smallPulseBtn,
                            (isActive || isInterlockLocked) && { backgroundColor: '#CBD5E1' },
                          ]}
                          disabled={isActive}
                          onPress={() => requestSafePulse(ch.id, ch.name, 8)}
                        >
                          <Text style={styles.smallPulseBtnText}>Pulse 8s</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.primaryDarkBtn, isInterlockLocked && { backgroundColor: '#9CA3AF' }]}
                onPress={() => requestSafePulse('pump-acid', 'Nutrient Skid Calibration', 10)}
                activeOpacity={0.85}
              >
                <Droplet size={15} color="#76b82a" />
                <Text style={styles.primaryDarkBtnText}>Pulse Dose 10s (Confirm Required)</Text>
              </TouchableOpacity>

              <Text style={{ textAlign: 'center', fontSize: 11, color: '#6B7280' }}>
                Last command: {lastDoseMsg}
              </Text>

              {/* ==================== BELOW: LIVE SENSOR READINGS FROM INTELLILINK ==================== */}
              <View style={{ marginTop: 6 }}>
                <Text style={styles.sectionHeading}>
                  Sensor Readings ({selectedController.sensors.length})
                </Text>
                <Text style={styles.mutedSmall}>
                  Live telemetry read via {selectedController.intelliLinkId} (no manual sensor wiring setup needed)
                </Text>
              </View>

              {/* Curved EC Sweep Gauge */}
              <View style={styles.whiteCardCenter}>
                <Text style={styles.cardUpperLabel}>ELECTRICAL CONDUCTIVITY (EC)</Text>
                <EcGaugeSvg ec={metrics.ec} target={targetEC} lowLimit={1.4} highLimit={2.4} />
              </View>

              {/* pH, Water Temp, Air Temp, VPD, CO2 */}
              <View style={styles.grid2}>
                <View style={styles.metricTile}>
                  <View style={styles.metricIconRow}>
                    <Droplet size={13} color="#0284C7" />
                    <Text style={styles.metricTileLabel}>pH Level</Text>
                  </View>
                  <Text style={styles.metricTileVal}>{metrics.ph.toFixed(2)}</Text>
                  <Text style={styles.metricOkText}>Optimal (5.8–6.2)</Text>
                </View>
                <View style={styles.metricTile}>
                  <View style={styles.metricIconRow}>
                    <Thermometer size={13} color="#D97706" />
                    <Text style={styles.metricTileLabel}>Water Temp</Text>
                  </View>
                  <Text style={styles.metricTileVal}>{metrics.temp_water.toFixed(1)}°C</Text>
                  <Text style={styles.metricOkText}>Chiller Stable</Text>
                </View>
              </View>

              <View style={styles.kpiRow3}>
                <View style={styles.kpiCard}>
                  <Text style={styles.climateMicroLabel}>AIR TEMP</Text>
                  <Text style={styles.climateVal}>{metrics.temp_air.toFixed(1)}°C</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.climateMicroLabel}>VPD</Text>
                  <Text style={[styles.climateVal, { color: '#15803D' }]}>
                    {metrics.vpd.toFixed(2)} kPa
                  </Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.climateMicroLabel}>CO2</Text>
                  <Text style={styles.climateVal}>{metrics.co2}</Text>
                </View>
              </View>

              {/* Substrate Root-Zone VWC% & Pore Water EC */}
              <View style={styles.whiteCardCenter}>
                <Text style={styles.cardUpperLabel}>VOLUMETRIC WATER CONTENT (VWC)</Text>
                <Text style={styles.hugeMonoValue}>{metrics.vwc.toFixed(1)}%</Text>
                <Text style={styles.metricOkText}>
                  Pore EC: {metrics.rootzone_pore_ec.toFixed(2)} mS · Optimal Target: 60% – 68%
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${Math.min(100, metrics.vwc)}%` },
                    ]}
                  />
                </View>
              </View>

              {/* Live Hardware Channels Reported by Controller */}
              {selectedController.sensors.map((sensor) => {
                const isAlert = sensor.status === 'ALERT';
                return (
                  <View
                    key={sensor.id}
                    style={[styles.listCard, isAlert && { borderColor: '#FCD34D' }]}
                  >
                    <View style={styles.rowBetweenCenter}>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', flex: 1 }}>
                        {sensor.name}
                      </Text>
                      <View style={styles.pinBadge}>
                        <Text style={styles.pinBadgeText}>{sensor.pin}</Text>
                      </View>
                    </View>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={{ fontSize: 18, fontWeight: '900', color: '#15803D' }}>
                        {getLiveSensorDisplayValue(sensor)}{' '}
                        <Text style={{ fontSize: 11.5, color: '#6B7280', fontWeight: '700' }}>
                          {sensor.unit}
                        </Text>
                      </Text>
                      <View
                        style={[
                          styles.pillBadge,
                          { backgroundColor: isAlert ? '#FEF3C7' : '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillBadgeText,
                            { color: isAlert ? '#B45309' : '#15803D' },
                          ]}
                        >
                          {sensor.status}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* ================= TAB 4: ALARMS ================= */}
          {activeScreen === 'alarms' && (
            <View style={styles.screenGap}>
              <View style={styles.rowBetweenCenter}>
                <View>
                  <Text style={styles.sectionHeading}>Active Alarms</Text>
                  <Text style={styles.mutedSmall}>Edge Safety & Threshold Lockouts</Text>
                </View>
                <View
                  style={[
                    styles.pillBadge,
                    { backgroundColor: activeAlarms.length > 0 ? '#FEE2E2' : '#DCFCE7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillBadgeText,
                      { color: activeAlarms.length > 0 ? '#DC2626' : '#15803D' },
                    ]}
                  >
                    {activeAlarms.length > 0 ? `${activeAlarms.length} ACTIVE` : 'ALL CLEAR'}
                  </Text>
                </View>
              </View>

              {activeAlarms.length === 0 ? (
                <View style={[styles.whiteCardCenter, { paddingVertical: 28 }]}>
                  <CircleCheck size={36} color="#15803D" />
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#111827', marginTop: 10 }}>
                    No Active Edge Alarms
                  </Text>
                  <Text style={{ fontSize: 12, color: '#6B7280', textAlign: 'center', marginTop: 4 }}>
                    All IntelliLink gateways and controllers are operating within safe bounds.
                  </Text>
                </View>
              ) : (
                activeAlarms.map((alarm) => (
                  <View key={alarm.alarm_id} style={[styles.whiteCard, { borderColor: '#FCA5A5' }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626' }}>
                      {alarm.severity}
                    </Text>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginVertical: 4 }}>
                      {alarm.code}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#4B5563', marginBottom: 10 }}>
                      {alarm.message}
                    </Text>
                    <TouchableOpacity
                      style={styles.smallPulseBtn}
                      onPress={() => acknowledgeAlarm(alarm.alarm_id)}
                    >
                      <Text style={styles.smallPulseBtnText}>Acknowledge Alarm</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          )}

          {/* ================= TAB 5: PROFILE (ACCOUNT, EDGE TLS VAULT & OTA) ================= */}
          {activeScreen === 'profile' && (
            <ProfileView
              endpointUrl={endpointUrl}
              hasToken={hasToken}
              connectionMode={connectionMode}
              onConfigureConnection={configureConnection}
              onResetCredentials={resetToDemoMode}
            />
          )}
        </ScrollView>

        {/* Bottom 5-Tab Navigation Bar (Left to Right: Device | Yield | Farms [Default] | Alarms | Profile) */}
        <View style={styles.bottomTabBar}>
          {(
            [
              { id: 'device', label: 'Device', Icon: Cpu, match: ['device'] },
              { id: 'yield', label: 'Yield', Icon: TrendingUp, match: ['yield'] },
              {
                id: 'farms',
                label: 'Farms',
                Icon: Layers,
                match: [
                  'farms',
                  'facilities',
                  'controllers',
                  'controller_detail',
                  'add_farm',
                  'link_controller',
                ],
              },
              {
                id: 'alarms',
                label: `Alarms (${activeAlarms.length})`,
                Icon: Bell,
                match: ['alarms'],
              },
              { id: 'profile', label: 'Profile', Icon: User, match: ['profile'] },
            ] as const
          ).map(({ id, label, Icon, match }) => {
            const active = (match as readonly string[]).includes(activeScreen);
            return (
              <TouchableOpacity
                key={id}
                style={styles.tabBtn}
                onPress={() => setActiveScreen(id)}
              >
                <Icon size={18} color={active ? '#15803D' : '#6B7280'} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Two-Step Hardware Safety Confirmation Modal */}
      <Modal
        transparent
        visible={Boolean(pendingPulse)}
        animationType="fade"
        onRequestClose={() => setPendingPulse(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <ShieldCheck size={20} color="#15803D" />
              <Text style={styles.modalTitle}>Confirm Bounded Pump Pulse</Text>
            </View>
            {pendingPulse && (
              <Text style={styles.modalDesc}>
                You are about to pulse{' '}
                <Text style={{ fontWeight: '800', color: '#111827' }}>{pendingPulse.label}</Text> (
                {pendingPulse.actuatorId}) on{' '}
                <Text style={{ fontWeight: '800', color: '#111827' }}>
                  {selectedController.serial}
                </Text>{' '}
                via {selectedController.intelliLinkId} for{' '}
                <Text style={{ fontWeight: '800', color: '#15803D' }}>
                  {pendingPulse.durationSec}s
                </Text>
                .{'\n\n'}
                Mode:{' '}
                {connectionMode === 'DEMO_SAFE'
                  ? 'Simulated Demo (Zero live dosing)'
                  : `Live Edge (${endpointUrl})`}
                .
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.secondaryOutlineBtn, { flex: 1, marginTop: 0 }]}
                onPress={() => setPendingPulse(null)}
              >
                <Text style={styles.secondaryOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryDarkBtn, { flex: 1, backgroundColor: '#15803D' }]}
                onPress={confirmAndRunPulse}
              >
                <Text style={styles.primaryDarkBtnText}>Confirm Pulse</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};
