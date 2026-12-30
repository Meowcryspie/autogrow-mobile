import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Activity,
  ArrowLeft,
  Bell,
  Cpu,
  Droplet,
  Layers,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Thermometer,
  TrendingUp,
  User,
  Wifi,
  X,
} from 'lucide-react-native';
import { QrScannerModal } from '../components/QrScannerModal';
import { MobileLoginScreen } from '../components/MobileLoginScreen';
import { buildGatewayQrPayload, parseGatewayQrPayload } from '../utils/qrParser';
import {
  loadMobileAuthSession,
  saveMobileAuthSession,
  type MobileAuthSession,
} from '../utils/authSession';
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
  ProfileView,
  TrendsHubView,
  YieldCropDetailView,
  YieldTabView,
} from '../components/TabScreens';
import { DEFAULT_CONTROLLER_SETTINGS, TIME_FILTER_OPTIONS } from '../data/farmsSeed';
import { isGrowFacilityType } from '../types/telemetry';
import type {
  ActuatorId,
  AttachedSensor,
  ControllerSettings,
  DosingMode,
  ScreenTab,
  StandardTimeFilter,
} from '../types/telemetry';
import { getPlainMetricVerdict } from '../utils/plainEnglish';
import { clampTargetEc } from '../utils/security';
import { mobileStyles as styles } from '../styles/mobileStyles';

