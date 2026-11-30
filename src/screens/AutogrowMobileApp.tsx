import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  PanResponder,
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
  Cpu,
  Droplet,
  Layers,
  Lock,
  Plus,
  ShieldCheck,
  Sliders,
  Thermometer,
  TrendingUp,
  User,
  X,
} from 'lucide-react-native';
import { useMobileTelemetry } from '../hooks/useMobileTelemetry';
import { EcGaugeSvg } from '../components/graphics/NativeGraphics';
import {
  AddFarmView,
  ControllersListView,
  FacilitiesListView,
  FarmsHomeView,
  LinkControllerView,
} from '../components/HierarchyScreens';
import {
  AlarmsView,
  DeviceHubView,
  ProfileView,
  YieldTabView,
} from '../components/TabScreens';
import type {
  ActuatorId,
  AttachedSensor,
  ControllerSettings,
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
    operatorProfile,
    attentionCount,
    thresholdBreaches,
    selectedFarm,
    selectedFacility,
    selectedController,
    isControllerThresholdLocked,
    selectFarm,
    selectFacility,
    selectController,
    selectControllerByLocation,
    addFarm,
    renameFarm,
    deleteFarm,
    addFacility,
    renameFacility,
    deleteFacility,
    linkControllerToFacility,
    renameController,
    deleteController,
    addGateway,
    renameGateway,
    deleteGateway,
    updateControllerSettings,
    addYieldBatch,
    updateYieldBatch,
    deleteYieldBatch,
    updateOperatorProfile,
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

  const ROOT_TABS: readonly ScreenTab[] = ['device', 'yield', 'farms', 'alarms', 'profile'];
  const SCREEN_LABELS: Record<ScreenTab, string> = {
    device: 'Device',
    yield: 'Yield',
    farms: 'Farms',
    alarms: 'Alarms',
    profile: 'Profile',
    facilities: 'Facilities',
    controllers: 'Controllers',
    controller_detail: 'Controller',
    add_farm: 'New Farm',
    link_controller: 'Link Controller',
  };
  const HIERARCHY_PARENT: Partial<Record<ScreenTab, ScreenTab>> = {
    add_farm: 'farms',
    facilities: 'farms',
    controllers: 'facilities',
    link_controller: 'controllers',
    controller_detail: 'controllers',
  };

  const [activeScreen, setActiveScreen] = useState<ScreenTab>('farms');
  const [navHistory, setNavHistory] = useState<ScreenTab[]>([]);
  const [showAddFacilityForm, setShowAddFacilityForm] = useState(false);
  const [showAddGatewayForm, setShowAddGatewayForm] = useState(false);
  const [showAddHarvestForm, setShowAddHarvestForm] = useState(false);
  const [dosingMode, setDosingMode] = useState<DosingMode>('Auto');
  const [selectedStage, setSelectedStage] = useState<string>('Bloom');
  const [targetEC, setTargetEC] = useState<number>(setpoint.target_ec || 1.8);
  const [lastDoseMsg, setLastDoseMsg] = useState<string>('12 mins ago');
  const [showControllerConfig, setShowControllerConfig] = useState<boolean>(false);

  const isDeepScreen = !ROOT_TABS.includes(activeScreen);
  const previousScreen: ScreenTab =
    navHistory.length > 0
      ? navHistory[navHistory.length - 1]
      : HIERARCHY_PARENT[activeScreen] ?? 'farms';

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const containerWidthRef = useRef<number>(390);
  const isDeepRef = useRef<boolean>(isDeepScreen);
  isDeepRef.current = isDeepScreen;

  const navigateTo = useCallback((nextScreen: ScreenTab) => {
    setNavHistory((prev) => [...prev, activeScreen]);
    setActiveScreen(nextScreen);
  }, [activeScreen]);

  const replaceCurrentScreen = useCallback((nextScreen: ScreenTab) => {
    setNavHistory((prev) => (prev.length > 0 ? prev : ['farms']));
    setActiveScreen(nextScreen);
  }, []);

  const switchRootTab = useCallback((tab: ScreenTab) => {
    setNavHistory([]);
    setActiveScreen(tab);
  }, []);

  const goBack = useCallback(() => {
    if (!isDeepScreen) return;
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((stack) => stack.slice(0, -1));
      setActiveScreen(prev);
      return;
    }
    setActiveScreen(HIERARCHY_PARENT[activeScreen] ?? 'farms');
  }, [activeScreen, isDeepScreen, navHistory]);

  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;

  useEffect(() => {
    setShowAddFacilityForm(false);
    setShowAddGatewayForm(false);
    setShowAddHarvestForm(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeScreen]);

  useEffect(() => {
    setTargetEC(clampTargetEc(setpoint.target_ec || 1.8));
    setShowControllerConfig(false);
  }, [setpoint.target_ec, selectedFacility.id, selectedController.id]);

  const [pendingPulse, setPendingPulse] = useState<{
    actuatorId: ActuatorId;
    label: string;
    durationSec: number;
  } | null>(null);
  const pendingPulseRef = useRef(pendingPulse);
  pendingPulseRef.current = pendingPulse;
  const [pulseFeedback, setPulseFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof BackHandler?.addEventListener !== 'function') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pendingPulseRef.current) {
        setPendingPulse(null);
        return true;
      }
      if (isDeepRef.current) {
        goBackRef.current();
        return true;
      }
      return false;
    });
    return () => sub?.remove?.();
  }, []);

  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        isDeepRef.current &&
        !pendingPulseRef.current &&
        Math.abs(g.dx) > 26 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
      onPanResponderRelease: (_, g) => {
        if (!isDeepRef.current || pendingPulseRef.current) return;
        const swipedRight = g.dx > 64 && Math.abs(g.dy) < 42;
        const pulledInFromRightEdge =
          g.x0 >= containerWidthRef.current - 56 &&
          g.dx < -54 &&
          Math.abs(g.dy) < 42;
        if (swipedRight || pulledInFromRightEdge) {
          goBackRef.current();
        }
      },
    })
  ).current;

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
  const totalAlarmsBadge = activeAlarms.length + thresholdBreaches.length;

  const patchCtrlSettings = (patch: Partial<ControllerSettings>) => {
    updateControllerSettings(selectedFarm.id, selectedFacility.id, selectedController.id, {
      ...ctrlSettings,
      ...patch,
    });
  };

  const fabAddConfig: { open: boolean; label: string; onPress: () => void } | null = (() => {
    switch (activeScreen) {
      case 'farms':
        return {
          open: false,
          label: 'Add Farm / Place',
          onPress: () => navigateTo('add_farm'),
        };
      case 'facilities':
        return {
          open: showAddFacilityForm,
          label: showAddFacilityForm ? 'Close Add Facility Form' : 'Add Facility',
          onPress: () => {
            setShowAddFacilityForm((v) => {
              const next = !v;
              if (next) scrollRef.current?.scrollTo({ y: 0, animated: true });
              return next;
            });
          },
        };
      case 'controllers':
        return {
          open: false,
          label: 'Scan QR / Link Controller',
          onPress: () => navigateTo('link_controller'),
        };
      case 'device':
        return {
          open: showAddGatewayForm,
          label: showAddGatewayForm ? 'Close Add Gateway Form' : 'Add IntelliLink Gateway',
          onPress: () => {
            setShowAddGatewayForm((v) => {
              const next = !v;
              if (next) scrollRef.current?.scrollTo({ y: 0, animated: true });
              return next;
            });
          },
        };
      case 'yield':
        return {
          open: showAddHarvestForm,
          label: showAddHarvestForm ? 'Close Harvest Calculator' : 'Record Harvest Batch',
          onPress: () => {
            setShowAddHarvestForm((v) => {
              const next = !v;
              if (next) scrollRef.current?.scrollTo({ y: 0, animated: true });
              return next;
            });
          },
        };
      default:
        return null;
    }
  })();

  const scrollPaddingStyle =
    isDeepScreen && fabAddConfig
      ? styles.scrollContentDualFab
      : isDeepScreen || fabAddConfig
        ? styles.scrollContentDeep
        : styles.scrollContent;

  return (
    <SafeAreaView style={[styles.safeRoot, isWideWeb && styles.wideRoot]}>
      <View
        style={[styles.phoneContainer, isWideWeb && styles.phoneDesktopFrame]}
        onLayout={(e) => {
          containerWidthRef.current = e.nativeEvent.layout.width;
        }}
        {...swipeResponder.panHandlers}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scrollBody}
          contentContainerStyle={scrollPaddingStyle}
        >
          {/* ================= TAB 1: DEVICE (INTELLILINK GATEWAY CRUD) ================= */}
          {activeScreen === 'device' && (
            <DeviceHubView
              farms={farms}
              gateways={gateways}
              showAddGw={showAddGatewayForm}
              onCloseAddGw={() => setShowAddGatewayForm(false)}
              onInspectController={(farmId, facilityId, controllerId) => {
                selectControllerByLocation(farmId, facilityId, controllerId);
                navigateTo('controller_detail');
              }}
              onAddGateway={addGateway}
              onRenameGateway={renameGateway}
              onDeleteGateway={deleteGateway}
            />
          )}

          {/* ================= TAB 2: YIELD CALCULATOR & LOG CRUD ================= */}
          {activeScreen === 'yield' && (
            <YieldTabView
              farms={farms}
              batches={yieldBatches}
              showRecorder={showAddHarvestForm}
              onCloseRecorder={() => setShowAddHarvestForm(false)}
              onAddBatch={addYieldBatch}
              onUpdateBatch={updateYieldBatch}
              onDeleteBatch={deleteYieldBatch}
            />
          )}

          {/* ================= TAB 3 (DEFAULT): FARMS CRUD ================= */}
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
                navigateTo('facilities');
              }}
              onRenameFarm={renameFarm}
              onDeleteFarm={deleteFarm}
            />
          )}

          {/* ================= ADD FARM / PLACE ================= */}
          {activeScreen === 'add_farm' && (
            <AddFarmView
              onCreateFarm={(input) => {
                const res = addFarm(input);
                if (res.ok) replaceCurrentScreen('facilities');
                return res;
              }}
            />
          )}

          {/* ================= FACILITIES CRUD ================= */}
          {activeScreen === 'facilities' && (
            <FacilitiesListView
              farm={selectedFarm}
              showNewFacForm={showAddFacilityForm}
              onCloseNewFacForm={() => setShowAddFacilityForm(false)}
              onOpenFacility={(facilityId) => {
                selectFacility(facilityId);
                navigateTo('controllers');
              }}
              onAddFacility={(farmId, input) => {
                const res = addFacility(farmId, input);
                if (res.ok) navigateTo('controllers');
                return res;
              }}
              onRenameFacility={renameFacility}
              onDeleteFacility={deleteFacility}
            />
          )}

          {/* ================= CONTROLLERS CRUD & QR LINK ================= */}
          {activeScreen === 'controllers' && (
            <ControllersListView
              farm={selectedFarm}
              facility={selectedFacility}
              selectedControllerId={selectedController.id}
              onSelectController={(controllerId) => {
                selectController(controllerId);
                navigateTo('controller_detail');
              }}
              onRenameController={renameController}
              onDeleteController={deleteController}
            />
          )}

          {activeScreen === 'link_controller' && (
            <LinkControllerView
              farm={selectedFarm}
              facility={selectedFacility}
              gateways={gateways}
              onLink={(input) => {
                const res = linkControllerToFacility(input);
                if (res.ok) replaceCurrentScreen('controller_detail');
                return res;
              }}
            />
          )}

          {/* ================= CONTROLLER DETAIL (CONTROLS ABOVE -> SENSORS BELOW) ================= */}
          {activeScreen === 'controller_detail' && (
            <View style={styles.screenGap}>

              <View style={styles.scopeBanner}>
                <Text style={styles.scopePathText}>
                  {selectedFarm.name} › {selectedFacility.name}
                </Text>
                <View style={styles.rowBetweenCenter}>
                  <Text style={styles.scopeCtrlTitle}>
                    {selectedController.label || selectedController.model}
                  </Text>
                  <Text style={styles.scopeCtrlMeta}>{selectedController.serial}</Text>
                </View>
                <Text style={{ fontSize: 11, color: '#CBD5E1' }}>
                  {selectedController.model} · Bridged via {selectedController.intelliLinkId} (
                  {selectedController.usbPort})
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
                      {showControllerConfig ? 'Hide Config' : 'Config & Alarm Limits'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Editable Controller Config & High/Low Alarm Cutoffs */}
              {showControllerConfig && (
                <View style={styles.whiteCard}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 6 }}>
                    Dosing Profile, Alarm Limits & Pinout
                  </Text>
                  <Text style={[styles.inputLabel, { marginTop: 4 }]}>Dosing Method</Text>
                  <View style={[styles.presetRow, { marginBottom: 10 }]}>
                    {(['Sequential', 'Proportional'] as const).map((pattern) => {
                      const active = ctrlSettings.dosingPattern === pattern;
                      return (
                        <TouchableOpacity
                          key={pattern}
                          style={[styles.presetBtn, active && styles.presetBtnActive]}
                          onPress={() => patchCtrlSettings({ dosingPattern: pattern })}
                        >
                          <Text style={[styles.presetText, active && styles.presetTextActive]}>
                            {pattern}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={{ gap: 8 }}>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={styles.inputLabel}>EC Low / High Alarm (mS)</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              ecLowLimit: Number(Math.max(0.2, ctrlSettings.ecLowLimit - 0.1).toFixed(1)),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.ecLowLimit.toFixed(1)}</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              ecLowLimit: Number(
                                Math.min(ctrlSettings.ecHighLimit - 0.2, ctrlSettings.ecLowLimit + 0.1).toFixed(1)
                              ),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                        <Text style={styles.mutedSmall}>to</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              ecHighLimit: Number(
                                Math.max(ctrlSettings.ecLowLimit + 0.2, ctrlSettings.ecHighLimit - 0.1).toFixed(1)
                              ),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.ecHighLimit.toFixed(1)}</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              ecHighLimit: Number(Math.min(5.0, ctrlSettings.ecHighLimit + 0.1).toFixed(1)),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.rowBetweenCenter}>
                      <Text style={styles.inputLabel}>pH Low / High Alarm</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              phLowLimit: Number(Math.max(4.0, ctrlSettings.phLowLimit - 0.1).toFixed(1)),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.phLowLimit.toFixed(1)}</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              phLowLimit: Number(
                                Math.min(ctrlSettings.phHighLimit - 0.2, ctrlSettings.phLowLimit + 0.1).toFixed(1)
                              ),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                        <Text style={styles.mutedSmall}>to</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              phHighLimit: Number(
                                Math.max(ctrlSettings.phLowLimit + 0.2, ctrlSettings.phHighLimit - 0.1).toFixed(1)
                              ),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.phHighLimit.toFixed(1)}</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              phHighLimit: Number(Math.min(8.5, ctrlSettings.phHighLimit + 0.1).toFixed(1)),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>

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

              {/* ==================== ABOVE: CONTROLLER & DOSING CONTROLS ==================== */}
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
                        <Text style={[styles.modeChipText, active && { color: '#FFFFFF' }]}>
                          {mode}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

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
                        <Text style={[styles.presetText, active && styles.presetTextActive]}>
                          {st.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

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
                    <View key={ch.id} style={[styles.pumpCard, isActive && styles.pumpCardActive]}>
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
                  Live telemetry read via {selectedController.intelliLinkId}
                </Text>
              </View>

              <View style={styles.whiteCardCenter}>
                <Text style={styles.cardUpperLabel}>ELECTRICAL CONDUCTIVITY (EC)</Text>
                <EcGaugeSvg ec={metrics.ec} target={targetEC} lowLimit={1.4} highLimit={2.4} />
              </View>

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

          {/* ================= TAB 4: ALARMS & THRESHOLD SETUP ================= */}
          {activeScreen === 'alarms' && (
            <AlarmsView
              farms={farms}
              activeAlarms={activeAlarms}
              thresholdBreaches={thresholdBreaches}
              onAcknowledgeAlarm={acknowledgeAlarm}
              onInspectController={(farmId, facilityId, controllerId) => {
                selectControllerByLocation(farmId, facilityId, controllerId);
                navigateTo('controller_detail');
              }}
              onUpdateControllerSettings={updateControllerSettings}
            />
          )}

          {/* ================= TAB 5: REAL GROWER PROFILE ================= */}
          {activeScreen === 'profile' && (
            <ProfileView
              operatorProfile={operatorProfile}
              endpointUrl={endpointUrl}
              hasToken={hasToken}
              connectionMode={connectionMode}
              onUpdateProfile={updateOperatorProfile}
              onConfigureConnection={configureConnection}
              onResetCredentials={resetToDemoMode}
            />
          )}
        </ScrollView>

        {/* Bottom-Right Authenticator-Style Dual Action Cluster (Back when deep + Add when page supports adding) */}
        {(isDeepScreen || fabAddConfig) && (
          <View style={styles.floatingCluster}>
            {isDeepScreen && (
              <TouchableOpacity
                testID="floating-back-btn"
                accessibilityLabel={`Back to ${SCREEN_LABELS[previousScreen]}`}
                onPress={goBack}
                activeOpacity={0.85}
                style={styles.floatingBackPill}
              >
                <ArrowLeft size={16} color="#34D399" />
                <Text style={styles.floatingBackText}>Back</Text>
              </TouchableOpacity>
            )}
            {fabAddConfig && (
              <TouchableOpacity
                testID="floating-add-btn"
                accessibilityLabel={fabAddConfig.label}
                onPress={fabAddConfig.onPress}
                activeOpacity={0.85}
                style={[
                  styles.floatingAddBtn,
                  fabAddConfig.open && styles.floatingAddBtnClose,
                ]}
              >
                {fabAddConfig.open ? (
                  <X size={21} color="#FFFFFF" />
                ) : (
                  <Plus size={22} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bottom 5-Tab Navigation Bar: Device | Yield | Farms | Alarms | Profile */}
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
                label: `Alarms (${totalAlarmsBadge})`,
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
                onPress={() => switchRootTab(id)}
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