export const AutogrowMobileApp: React.FC = () => {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width > 560;
  const [authReady, setAuthReady] = useState(false);
  const [authSession, setAuthSession] = useState<MobileAuthSession | null>(null);

  useEffect(() => {
    let mounted = true;
    loadMobileAuthSession().then((sess) => {
      if (!mounted) return;
      setAuthSession(sess);
      setAuthReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const {
    farms,
    gateways,
    yieldBatches,
    cropCycles,
    siteTasks,
    gatewayLogs,
    historicalAlarms,
    cropRecipes,
    operatorProfile,
    attentionCount,
    thresholdBreaches,
    unconfiguredAlarmDevices,
    selectedFarm,
    selectedFacility,
    selectedController,
    activeGateway,
    farmGateways,
    discoveredGateways,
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
    claimGateway,
    discoverGatewaysFromCloud,
    updateControllerSettings,
    addYieldBatch,
    updateYieldBatch,
    deleteYieldBatch,
    toggleSiteTask,
    addSiteTask,
    rescanGateway,
    applyRecipeToFacility,
    applyWinningBatchRecipe,
    updateOperatorProfile,
    metrics,
    telemetryHistory,
    actuators,
    activeAlarms,
    setpoint,
    connectionMode,
    routeMode,
    endpointUrl,
    cloudEndpointUrl,
    gatewayRuntime,
    linkNotice,
    hasToken,
    configureConnection,
    resetToDemoMode,
    sendGatewayPing,
    toggleTestTelemetry,
    scanWifiNetworks,
    configureWifi,
    updateLicense,
    triggerActuatorPulse,
    acknowledgeAlarm,
  } = useMobileTelemetry();

  const ROOT_TABS: readonly ScreenTab[] = ['trends', 'yield', 'farms', 'alarms', 'profile'];
  const SCREEN_LABELS: Record<ScreenTab, string> = {
    trends: 'Trends',
    yield: 'Yield',
    yield_crop: 'Crop Records',
    farms: 'Farms',
    alarms: 'Alarms',
    profile: 'Profile',
    facilities: 'Facilities',
    controllers: 'Device Link',
    controller_detail: 'Controller',
    add_farm: 'New Farm',
    link_controller: 'Link Hardware',
  };
  const HIERARCHY_PARENT: Partial<Record<ScreenTab, ScreenTab>> = {
    add_farm: 'farms',
    facilities: 'farms',
    controllers: 'facilities',
    link_controller: 'controllers',
    controller_detail: 'controllers',
    yield_crop: 'yield',
  };

  const [activeScreen, setActiveScreen] = useState<ScreenTab>('farms');
  const [navHistory, setNavHistory] = useState<ScreenTab[]>([]);
  const [showAddFacilityForm, setShowAddFacilityForm] = useState(false);
  const [showAddHarvestForm, setShowAddHarvestForm] = useState(false);
  const [dosingMode, setDosingMode] = useState<DosingMode>('Auto');
  const [selectedStage, setSelectedStage] = useState<string>('Bloom');
  const [targetEC, setTargetEC] = useState<number>(setpoint.target_ec || 1.8);
  const [lastDoseMsg, setLastDoseMsg] = useState<string>('12 mins ago');
  const [showControllerConfig, setShowControllerConfig] = useState<boolean>(false);
  const [showFilterModal, setShowFilterModal] = useState<boolean>(false);
  const [showDeviceLinkMenu, setShowDeviceLinkMenu] = useState<boolean>(false);
  const [showGatewayQrModal, setShowGatewayQrModal] = useState<boolean>(false);
  const [deviceLinkNotice, setDeviceLinkNotice] = useState<string | null>(null);
  const [trendsFarmId, setTrendsFarmId] = useState<string>(farms[0]?.id || '');
  const [trendsTimeframe, setTrendsTimeframe] = useState<StandardTimeFilter>('24H');
  const [yieldFarmId, setYieldFarmId] = useState<string>(farms[0]?.id || '');
  const [yieldCropFilter, setYieldCropFilter] = useState<string>('ALL');
  const [yieldTimeframe, setYieldTimeframe] = useState<StandardTimeFilter>('30D');
  const [activeYieldCrop, setActiveYieldCrop] = useState<string>('');
  const [alarmsFarmId, setAlarmsFarmId] = useState<string>('ALL');
  const [alarmsTimeframe, setAlarmsTimeframe] = useState<StandardTimeFilter>('24H');
  const [expandedCtrlOnEntry, setExpandedCtrlOnEntry] = useState<string | null>(null);
  const openConfigOnEntryRef = useRef<boolean>(false);
  const openHarvestFormOnEntryRef = useRef<boolean>(false);

  const isDeepScreen = !ROOT_TABS.includes(activeScreen);
  const previousScreen: ScreenTab =
    navHistory.length > 0
      ? navHistory[navHistory.length - 1]
      : HIERARCHY_PARENT[activeScreen] ?? 'farms';

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const containerWidthRef = useRef<number>(390);
  const containerHeightRef = useRef<number>(760);
  const [dockPos, setDockPos] = useState<{ right: number; bottom: number }>({
    right: 14,
    bottom: 72,
  });
  const dockPosRef = useRef(dockPos);
  dockPosRef.current = dockPos;
  const dragStartDockRef = useRef(dockPos);
  const dockTouchActiveRef = useRef<boolean>(false);
  const ctrlTabTouchActiveRef = useRef<boolean>(false);
  const suppressDockPressRef = useRef<boolean>(false);
  const suppressDockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ctrlDetailTab, setCtrlDetailTab] = useState<'sensors' | 'controls'>('sensors');
  const ctrlDetailTabRef = useRef<'sensors' | 'controls'>('sensors');
  ctrlDetailTabRef.current = ctrlDetailTab;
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
    setShowAddHarvestForm(openHarvestFormOnEntryRef.current);
    openHarvestFormOnEntryRef.current = false;
    setShowFilterModal(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeScreen]);

  useEffect(() => {
    setTargetEC(clampTargetEc(setpoint.target_ec || 1.8));
    setShowControllerConfig(openConfigOnEntryRef.current);
    openConfigOnEntryRef.current = false;
    setCtrlDetailTab('sensors');
  }, [setpoint.target_ec, selectedFacility?.id, selectedController?.id]);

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
      onStartShouldSetPanResponderCapture: () => {
        dockTouchActiveRef.current = false;
        ctrlTabTouchActiveRef.current = false;
        return false;
      },
      onMoveShouldSetPanResponder: (_, g) =>
        isDeepRef.current &&
        !dockTouchActiveRef.current &&
        !ctrlTabTouchActiveRef.current &&
        !pendingPulseRef.current &&
        Math.abs(g.dx) > 26 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
      onPanResponderRelease: (_, g) => {
        if (
          !isDeepRef.current ||
          dockTouchActiveRef.current ||
          ctrlTabTouchActiveRef.current ||
          pendingPulseRef.current
        ) {
          return;
        }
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

  const ctrlTabSwipeResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => {
        ctrlTabTouchActiveRef.current = true;
        return false;
      },
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderRelease: (_, g) => {
        ctrlTabTouchActiveRef.current = false;
        if (g.dx < -34) {
          setCtrlDetailTab('controls');
        } else if (g.dx > 34) {
          if (ctrlDetailTabRef.current === 'controls') {
            setCtrlDetailTab('sensors');
          } else if (g.dx > 72) {
            goBackRef.current();
          }
        }
      },
      onPanResponderTerminate: () => {
        ctrlTabTouchActiveRef.current = false;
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
      setLastDoseMsg(`Just now (${selectedController?.serial || 'UNASSIGNED'} · ${label} · ${durationSec}s)`);
      setPulseFeedback(`Dispatched ${durationSec}s bounded pulse to ${label}`);
    } else {
      setPulseFeedback('Command rejected or Edge Server unreachable.');
    }
    setTimeout(() => setPulseFeedback(null), 2800);
  };

  const isSuperAdmin = !authSession || authSession.role === 'superadmin';

  const hasRealLiveTelemetry =
    connectionMode === 'CONNECTED' &&
    routeMode !== 'DEMO_SAFE' &&
    Boolean(
      gatewayRuntime &&
      (gatewayRuntime.controllerAttached || gatewayRuntime.testGeneratorEnabled)
    );

  const isWaitingForUsb =
    connectionMode === 'CONNECTED' &&
    routeMode !== 'DEMO_SAFE' &&
    Boolean(
      gatewayRuntime &&
      !gatewayRuntime.controllerAttached &&
      !gatewayRuntime.testGeneratorEnabled
    );

  const isDemoSelectedFarm = selectedFarm.id === 'farm-cameron-01';
  const hasFacilityReadings =
    isDemoSelectedFarm ||
    hasRealLiveTelemetry ||
    Boolean(selectedFacility && selectedFacility.metrics.ec > 0);
  const isWaitingForReadings = isWaitingForUsb || !hasFacilityReadings;

  const statusBadgeText =
    connectionMode === 'CONNECTED'
      ? routeMode === 'CLOUD_RELAY'
        ? 'CLOUD CONNECTED'
        : 'ON-SITE PI ONLINE'
      : connectionMode === 'CONNECTING'
        ? 'CONNECTING...'
        : connectionMode === 'OFFLINE'
          ? 'PI OFFLINE'
          : 'NOT CONNECTED';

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
    if (isWaitingForReadings) return '--';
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

  const ctrlSettings = selectedController?.settings || DEFAULT_CONTROLLER_SETTINGS;
  const controllerGw = selectedController
    ? gateways.find((g) => g.id === selectedController.intelliLinkId) || gateways[0]
    : gateways[0];
  const totalAlarmsBadge =
    activeAlarms.length + thresholdBreaches.length + unconfiguredAlarmDevices.length;
  const dockPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => {
        if (suppressDockTimeoutRef.current) {
          clearTimeout(suppressDockTimeoutRef.current);
          suppressDockTimeoutRef.current = null;
        }
        suppressDockPressRef.current = false;
        dockTouchActiveRef.current = true;
        return false;
      },
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > 5,
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > 5,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        dockTouchActiveRef.current = true;
        suppressDockPressRef.current = true;
        dragStartDockRef.current = dockPosRef.current;
      },
      onPanResponderMove: (_, g) => {
        const maxRight = Math.max(12, containerWidthRef.current - 64);
        const maxBottom = Math.max(72, containerHeightRef.current - 150);
        const nextRight = Math.max(10, Math.min(maxRight, dragStartDockRef.current.right - g.dx));
        const nextBottom = Math.max(68, Math.min(maxBottom, dragStartDockRef.current.bottom - g.dy));
        setDockPos({ right: nextRight, bottom: nextBottom });
      },
      onPanResponderRelease: () => {
        dockTouchActiveRef.current = false;
        suppressDockTimeoutRef.current = setTimeout(() => {
          suppressDockPressRef.current = false;
        }, 250);
      },
      onPanResponderTerminate: () => {
        dockTouchActiveRef.current = false;
        suppressDockTimeoutRef.current = setTimeout(() => {
          suppressDockPressRef.current = false;
        }, 250);
      },
    })
  ).current;

  const hasScreenFilter = ['trends', 'yield', 'alarms'].includes(activeScreen);

  const patchCtrlSettings = (patch: Partial<ControllerSettings>) => {
    if (!selectedFacility || !selectedController) return;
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
          onPress: () => setShowAddFacilityForm((v) => !v),
        };
      case 'controllers':
        return {
          open: showDeviceLinkMenu,
          label: 'Device Link Actions (Pair IntelliLink or Controller)',
          onPress: () => {
            setDeviceLinkNotice(null);
            setShowDeviceLinkMenu((v) => !v);
          },
        };
      case 'yield_crop':
        return {
          open: showAddHarvestForm,
          label: showAddHarvestForm ? 'Close Yield Form' : 'Create Yield Record',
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
      : isDeepScreen || fabAddConfig || hasScreenFilter
        ? styles.scrollContentDeep
        : styles.scrollContent;

  if (!authReady) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#0F172A', justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: '#94A3B8', fontSize: 13, fontWeight: '700' }}>Loading Autogrow session...</Text>
      </SafeAreaView>
    );
  }

  if (!authSession) {
    return <MobileLoginScreen onSignedIn={setAuthSession} />;
  }

  return (
    <SafeAreaView style={[styles.safeRoot, isWideWeb && styles.wideRoot]}>
      <View
        style={[styles.phoneContainer, isWideWeb && styles.phoneDesktopFrame]}
        onLayout={(e) => {
          containerWidthRef.current = e.nativeEvent.layout.width;
          containerHeightRef.current = e.nativeEvent.layout.height;
        }}
        {...swipeResponder.panHandlers}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scrollBody}
          contentContainerStyle={scrollPaddingStyle}
        >
          {gatewayRuntime?.testGeneratorEnabled && (
            <View
              style={{
                backgroundColor: '#FFFBEB',
                borderWidth: 1,
                borderColor: '#F59E0B',
                borderRadius: 10,
                paddingVertical: 8,
                paddingHorizontal: 10,
                marginBottom: 10,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E' }}>
                TEST READINGS ACTIVE ({gatewayRuntime.testRowCount ?? 0}/{gatewayRuntime.maxTestRows ?? 2000} SQLite FIFO rows · Not physical sensors)
              </Text>
            </View>
          )}
          {/* ================= TAB 1: TRENDS & INTELLILINK SCHEMATIC ================= */}
          {activeScreen === 'trends' && (
            <TrendsHubView
              farms={farms}
              selectedFarmId={trendsFarmId || farms[0]?.id || ''}
              timeframe={trendsTimeframe}
              gateways={gateways}
              telemetryHistory={telemetryHistory}
              hasRealLiveTelemetry={hasRealLiveTelemetry}
              liveMetrics={metrics}
              testGeneratorEnabled={Boolean(gatewayRuntime?.testGeneratorEnabled)}
              onInspectFacility={(farmId, facilityId, controllerId) => {
                selectFarm(farmId);
                selectFacility(facilityId);
                setExpandedCtrlOnEntry(controllerId ?? null);
                navigateTo('controllers');
              }}
            />
          )}

          {/* ================= TAB 2: YIELD OVERVIEW (COLLAPSIBLE PER CROP -> OPEN CROP PAGE) ================= */}
          {activeScreen === 'yield' && (
            <YieldTabView
              farms={farms}
              selectedFarmId={yieldFarmId || farms[0]?.id || ''}
              cropFilter={yieldCropFilter}
              timeframe={yieldTimeframe}
              batches={yieldBatches}
              onOpenCropDetail={(cropName) => {
                setActiveYieldCrop(cropName);
                navigateTo('yield_crop');
              }}
            />
          )}

          {/* ================= CROP YIELD DETAIL, AI RECIPES & RECORD CREATION PAGE ================= */}
          {activeScreen === 'yield_crop' && (
            <YieldCropDetailView
              farm={farms.find((f) => f.id === (yieldFarmId || farms[0]?.id)) || farms[0]}
              cropName={activeYieldCrop || farms[0]?.facilities[0]?.crop || ''}
              timeframe={yieldTimeframe}
              batches={yieldBatches}
              cropRecipes={cropRecipes}
              cropCycles={cropCycles}
              showRecorder={showAddHarvestForm}
              onToggleRecorder={setShowAddHarvestForm}
              onAddBatch={addYieldBatch}
              onUpdateBatch={updateYieldBatch}
              onDeleteBatch={deleteYieldBatch}
              onApplyRecipe={applyRecipeToFacility}
              onApplyWinningBatch={applyWinningBatchRecipe}
            />
          )}

          {/* ================= TAB 3 (DEFAULT): FARMS CRUD ================= */}
          {activeScreen === 'farms' && (
            <FarmsHomeView
              farms={farms}
              attentionCount={attentionCount}
              connectionMode={connectionMode}
              routeMode={routeMode}
              gatewayRuntime={gatewayRuntime}
              statusBadgeText={statusBadgeText}
              statusBadgeColor={statusBadgeColor}
              statusBadgeBg={statusBadgeBg}
              onScanGateway={() => rescanGateway(gateways[0]?.id || 'IL-PI-01')}
              onSendPing={sendGatewayPing}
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
                setExpandedCtrlOnEntry(null);
                navigateTo('controllers');
              }}
              onAddFacility={(farmId, input) => {
                const res = addFacility(farmId, input);
                if (res.ok) {
                  setExpandedCtrlOnEntry(null);
                  navigateTo('controllers');
                }
                return res;
              }}
              onRenameFacility={renameFacility}
              onDeleteFacility={deleteFacility}
            />
          )}

          {/* ================= DEVICE LINK (INTELLILINKS -> CONNECTED DEVICES & LINK INFO) ================= */}
          {activeScreen === 'controllers' && (
            <ControllersListView
              farm={selectedFarm}
              facility={selectedFacility}
              initialExpandedControllerId={expandedCtrlOnEntry}
              gateways={gateways}
              gatewayLogs={gatewayLogs}
              gatewayRuntime={gatewayRuntime}
              onSelectController={(controllerId) => {
                selectController(controllerId);
                setCtrlDetailTab('sensors');
                navigateTo('controller_detail');
              }}
              onOpenLinkController={() => navigateTo('link_controller')}
              onRescanGateway={rescanGateway}
              onRenameController={renameController}
              onDeleteController={deleteController}
              onDiscoverGateways={discoverGatewaysFromCloud}
              cloudEndpointUrl={cloudEndpointUrl}
              cropCycles={cropCycles}
              onQuickLogYield={(cName) => {
                setActiveYieldCrop(cName);
                openHarvestFormOnEntryRef.current = true;
                navigateTo('yield_crop');
              }}
              userRole={authSession?.role || 'superadmin'}
            />
          )}

          {activeScreen === 'link_controller' && (
            <LinkControllerView
              farm={selectedFarm}
              facility={selectedFacility}
              gateways={gateways}
              userRole={authSession?.role || 'superadmin'}
              onLink={(input) => {
                const res = linkControllerToFacility(input);
                if (res.ok) replaceCurrentScreen('controller_detail');
                return res;
              }}
            />
          )}

          {/* ================= CONTROLLER DETAIL (CONTROLS ABOVE -> SENSORS BELOW) ================= */}
          {activeScreen === 'controller_detail' && (!selectedFacility || !selectedController ? (
            <View style={styles.screenGap}>
              <View style={styles.whiteCard}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
                  No Controller Selected
                </Text>
                <Text style={[styles.mutedSmall, { marginTop: 4 }]}>
                  Add a facility and pair a controller under Device Link to inspect live sensor readings and dosing controls.
                </Text>
              </View>
            </View>
          ) : (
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
                        flexShrink: 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: isInterlockLocked ? '#DC2626' : '#34D399', flexShrink: 1 },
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
                      flexShrink: 0,
                      maxWidth: '100%',
                    }}
                  >
                    <Sliders size={11} color="#34D399" />
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' }}>
                      {showControllerConfig ? 'Hide Config' : 'Config & Schedules'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Editable Controller Config, Day/Night Schedule, Irrigation Zones, & Hardware Tools */}
              {showControllerConfig && (
                <View style={styles.whiteCard}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 4 }}>
                    Dosing, Light Cycle & Irrigation Setup
                  </Text>
                  <Text style={[styles.mutedSmall, { marginBottom: 8 }]}>
                    Controls when food pumps and watering valves run automatically.
                  </Text>

                  <Text style={styles.inputLabel}>Dosing Method</Text>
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
                      <Text style={[styles.inputLabel, { marginBottom: 0, flexShrink: 1 }]}>Mix Wait Between Doses</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              doseIntervalSec: Math.max(30, ctrlSettings.doseIntervalSec - 30),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.doseIntervalSec}s</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              doseIntervalSec: Math.min(600, ctrlSettings.doseIntervalSec + 30),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.rowBetweenCenter}>
                      <Text style={[styles.inputLabel, { marginBottom: 0, flex: 1, minWidth: 120 }]}>EC Low / High Alarm (mS)</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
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
                      <Text style={[styles.inputLabel, { marginBottom: 0, flex: 1, minWidth: 120 }]}>pH Low / High Alarm</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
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

                  {/* Day / Night Food & Light Schedule */}
                  <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#111827' }}>
                      Day / Night Food & Grow-Light Cycle
                    </Text>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={styles.mutedSmall}>
                        Light Hours: {ctrlSettings.dayStart} – {ctrlSettings.dayStop}
                      </Text>
                      <TouchableOpacity
                        style={styles.crumbChip}
                        onPress={() =>
                          patchCtrlSettings({
                            dayStart: ctrlSettings.dayStart === '06:00' ? '07:00' : '06:00',
                            dayStop: ctrlSettings.dayStop === '20:00' ? '19:00' : '20:00',
                          })
                        }
                      >
                        <Text style={styles.crumbChipText}>Shift Cycle</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={[styles.inputLabel, { marginBottom: 0, flex: 1, minWidth: 120 }]}>Night Food Target (EC)</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              nightEcTarget: Number(Math.max(0.5, ctrlSettings.nightEcTarget - 0.1).toFixed(1)),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.nightEcTarget.toFixed(1)} mS</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              nightEcTarget: Number(Math.min(3.5, ctrlSettings.nightEcTarget + 0.1).toFixed(1)),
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
                        ctrlSettings.freshWaterDilution && styles.presetBtnActive,
                      ]}
                      onPress={() =>
                        patchCtrlSettings({ freshWaterDilution: !ctrlSettings.freshWaterDilution })
                      }
                    >
                      <Text
                        style={[
                          styles.presetText,
                          ctrlSettings.freshWaterDilution && styles.presetTextActive,
                        ]}
                      >
                        Auto-Dilute Fresh Water if Food Too Strong:{' '}
                        {ctrlSettings.freshWaterDilution ? 'ON' : 'OFF'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Multi-Station Irrigation Schedule */}
                  <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#111827' }}>
                      Watering Schedule (Irrigation Valves)
                    </Text>
                    <View style={styles.presetRow}>
                      {(['Single', 'Sequential', 'Independent'] as const).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[
                            styles.presetBtn,
                            ctrlSettings.irrigationMode === m && styles.presetBtnActive,
                          ]}
                          onPress={() => patchCtrlSettings({ irrigationMode: m })}
                        >
                          <Text
                            style={[
                              styles.presetText,
                              ctrlSettings.irrigationMode === m && styles.presetTextActive,
                            ]}
                          >
                            {m}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={[styles.inputLabel, { marginBottom: 0, flex: 1, minWidth: 120 }]}>Stations ({ctrlSettings.irrigationStations}) · Run Time</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              irrigationStations: Math.max(1, ctrlSettings.irrigationStations - 1),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.irrigationStations}Z</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              irrigationStations: Math.min(4, ctrlSettings.irrigationStations + 1),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>+</Text>
                        </TouchableOpacity>
                        <Text style={styles.mutedSmall}>·</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              irrigationDurationSec: Math.max(15, ctrlSettings.irrigationDurationSec - 15),
                            })
                          }
                        >
                          <Text style={styles.stepCircleText}>-</Text>
                        </TouchableOpacity>
                        <Text style={styles.monoSmall}>{ctrlSettings.irrigationDurationSec}s</Text>
                        <TouchableOpacity
                          style={styles.stepCircleBtn}
                          onPress={() =>
                            patchCtrlSettings({
                              irrigationDurationSec: Math.min(600, ctrlSettings.irrigationDurationSec + 15),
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
                        ctrlSettings.daytimeIrrigationOnly && styles.presetBtnActive,
                      ]}
                      onPress={() =>
                        patchCtrlSettings({ daytimeIrrigationOnly: !ctrlSettings.daytimeIrrigationOnly })
                      }
                    >
                      <Text
                        style={[
                          styles.presetText,
                          ctrlSettings.daytimeIrrigationOnly && styles.presetTextActive,
                        ]}
                      >
                        Water During Daytime Only: {ctrlSettings.daytimeIrrigationOnly ? 'YES' : '24H'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Hardware Box Actions & Pinout */}
                  <View
                    style={{
                      marginTop: 10,
                      paddingTop: 10,
                      borderTopWidth: 1,
                      borderTopColor: '#E5E7EB',
                      gap: 6,
                    }}
                  >
                    <View style={styles.actionPairRow}>
                      <TouchableOpacity
                        style={[
                          styles.crumbChip,
                          { flex: 1, alignItems: 'center', paddingVertical: 6 },
                          ctrlSettings.buzzerMuted && { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
                        ]}
                        onPress={() => patchCtrlSettings({ buzzerMuted: !ctrlSettings.buzzerMuted })}
                      >
                        <Text style={styles.crumbChipText}>
                          {ctrlSettings.buzzerMuted ? 'Box Buzzer: Muted' : 'Mute Box Buzzer'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.crumbChip, { flex: 1, alignItems: 'center', paddingVertical: 6 }]}
                        onPress={() => {
                          setPulseFeedback('Probe Calibration Ready: Place pH probe in 7.0 then 4.0 buffer.');
                          setTimeout(() => setPulseFeedback(null), 4000);
                        }}
                      >
                        <Text style={[styles.crumbChipText, { color: '#15803D' }]}>
                          Calibrate Probes
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#111827', marginTop: 4 }}>
                      Terminal Wiring Diagram ({selectedController.serial}):
                    </Text>
                    <Text style={styles.monoSmall}>
                      OUT-1: Nutrient A · OUT-2: Nutrient B · OUT-3: Acid · OUT-4: Irrigation Valve
                    </Text>
                    <Text style={styles.monoSmall}>
                      IN: {selectedController.sensors.map((s) => `${s.pin}=${s.type.toUpperCase()}`).join(' · ')}
                    </Text>

                    {selectedController.alarmConfigured === false && (
                      <View style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 8, padding: 8, marginTop: 4 }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#92400E' }}>
                          Attention: Alarm thresholds are not confirmed yet on {selectedController.serial}.
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[styles.primaryEmeraldBtn, { marginTop: 6 }]}
                      onPress={() => {
                        patchCtrlSettings({});
                        setPulseFeedback(`Alarm limits saved & enabled on ${selectedController.serial}`);
                        setTimeout(() => setPulseFeedback(null), 2600);
                      }}
                    >
                      <Text style={styles.primaryDarkBtnText}>Save & Enable Alarm Limits</Text>
                    </TouchableOpacity>

                    <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 2 }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#111827' }}>
                        Hardware & Network Config (Protected)
                      </Text>
                      <Text style={styles.monoSmall}>
                        Gateway: {selectedController.intelliLinkId} · Port: {selectedController.usbPort} · IP: {controllerGw?.ipAddress || selectedController.ipAddress}
                      </Text>
                      <Text style={styles.mutedSmall}>
                        Firmware: {selectedController.firmware} · Wi-Fi: {selectedController.wifiSSID}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {/* ==================== SWIPEABLE TABS BELOW STAT CARD (SENSORS FIRST <-> CONTROLS) ==================== */}
              <View
                testID="ctrl-swipe-tabbar"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  padding: 4,
                  gap: 4,
                }}
              >
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  <TouchableOpacity
                    testID="ctrl-tab-sensors"
                    onPress={() => setCtrlDetailTab('sensors')}
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      paddingHorizontal: 8,
                      borderRadius: 8,
                      backgroundColor: ctrlDetailTab === 'sensors' ? '#0F172A' : '#F8FAFC',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderBottomWidth: 2,
                      borderBottomColor: ctrlDetailTab === 'sensors' ? '#34D399' : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: ctrlDetailTab === 'sensors' ? '#FFFFFF' : '#475569',
                      }}
                    >
                      Sensor Readings ({isWaitingForReadings ? '0' : selectedController.sensors.length})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID="ctrl-tab-controls"
                    onPress={() => setCtrlDetailTab('controls')}
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      paddingHorizontal: 8,
                      borderRadius: 8,
                      backgroundColor: ctrlDetailTab === 'controls' ? '#0F172A' : '#F8FAFC',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderBottomWidth: 2,
                      borderBottomColor: ctrlDetailTab === 'controls' ? '#34D399' : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: ctrlDetailTab === 'controls' ? '#FFFFFF' : '#475569',
                      }}
                    >
                      Controls & Dosing
                    </Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingBottom: 2,
                  }}
                >
                  <View
                    style={{
                      width: ctrlDetailTab === 'sensors' ? 16 : 6,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: ctrlDetailTab === 'sensors' ? '#15803D' : '#CBD5E1',
                    }}
                  />
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#64748B' }}>
                    ← Swipe left / right →
                  </Text>
                  <View
                    style={{
                      width: ctrlDetailTab === 'controls' ? 16 : 6,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: ctrlDetailTab === 'controls' ? '#15803D' : '#CBD5E1',
                    }}
                  />
                </View>
              </View>

              <View
                testID="ctrl-swipe-pane"
                {...ctrlTabSwipeResponder.panHandlers}
                style={[
                  { gap: 14 },
                  Platform.OS === 'web' ? ({ touchAction: 'pan-y', userSelect: 'none' } as any) : null,
                ]}
              >
                {ctrlDetailTab === 'controls' && (
                  <>
                    {/* ==================== CONTROLLER & DOSING CONTROLS ==================== */}
                    <View>
                      <View style={styles.rowBetweenCenter}>
                        <Text style={[styles.sectionHeading, { flex: 1, minWidth: 160 }]}>Controller & Dosing Controls</Text>
                        <Text style={styles.monoSmall}>{selectedController.doseCountHour} DC/h</Text>
                      </View>
                      <Text style={styles.mutedSmall}>
                        Auto = feeds itself safely · Off = locks all pumps
                      </Text>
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
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '100%' }}>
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
                        <View style={{ flex: 1, minWidth: 130 }}>
                          <Text style={[styles.cardSubTitle, { marginBottom: 1 }]}>
                            Plant Food Target (EC)
                          </Text>
                          <Text style={styles.mutedSmall}>
                            Day {targetEC.toFixed(1)} · Night {ctrlSettings.nightEcTarget.toFixed(1)} mS
                          </Text>
                        </View>
                        <View style={[styles.stepperRow, { gap: 10 }]}>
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
                            <View style={[styles.rowBetweenCenter, { gap: 4 }]}>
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
                  </>
                )}

                {ctrlDetailTab === 'sensors' && (
                  <>
                    {/* ==================== LIVE SENSOR READINGS FROM INTELLILINK ==================== */}
                    <View>
                      <Text style={styles.sectionHeading}>
                        Sensor Readings ({isWaitingForReadings ? '0 Live' : selectedController.sensors.length})
                      </Text>
                      <Text style={styles.mutedSmall}>
                        {isWaitingForUsb
                          ? `Pi ${gatewayRuntime?.gatewayId} Online · 0 USB probes attached (Plug in controller)`
                          : isWaitingForReadings
                            ? `Standby on ${selectedController.intelliLinkId} · Waiting for live sensor readings`
                            : `Live telemetry read via ${selectedController.intelliLinkId}`}
                      </Text>
                    </View>

                    {isWaitingForUsb && (
                      <View style={{ backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 10, padding: 10 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400E' }}>
                          Pi Gateway Connected (CPU {gatewayRuntime?.cpuTempC ?? '--'}°C · SCADA {gatewayRuntime?.scadaClients ?? 0}) — Waiting for IntelliDose / IntelliClimate USB cable.
                        </Text>
                      </View>
                    )}

                    <View style={styles.whiteCardCenter}>
                      <Text style={styles.cardUpperLabel}>PLANT FOOD STRENGTH (EC)</Text>
                      <EcGaugeSvg ec={isWaitingForReadings ? 0 : metrics.ec} target={targetEC} lowLimit={1.4} highLimit={2.4} />
                      {(() => {
                        if (isWaitingForReadings) {
                          return (
                            <Text style={[styles.metricOkText, { color: '#B45309' }]}>
                              -- mS/cm (Waiting for live sensor telemetry)
                            </Text>
                          );
                        }
                        const v = getPlainMetricVerdict('ec', metrics.ec, {
                          low: ctrlSettings.ecLowLimit,
                          high: ctrlSettings.ecHighLimit,
                        });
                        return (
                          <Text style={[styles.metricOkText, v.isWarning && { color: '#D97706' }]}>
                            {v.verdict}
                          </Text>
                        );
                      })()}
                    </View>

                    <View style={styles.grid2}>
                      <View style={styles.metricTile}>
                        <View style={styles.metricIconRow}>
                          <Droplet size={13} color="#0284C7" />
                          <Text style={styles.metricTileLabel}>Water Balance (pH)</Text>
                        </View>
                        <Text style={styles.metricTileVal}>{isWaitingForReadings ? '--' : metrics.ph.toFixed(2)}</Text>
                        {(() => {
                          if (isWaitingForReadings) {
                            return <Text style={[styles.metricOkText, { color: '#B45309' }]}>No Live pH Reading</Text>;
                          }
                          const v = getPlainMetricVerdict('ph', metrics.ph, {
                            low: ctrlSettings.phLowLimit,
                            high: ctrlSettings.phHighLimit,
                          });
                          return (
                            <Text style={[styles.metricOkText, v.isWarning && { color: '#D97706' }]}>
                              {v.verdict}
                            </Text>
                          );
                        })()}
                      </View>
                      <View style={styles.metricTile}>
                        <View style={styles.metricIconRow}>
                          <Thermometer size={13} color="#D97706" />
                          <Text style={styles.metricTileLabel}>Water Temp</Text>
                        </View>
                        <Text style={styles.metricTileVal}>{isWaitingForReadings ? '--' : `${metrics.temp_water.toFixed(1)}°C`}</Text>
                        {(() => {
                          if (isWaitingForReadings) {
                            return <Text style={[styles.metricOkText, { color: '#B45309' }]}>No Water Sensor</Text>;
                          }
                          const v = getPlainMetricVerdict('temp', metrics.temp_water);
                          return (
                            <Text style={[styles.metricOkText, v.isWarning && { color: '#D97706' }]}>
                              {v.verdict}
                            </Text>
                          );
                        })()}
                      </View>
                    </View>

                    <View style={styles.kpiRow3}>
                      <View style={styles.kpiCard}>
                        <Text style={styles.climateMicroLabel}>AIR TEMP</Text>
                        <Text style={styles.climateVal}>{isWaitingForReadings ? '--' : `${metrics.temp_air.toFixed(1)}°C`}</Text>
                      </View>
                      <View style={styles.kpiCard}>
                        <Text style={styles.climateMicroLabel}>LEAF DRINK (VPD)</Text>
                        <Text style={[styles.climateVal, { color: '#15803D' }]}>
                          {isWaitingForReadings ? '--' : `${metrics.vpd.toFixed(2)} kPa`}
                        </Text>
                      </View>
                      <View style={styles.kpiCard}>
                        <Text style={styles.climateMicroLabel}>AIR CO2</Text>
                        <Text style={styles.climateVal}>{isWaitingForReadings ? '--' : metrics.co2}</Text>
                      </View>
                    </View>

                    <View style={styles.whiteCardCenter}>
                      <Text style={styles.cardUpperLabel}>ROOT WETNESS (VWC)</Text>
                      <Text style={styles.hugeMonoValue}>{isWaitingForReadings ? '--' : `${metrics.vwc.toFixed(1)}%`}</Text>
                      <Text style={styles.metricOkText}>
                        {isWaitingForReadings ? 'Waiting for live probe · Optimal: 60% – 68%' : `${getPlainMetricVerdict('vwc', metrics.vwc).verdict} · Optimal: 60% – 68%`}
                      </Text>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${isWaitingForReadings ? 0 : Math.min(100, metrics.vwc)}%` },
                          ]}
                        />
                      </View>
                    </View>

                    {selectedController.sensors.map((sensor) => {
                      const isAlert = sensor.status === 'ALERT';
                      const numVal = parseFloat(getLiveSensorDisplayValue(sensor)) || 0;
                      const plainInfo = getPlainMetricVerdict(sensor.type, numVal);
                      return (
                        <View
                          key={sensor.id}
                          style={[styles.listCard, isAlert && { borderColor: '#FCD34D' }]}
                        >
                          <View style={styles.rowBetweenCenter}>
                            <View style={{ flex: 1, minWidth: 120 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827' }}>
                                {sensor.name}
                              </Text>
                              <Text style={styles.mutedSmall}>{plainInfo.meaning}</Text>
                            </View>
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
                  </>
                )}
              </View>
            </View>
          ))}

          {/* ================= TAB 4: ALARMS (ACTIVE, HISTORY & UNCONFIGURED ALERTS) ================= */}
          {activeScreen === 'alarms' && (
            <AlarmsView
              farms={farms}
              selectedFarmId={alarmsFarmId}
              timeframe={alarmsTimeframe}
              activeAlarms={activeAlarms}
              thresholdBreaches={thresholdBreaches}
              unconfiguredDevices={unconfiguredAlarmDevices}
              historicalAlarms={historicalAlarms}
              onAcknowledgeAlarm={acknowledgeAlarm}
              onInspectController={(farmId, facilityId, controllerId, openConfig) => {
                openConfigOnEntryRef.current = Boolean(openConfig);
                selectControllerByLocation(farmId, facilityId, controllerId);
                navigateTo('controller_detail');
              }}
            />
          )}

          {/* ================= TAB 5: REAL GROWER PROFILE ================= */}
          {activeScreen === 'profile' && (
            <ProfileView
              operatorProfile={operatorProfile}
              cropRecipes={cropRecipes}
              endpointUrl={endpointUrl}
              cloudEndpointUrl={cloudEndpointUrl}
              hasToken={hasToken}
              connectionMode={connectionMode}
              routeMode={routeMode}
              gatewayRuntime={gatewayRuntime}
              linkNotice={linkNotice}
              onUpdateProfile={updateOperatorProfile}
              onConfigureConnection={configureConnection}
              onResetCredentials={resetToDemoMode}
              onSendPing={sendGatewayPing}
              onScanUsb={() => rescanGateway(activeGateway?.id || gateways[0]?.id || 'IL-PI-01')}
              userRole={authSession?.role || 'superadmin'}
              authEmail={authSession?.email}
              onSignOut={() => {
                void saveMobileAuthSession(null);
                setAuthSession(null);
              }}
              onToggleTestTelemetry={toggleTestTelemetry}
              onScanWifi={scanWifiNetworks}
              onConfigureWifi={configureWifi}
              onUpdateLicense={updateLicense}
            />
          )}
        </ScrollView>

        {/* Invisible Draggable Vertical Floating Container (Max 2 Buttons · Default Bottom-Right) */}
        {(isDeepScreen || fabAddConfig || hasScreenFilter) && (
          <View
            testID="floating-dock"
            {...dockPanResponder.panHandlers}
            style={[
              styles.floatingCluster,
              {
                right: dockPos.right,
                bottom: dockPos.bottom,
              },
              Platform.OS === 'web'
                ? ({ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' } as any)
                : null,
            ]}
          >
            {isDeepScreen && (
              <TouchableOpacity
                testID="floating-back-btn"
                accessibilityLabel={`Back to ${SCREEN_LABELS[previousScreen]}`}
                onPress={() => {
                  if (!suppressDockPressRef.current) goBack();
                }}
                activeOpacity={0.85}
                style={styles.floatingBackPill}
              >
                <ArrowLeft size={22} color="#34D399" />
              </TouchableOpacity>
            )}

            {!isDeepScreen && hasScreenFilter && (
              <TouchableOpacity
                testID="floating-filter-btn"
                accessibilityLabel="Filter view"
                onPress={() => {
                  if (!suppressDockPressRef.current) setShowFilterModal((v) => !v);
                }}
                activeOpacity={0.85}
                style={[
                  styles.floatingFilterBtn,
                  showFilterModal && styles.floatingFilterBtnActive,
                ]}
              >
                <SlidersHorizontal size={21} color="#FFFFFF" />
              </TouchableOpacity>
            )}

            {fabAddConfig && (
              <TouchableOpacity
                testID="floating-add-btn"
                accessibilityLabel={fabAddConfig.label}
                onPress={() => {
                  if (!suppressDockPressRef.current) fabAddConfig.onPress();
                }}
                activeOpacity={0.85}
                style={[
                  styles.floatingAddBtn,
                  fabAddConfig.open && styles.floatingAddBtnClose,
                ]}
              >
                {fabAddConfig.open ? (
                  <X size={22} color="#FFFFFF" />
                ) : activeScreen === 'controllers' ? (
                  <QrCode size={21} color="#FFFFFF" />
                ) : (
                  <Plus size={23} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bottom 5-Tab Navigation Bar: Trends | Yield | Farms | Alarms | Profile */}
        <View style={styles.bottomTabBar}>
          {(
            [
              { id: 'trends', label: 'Trends', Icon: Activity, match: ['trends'] },
              { id: 'yield', label: 'Yield', Icon: TrendingUp, match: ['yield', 'yield_crop'] },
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

      {/* Unified Filter Modal (Tap outside card to close · no Close button) */}
      <Modal
        transparent
        visible={showFilterModal && hasScreenFilter}
        animationType="none"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <Pressable
          testID="filter-modal-backdrop"
          style={styles.modalBackdrop}
          onPress={() => setShowFilterModal(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalBox, { gap: 12 }]}
          >
            <Text style={styles.modalTitle}>Filter {SCREEN_LABELS[activeScreen]}</Text>

            {/* Farm Selector */}
            <View style={{ gap: 6 }}>
              <Text style={styles.inputLabel}>Farm</Text>
              <View style={styles.presetRow}>
                {activeScreen === 'alarms' && (
                  <TouchableOpacity
                    onPress={() => setAlarmsFarmId('ALL')}
                    style={[styles.presetBtn, alarmsFarmId === 'ALL' && styles.presetBtnActive]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        alarmsFarmId === 'ALL' && styles.presetTextActive,
                      ]}
                    >
                      All Farms
                    </Text>
                  </TouchableOpacity>
                )}
                {farms.map((f) => {
                  const currentFarmId =
                    activeScreen === 'trends'
                      ? trendsFarmId
                      : activeScreen === 'yield'
                        ? yieldFarmId
                        : alarmsFarmId;
                  const active = currentFarmId === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      onPress={() => {
                        if (activeScreen === 'trends') setTrendsFarmId(f.id);
                        else if (activeScreen === 'yield') {
                          setYieldFarmId(f.id);
                          setYieldCropFilter('ALL');
                        } else setAlarmsFarmId(f.id);
                      }}
                      style={[styles.presetBtn, active && styles.presetBtnActive]}
                    >
                      <Text style={[styles.presetText, active && styles.presetTextActive]}>
                        {f.name.split(' ')[0]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Yield Product / Crop Selector */}
            {activeScreen === 'yield' && (() => {
              const targetFarm = farms.find((f) => f.id === yieldFarmId) || farms[0];
              const cropOpts = Array.from(
                new Set([
                  ...targetFarm.facilities
                    .filter((fac) => isGrowFacilityType(fac.type))
                    .flatMap((fac) => [
                      fac.crop,
                      ...(fac.crops || []),
                      ...fac.controllers.flatMap((c) => [c.crop, ...(c.crops || [])]),
                    ])
                    .filter((c): c is string => Boolean(c && c.trim())),
                  ...yieldBatches.filter((b) => b.farmId === targetFarm.id).map((b) => b.crop),
                ])
              );
              return (
                <View style={{ gap: 6 }}>
                  <Text style={styles.inputLabel}>Product / Crop</Text>
                  <View style={styles.presetRow}>
                    <TouchableOpacity
                      onPress={() => setYieldCropFilter('ALL')}
                      style={[
                        styles.presetBtn,
                        yieldCropFilter === 'ALL' && styles.presetBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          yieldCropFilter === 'ALL' && styles.presetTextActive,
                        ]}
                      >
                        All Crops
                      </Text>
                    </TouchableOpacity>
                    {cropOpts.map((cName) => {
                      const active = yieldCropFilter === cName;
                      return (
                        <TouchableOpacity
                          key={cName}
                          onPress={() => setYieldCropFilter(cName)}
                          style={[styles.presetBtn, active && styles.presetBtnActive]}
                        >
                          <Text style={[styles.presetText, active && styles.presetTextActive]}>
                            {cName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })()}

            {/* Standardized Time Window Across All Tabs */}
            <View style={{ gap: 6 }}>
              <Text style={styles.inputLabel}>Time Window</Text>
              <View style={styles.presetRow}>
                {TIME_FILTER_OPTIONS.map((opt) => {
                  const activeTf =
                    activeScreen === 'trends'
                      ? trendsTimeframe
                      : activeScreen === 'yield'
                        ? yieldTimeframe
                        : alarmsTimeframe;
                  const active = activeTf === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => {
                        if (activeScreen === 'trends') setTrendsTimeframe(opt.id);
                        else if (activeScreen === 'yield') setYieldTimeframe(opt.id);
                        else setAlarmsTimeframe(opt.id);
                      }}
                      style={[styles.presetBtn, active && styles.presetBtnActive]}
                    >
                      <Text style={[styles.presetText, active && styles.presetTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <TouchableOpacity
              style={styles.primaryEmeraldBtn}
              onPress={() => setShowFilterModal(false)}
            >
              <Text style={styles.primaryDarkBtnText}>Apply Filter</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Device Link QR Action Sheet Modal (Bottom-Right QR Button) */}
      <Modal
        transparent
        visible={showDeviceLinkMenu && activeScreen === 'controllers'}
        animationType="fade"
        onRequestClose={() => setShowDeviceLinkMenu(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setShowDeviceLinkMenu(false)}
        >
          <Pressable
            style={[styles.modalBox, { gap: 10 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.rowBetweenCenter}>
              <Text style={styles.modalTitle}>Device Link Actions</Text>
              <TouchableOpacity onPress={() => setShowDeviceLinkMenu(false)}>
                <X size={18} color="#4B5563" />
              </TouchableOpacity>
            </View>
            <Text style={styles.mutedSmall}>
              Facility: {selectedFarm.name} › {selectedFacility?.name || 'No Facility Selected'}
            </Text>

            {isSuperAdmin && (
              <TouchableOpacity
                style={styles.primaryEmeraldBtn}
                onPress={() => {
                  setShowDeviceLinkMenu(false);
                  setShowGatewayQrModal(true);
                }}
              >
                <Wifi size={15} color="#FFFFFF" />
                <Text style={styles.primaryDarkBtnText}>Pair New IntelliLink (QR / IP)</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.primaryDarkBtn}
              onPress={() => {
                setShowDeviceLinkMenu(false);
                navigateTo('link_controller');
              }}
            >
              <Cpu size={15} color="#FFFFFF" />
              <Text style={styles.primaryDarkBtnText}>Link Controller (IntelliDose / Climate)</Text>
            </TouchableOpacity>

            {isSuperAdmin && (
              <TouchableOpacity
                style={[styles.secondaryOutlineBtn, { marginTop: 0 }]}
                onPress={async () => {
                  setDeviceLinkNotice('Discovering gateways via Cloud Relay...');
                  const res = await discoverGatewaysFromCloud();
                  if (res.ok) {
                    setDeviceLinkNotice(
                      `Synced ${res.gateways.length} gateway(s) from Cloud Relay.`
                    );
                  } else {
                    setDeviceLinkNotice(res.error || 'Cloud Relay discovery failed.');
                  }
                }}
              >
                <RefreshCw size={14} color="#374151" />
                <Text style={styles.secondaryOutlineText}>Auto-Discover Gateways (Cloud)</Text>
              </TouchableOpacity>
            )}

            {deviceLinkNotice ? (
              <Text style={styles.successText}>{deviceLinkNotice}</Text>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <QrScannerModal
        visible={showGatewayQrModal}
        title="Pair IntelliLink Gateway"
        subtitle={`Scan AG-GW QR or enter Pi IP to connect live to ${selectedFacility?.name || selectedFarm.name}.`}
        placeholder="e.g. 10.60.23.237 or AG-GW|id=intellilink-qcil0321061|lan=http://10.60.23.237:8080"
        sampleLabel="Fill Test Pi IP (10.60.23.237)"
        samplePayload="10.60.23.237"
        sampleFillOnly
        onScanned={async (raw) => {
          const parsed = parseGatewayQrPayload(raw);
          if (!parsed.ok || !parsed.gatewayId) {
            return { ok: false, error: parsed.error || 'Unrecognized IntelliLink QR or IP.' };
          }
          let activeLan = parsed.lanUrl || '';
          const targetCloud = parsed.cloudUrl || '';
          if (!activeLan && !targetCloud) {
            return { ok: false, error: 'No Pi IP / LAN URL or Cloud Server URL found in payload.' };
          }
          let connRes = await configureConnection(activeLan, '', targetCloud, parsed.gatewayId);
          if (
            !connRes.ok &&
            parsed.mdnsHost &&
            activeLan &&
            !activeLan.toLowerCase().includes(parsed.mdnsHost.toLowerCase())
          ) {
            const mdnsUrl = `http://${parsed.mdnsHost}:8080`;
            const mdnsRes = await configureConnection(mdnsUrl, '', targetCloud, parsed.gatewayId);
            if (mdnsRes.ok) {
              connRes = mdnsRes;
              activeLan = mdnsUrl;
            }
          }
          if (!connRes.ok) {
            return { ok: false, error: connRes.error };
          }
          const resolvedGatewayId = connRes.gatewayId || parsed.gatewayId;
          return claimGateway({
            gatewayId: resolvedGatewayId,
            name: parsed.name || (resolvedGatewayId.startsWith('intellilink-') ? `IntelliLink ${resolvedGatewayId}` : undefined),
            farmId: selectedFarm.id,
            facilityId: selectedFacility?.id,
            hardwareUid: parsed.hardwareUid,
            mdnsHost: parsed.mdnsHost || `${resolvedGatewayId}.local`,
            lanUrl: activeLan,
            cloudUrl: parsed.cloudUrl,
            setupApSsid: parsed.setupApSsid,
            bindFacilityControllers: false,
            verifiedOnline: true,
          });
        }}
        onClose={() => setShowGatewayQrModal(false)}
      />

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
                  {selectedController?.serial || 'Controller'}
                </Text>{' '}
                via {selectedController?.intelliLinkId || 'IntelliLink'} for{' '}
                <Text style={{ fontWeight: '800', color: '#15803D' }}>
                  {pendingPulse.durationSec}s
                </Text>
                .{'\n\n'}
                Mode:{' '}
                {connectionMode === 'DEMO_SAFE'
                  ? 'Offline preview (Not connected to live Pi)'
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
