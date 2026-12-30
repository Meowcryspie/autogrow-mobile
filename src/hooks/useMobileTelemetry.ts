import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { isGrowFacilityType } from '../types/telemetry';
import type {
  ActuatorId,
  ActuatorState,
  AlarmEvent,
  AttachedController,
  ConnectionMode,
  ControllerModel,
  ControllerSettings,
  CropCycleRecord,
  CropRecipe,
  FacilityNode,
  FacilityType,
  FarmEstate,
  GatewayLogEntry,
  GatewayLicenseInfo,
  GatewayRouteMode,
  GatewayRuntimeStatus,
  HistoricalAlarmRecord,
  IntelliLinkGateway,
  OperatorProfile,
  SensorType,
  SiteTask,
  TelemetryHistoryPoint,
  TelemetryMetrics,
  YieldBatchRecord,
  ZoneSetpoint,
} from '../types/telemetry';
import {
  AI_CROP_RECIPES,
  buildAutoDiscoveredSensors,
  DEFAULT_CONTROLLER_SETTINGS,
  DEFAULT_OPERATOR_PROFILE,
  HISTORICAL_ALARMS,
  INITIAL_FARMS_DATA,
  INITIAL_GATEWAY_LOGS,
  INITIAL_SITE_TASKS,
  INTELLILINK_GATEWAYS,
  YIELD_BATCHES,
} from '../data/farmsSeed';
import { calculateHarvestMetrics } from '../utils/qrParser';
import {
  canonicalizeCropName,
  normalizeCropKey,
  parseCleanCropList,
  resolveControllerHardwareContext,
} from '../utils/cropCatalog';
import {
  clampDurationSeconds,
  generateCommandUuid,
  isAllowedActuator,
  validateEdgeEndpoint,
} from '../utils/security';
import { clearSecureConfig, loadSecureConfig, saveSecureConfig } from '../utils/secureVault';

export interface AddFarmInput {
  name: string;
  location: string;
  crop?: string;
  template: 'starter' | 'minimal';
  starterFacilityName?: string;
}

export interface AddFacilityInput {
  name: string;
  type: FacilityType;
  zone?: string;
  crop?: string;
}

export interface LinkControllerInput {
  farmId: string;
  facilityId: string;
  label?: string;
  crop?: string;
  areaSqM?: number;
  model: ControllerModel;
  serial: string;
  intelliLinkId: string;
  usbPort: string;
}

export interface AddGatewayInput {
  id: string;
  name: string;
  farmId: string;
  uplink: 'Ethernet LAN' | 'Wi-Fi 2.4 GHz';
  ipAddress: string;
}

export interface RecordHarvestInput {
  batchCode?: string;
  cycleId?: string;
  farmId: string;
  facilityId?: string;
  facilityName: string;
  controllerSerial?: string;
  climateSerial?: string;
  sharedClimateWith?: string;
  sharedDosingWith?: string;
  crop: string;
  startedAt?: string;
  totalKg: number;
  areaSqM: number;
  cycleDays: number;
  gradeAKg?: number;
  gradeAPercent?: number;
  avgBrix?: number;
  targetEc?: number;
  targetPh?: number;
  avgEc?: number;
  avgPh?: number;
  avgVpd?: number;
  avgVwc?: number;
  avgTempAir?: number;
  inTargetPct?: number;
  doseACount?: number;
  doseBCount?: number;
  doseAcidCount?: number;
  totalDoses?: number;
  envSummary?: string;
  notes?: string;
}

export interface DerivedThresholdBreach {
  farmId: string;
  farmName: string;
  facilityId: string;
  facilityName: string;
  controllerId: string;
  controllerName: string;
  controllerSerial: string;
  reason: string;
}

export interface UnconfiguredAlarmDevice {
  farmId: string;
  farmName: string;
  facilityId: string;
  facilityName: string;
  controllerId: string;
  controllerName: string;
  controllerSerial: string;
}

function deriveControllerMetrics(
  facility?: FacilityNode,
  controller?: AttachedController
): TelemetryMetrics {
  if (!facility || !controller) {
    return {
      ec: 0,
      ph: 0,
      vpd: 0,
      temp_air: 0,
      temp_water: 0,
      co2: 0,
      vwc: 0,
      rootzone_pore_ec: 0,
    };
  }
  const findVal = (type: SensorType, fallback: number) => {
    const match = controller.sensors.find((s) => s.type === type);
    return match ? match.value : fallback;
  };
  const hasActiveSensors = controller.sensors.some((s) => s.value > 0);
  const ec = findVal('ec', facility.metrics.ec || 0);
  return {
    ec,
    ph: findVal('ph', facility.metrics.ph || 0),
    vpd: findVal('vpd', facility.metrics.vpd || 0),
    temp_air: hasActiveSensors ? (controller.model === 'IntelliClimate Pro' ? 23.1 : 22.4) : 0,
    temp_water: findVal('temp', facility.metrics.waterTemp || 0),
    co2: findVal('co2', hasActiveSensors ? 780 : 0),
    vwc: findVal('vwc', facility.metrics.vwc || 0),
    rootzone_pore_ec: ec > 0 ? Number((ec + 0.25).toFixed(2)) : 0,
  };
}

export function useMobileTelemetry() {
  const [farms, setFarms] = useState<FarmEstate[]>(INITIAL_FARMS_DATA);
  const [gateways, setGateways] = useState<IntelliLinkGateway[]>(INTELLILINK_GATEWAYS);
  const [yieldBatches, setYieldBatches] = useState<YieldBatchRecord[]>(YIELD_BATCHES);
  const [cropCycles, setCropCycles] = useState<CropCycleRecord[]>(() => {
    const out: CropCycleRecord[] = [];
    for (const farm of INITIAL_FARMS_DATA) {
      for (const fac of farm.facilities) {
        if (!isGrowFacilityType(fac.type)) continue;
        const climateCtrl = fac.controllers.find((c) => c.model === 'IntelliClimate Pro');
        for (const ctrl of fac.controllers) {
          const isClimate = ctrl.model === 'IntelliClimate Pro';
          const crops = ctrl.crops && ctrl.crops.length > 0 ? ctrl.crops : ctrl.crop ? [ctrl.crop] : [];
          for (const cropName of crops) {
            const area = ctrl.areaSqM || fac.areaSqM || 200;
            const daysAgo = cropName.toLowerCase().includes('lettuce') ? 16 : cropName.toLowerCase().includes('pepper') ? 24 : 38;
            const startIso = new Date(Date.now() - daysAgo * 86400000).toISOString().split('T')[0];
            const totalD = isClimate ? 0 : Math.max(40, Math.round(ctrl.doseCountTotal * 0.36));
            out.push({
              cycle_id: `cyc-${ctrl.serial}-${normalizeCropKey(cropName)}`,
              farm_id: farm.id,
              facility_id: fac.id,
              facility_name: fac.name,
              controller_serial: ctrl.serial,
              climate_serial: climateCtrl?.serial || (farm.id === 'farm-cameron-01' && fac.zone === 'Zone 01 · North Ridge' ? 'IC-2201-NZ' : ''),
              shared_with: crops.filter((x) => x !== cropName).join(', '),
              crop_key: normalizeCropKey(cropName),
              crop_name: cropName,
              area_sqm: area,
              target_ec: fac.metrics.targetEc || 2.2,
              target_ph: fac.metrics.targetPh || 5.8,
              started_at: startIso,
              status: 'ACTIVE',
              summary: {
                days_elapsed: daysAgo + 1,
                avg_ec: fac.metrics.ec,
                avg_ph: fac.metrics.ph,
                avg_vpd: fac.metrics.vpd,
                avg_vwc: fac.metrics.vwc,
                avg_temp_air: 24.1,
                in_target_pct: 94.8,
                dose_a_count: Math.round(totalD * 0.45),
                dose_b_count: Math.round(totalD * 0.45),
                dose_acid_count: Math.round(totalD * 0.1),
                total_doses: totalD,
                target_ec: fac.metrics.targetEc || 2.2,
                target_ph: fac.metrics.targetPh || 5.8,
              },
            });
          }
        }
      }
    }
    return out;
  });
  const [siteTasks, setSiteTasks] = useState<SiteTask[]>(INITIAL_SITE_TASKS);
  const [gatewayLogs, setGatewayLogs] = useState<GatewayLogEntry[]>(INITIAL_GATEWAY_LOGS);
  const [historicalAlarms, setHistoricalAlarms] = useState<HistoricalAlarmRecord[]>(
    HISTORICAL_ALARMS
  );
  const [cropRecipes] = useState<CropRecipe[]>(AI_CROP_RECIPES);
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile>(
    DEFAULT_OPERATOR_PROFILE
  );

  const [selectedFarmId, setSelectedFarmId] = useState<string>(INITIAL_FARMS_DATA[0].id);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(
    INITIAL_FARMS_DATA[0].facilities[0].id
  );
  const [selectedControllerId, setSelectedControllerId] = useState<string>(
    INITIAL_FARMS_DATA[0].facilities[0].controllers[0].id
  );

  const selectedFarm = useMemo(
    () => farms.find((f) => f.id === selectedFarmId) || farms[0],
    [farms, selectedFarmId]
  );

  const selectedFacility: FacilityNode | undefined = useMemo(
    () =>
      selectedFarm.facilities.find((fac) => fac.id === selectedFacilityId) ||
      selectedFarm.facilities[0],
    [selectedFarm, selectedFacilityId]
  );

  const selectedController: AttachedController | undefined = useMemo(
    () =>
      selectedFacility
        ? selectedFacility.controllers.find((c) => c.id === selectedControllerId) ||
          selectedFacility.controllers[0]
        : undefined,
    [selectedFacility, selectedControllerId]
  );

  const [metricsOverride, setMetricsOverride] = useState<TelemetryMetrics | null>(null);
  const [actuators, setActuators] = useState<Record<string, ActuatorState>>({});
  const [activeAlarms, setActiveAlarms] = useState<AlarmEvent[]>([]);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('DEMO_SAFE');
  const [routeMode, setRouteMode] = useState<GatewayRouteMode>('DEMO_SAFE');
  const [endpointUrl, setEndpointUrl] = useState<string>('');
  const [cloudEndpointUrl, setCloudEndpointUrl] = useState<string>('');
  const [hasToken, setHasToken] = useState<boolean>(false);
  const [gatewayRuntime, setGatewayRuntime] = useState<GatewayRuntimeStatus | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<Record<string, TelemetryHistoryPoint[]>>({});
  const lastHistoryFetchRef = useRef<number>(0);

  const baseControllerMetrics = useMemo(
    () => deriveControllerMetrics(selectedFacility, selectedController),
    [selectedFacility, selectedController]
  );

  useEffect(() => {
    setMetricsOverride(null);
  }, [selectedController?.id, selectedFacility?.id, selectedFarm.id]);

  const metrics = metricsOverride || baseControllerMetrics;

  // Dynamic evaluation of High/Low alarm limits across all farms & controllers
  const thresholdBreaches = useMemo<DerivedThresholdBreach[]>(() => {
    const out: DerivedThresholdBreach[] = [];
    for (const farm of farms) {
      for (const fac of farm.facilities) {
        for (const ctrl of fac.controllers) {
          const s = ctrl.settings || DEFAULT_CONTROLLER_SETTINGS;
          const m = deriveControllerMetrics(fac, ctrl);
          const reasons: string[] = [];
          if (m.ec > 0 && m.ec < s.ecLowLimit) {
            reasons.push(`EC ${m.ec.toFixed(2)} < ${s.ecLowLimit.toFixed(1)} mS Low Limit`);
          }
          if (m.ec > 0 && m.ec > s.ecHighLimit) {
            reasons.push(`EC ${m.ec.toFixed(2)} > ${s.ecHighLimit.toFixed(1)} mS High Limit`);
          }
          if (m.ph > 0 && m.ph < s.phLowLimit) {
            reasons.push(`pH ${m.ph.toFixed(2)} < ${s.phLowLimit.toFixed(1)} Low Limit`);
          }
          if (m.ph > 0 && m.ph > s.phHighLimit) {
            reasons.push(`pH ${m.ph.toFixed(2)} > ${s.phHighLimit.toFixed(1)} High Limit`);
          }
          if (m.temp_water > 0 && m.temp_water > s.tempHighLimit) {
            reasons.push(`Temp ${m.temp_water.toFixed(1)}°C > ${s.tempHighLimit.toFixed(1)}°C Limit`);
          }
          if (reasons.length > 0 || ctrl.status === 'ATTENTION') {
            out.push({
              farmId: farm.id,
              farmName: farm.name,
              facilityId: fac.id,
              facilityName: fac.name,
              controllerId: ctrl.id,
              controllerName: ctrl.label || ctrl.model,
              controllerSerial: ctrl.serial,
              reason: reasons.join(' · ') || 'Controller flagged ATTENTION on site',
            });
          }
        }
      }
    }
    return out;
  }, [farms]);

  const isControllerThresholdLocked = useMemo(() => {
    if (!selectedController) return false;
    const s = selectedController.settings || DEFAULT_CONTROLLER_SETTINGS;
    if (!s.autoLockoutOnAlarm) return false;
    if (selectedController.status === 'ATTENTION') return true;
    const ecBreach =
      metrics.ec > 0 && (metrics.ec < s.ecLowLimit || metrics.ec > s.ecHighLimit);
    const phBreach = metrics.ph > 0 && (metrics.ph < s.phLowLimit || metrics.ph > s.phHighLimit);
    const tempBreach = metrics.temp_water > 0 && metrics.temp_water > s.tempHighLimit;
    return ecBreach || phBreach || tempBreach;
  }, [selectedController, metrics.ec, metrics.ph, metrics.temp_water]);

  const unconfiguredAlarmDevices = useMemo<UnconfiguredAlarmDevice[]>(() => {
    const out: UnconfiguredAlarmDevice[] = [];
    for (const farm of farms) {
      for (const fac of farm.facilities) {
        for (const ctrl of fac.controllers) {
          if (ctrl.alarmConfigured === false) {
            out.push({
              farmId: farm.id,
              farmName: farm.name,
              facilityId: fac.id,
              facilityName: fac.name,
              controllerId: ctrl.id,
              controllerName: ctrl.label || ctrl.model,
              controllerSerial: ctrl.serial,
            });
          }
        }
      }
    }
    return out;
  }, [farms]);

  const attentionCount = useMemo(() => {
    const ids = new Set<string>();
    thresholdBreaches.forEach((b) => ids.add(b.controllerId));
    unconfiguredAlarmDevices.forEach((u) => ids.add(u.controllerId));
    return ids.size;
  }, [thresholdBreaches, unconfiguredAlarmDevices]);

  const setpoint: ZoneSetpoint = useMemo(
    () => ({
      zone_id: selectedFacility?.zone || selectedFacility?.id || 'unassigned',
      target_ec: selectedFacility?.metrics.targetEc || 0,
      target_ph: selectedFacility?.metrics.targetPh || 0,
    }),
    [selectedFacility]
  );

  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectGenRef = useRef<number>(0);
  const bearerRef = useRef<string>('');
  const validatedHttpRef = useRef<string>('');

  const stopWs = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore close failure
      }
      wsRef.current = null;
    }
  };

  const selectFarm = useCallback(
    (farmId: string) => {
      const targetFarm = farms.find((f) => f.id === farmId);
      if (!targetFarm) return;
      setSelectedFarmId(targetFarm.id);
      const firstFac = targetFarm.facilities[0];
      if (firstFac) {
        setSelectedFacilityId(firstFac.id);
        setSelectedControllerId(firstFac.controllers[0]?.id || '');
      } else {
        setSelectedFacilityId('');
        setSelectedControllerId('');
      }
    },
    [farms]
  );

  const selectFacility = useCallback(
    (facilityId: string) => {
      const targetFac = selectedFarm.facilities.find((f) => f.id === facilityId);
      if (!targetFac) return;
      setSelectedFacilityId(targetFac.id);
      if (targetFac.controllers[0]) {
        setSelectedControllerId(targetFac.controllers[0].id);
      }
    },
    [selectedFarm]
  );

  const selectController = useCallback((controllerId: string) => {
    setSelectedControllerId(controllerId);
  }, []);

  const selectControllerByLocation = useCallback(
    (farmId: string, facilityId: string, controllerId: string) => {
      setSelectedFarmId(farmId);
      setSelectedFacilityId(facilityId);
      setSelectedControllerId(controllerId);
    },
    []
  );

  // ==================== FARM CRUD & RENAME ====================
  const addFarm = useCallback(
    (input: AddFarmInput): { ok: true; farmId: string } | { ok: false; error: string } => {
      const cleanName = input.name.trim();
      const cleanLocation = input.location.trim();
      const cleanCrop = (input.crop || '').trim();

      if (cleanName.length < 3) {
        return { ok: false, error: 'Enter a Farm / Place name (at least 3 characters).' };
      }
      if (!cleanLocation) {
        return { ok: false, error: 'Enter the Farm location or address.' };
      }
      if (farms.some((f) => f.name.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: 'A farm with this name already exists.' };
      }

      const idSuffix = Date.now().toString().slice(-4);
      const facilityName = input.starterFacilityName?.trim() || '';
      const gwId = `IL-PI-${idSuffix}`;

      const starterFac: FacilityNode | null = facilityName
        ? {
            id: `fac-${idSuffix}-1`,
            name: facilityName,
            type: input.template === 'starter' ? 'greenhouse' : 'headhouse',
            zone: 'Zone 01',
            crop: cleanCrop,
            crops: [],
            tileX: 1,
            tileY: 1,
            wTiles: 5,
            hTiles: 3,
            metrics: {
              ec: 0,
              targetEc: 0,
              ph: 0,
              targetPh: 0,
              vpd: 0,
              vwc: 0,
              waterTemp: 0,
            },
            controllers: [],
          }
        : null;

      const newFarm: FarmEstate = {
        id: `farm-${idSuffix}`,
        name: cleanName,
        location: cleanLocation,
        tag: 'Field SCADA Estate',
        crop: cleanCrop,
        visualKind: 'glasshouse',
        isActive: true,
        facilities: starterFac ? [starterFac] : [],
      };

      const newGw: IntelliLinkGateway = {
        id: gwId,
        name: `IntelliLink (${cleanName.split(' ')[0]})`,
        farmId: newFarm.id,
        hardware: 'Raspberry Pi 4B · USB/Modbus Bridge',
        firmware: 'EdgeOS v2.1.4',
        uplink: 'Ethernet LAN',
        ipAddress: '192.168.50.2',
        status: 'OFFLINE',
        facilityIds: starterFac ? [starterFac.id] : [],
      };

      setFarms((prev) => [newFarm, ...prev]);
      setGateways((prev) => [...prev, newGw]);
      setSelectedFarmId(newFarm.id);
      setSelectedFacilityId(starterFac ? starterFac.id : '');
      setSelectedControllerId('');
      return { ok: true, farmId: newFarm.id };
    },
    [farms]
  );

  const renameFarm = useCallback(
    (
      farmId: string,
      updates: { name: string; location: string; crop?: string }
    ): { ok: true } | { ok: false; error: string } => {
      const cleanName = updates.name.trim();
      if (cleanName.length < 3) {
        return { ok: false, error: 'Farm name must be at least 3 characters.' };
      }
      if (
        farms.some(
          (f) => f.id !== farmId && f.name.toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        return { ok: false, error: 'Another farm already uses that name.' };
      }
      setFarms((prev) =>
        prev.map((f) =>
          f.id === farmId
            ? {
              ...f,
              name: cleanName,
              location: updates.location.trim() || f.location,
              crop: updates.crop !== undefined ? updates.crop.trim() : f.crop,
            }
            : f
        )
      );
      return { ok: true };
    },
    [farms]
  );

  const deleteFarm = useCallback(
    (farmId: string): { ok: true } | { ok: false; error: string } => {
      if (farms.length <= 1) {
        return { ok: false, error: 'At least one farm estate must remain configured.' };
      }
      const nextFarms = farms.filter((f) => f.id !== farmId);
      setFarms(nextFarms);
      setGateways((prev) => prev.filter((g) => g.farmId !== farmId));
      if (selectedFarmId === farmId && nextFarms[0]) {
        setSelectedFarmId(nextFarms[0].id);
        setSelectedFacilityId(nextFarms[0].facilities[0]?.id || '');
        setSelectedControllerId(nextFarms[0].facilities[0]?.controllers[0]?.id || '');
      }
      return { ok: true };
    },
    [farms, selectedFarmId]
  );

  // ==================== FACILITY CRUD & RENAME ====================
  const knownFarmCrops = useMemo(
    () =>
      Array.from(
        new Set(
          farms.flatMap((f) => [
            ...f.facilities
              .filter((fac) => isGrowFacilityType(fac.type))
              .flatMap((fac) => [
                fac.crop,
                ...(fac.crops || []),
                ...fac.controllers.flatMap((c) => [c.crop, ...(c.crops || [])]),
              ]),
            ...yieldBatches.filter((b) => b.farmId === f.id).map((b) => b.crop),
          ].filter((x): x is string => Boolean(x && x.trim())))
        )
      ),
    [farms, yieldBatches]
  );

  const parseCropList = useCallback(
    (raw?: string): string[] => parseCleanCropList(raw, knownFarmCrops),
    [knownFarmCrops]
  );

  const postGatewayJson = useCallback(
    async (
      path: string,
      payload: Record<string, unknown>
    ): Promise<{ ok: boolean; json?: any }> => {
      if (!validatedHttpRef.current) return { ok: false };
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
        const gwId = gateways.find((g) => g.farmId === selectedFarmId)?.id;
        const gwQ = routeMode === 'CLOUD_RELAY' && gwId ? `?gatewayId=${encodeURIComponent(gwId)}` : '';
        const res = await fetch(`${validatedHttpRef.current}${path}${gwQ}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => null);
        return { ok: res.ok, json };
      } catch {
        return { ok: false };
      }
    },
    [gateways, selectedFarmId, routeMode]
  );

  const addFacility = useCallback(
    (
      farmId: string,
      input: AddFacilityInput
    ): { ok: true; facilityId: string } | { ok: false; error: string } => {
      const cleanName = input.name.trim();
      const cropsList = parseCropList(input.crop);
      const cleanCrop = cropsList[0] || '';
      if (cleanName.length < 2) {
        return { ok: false, error: 'Enter a facility name (at least 2 characters).' };
      }

      const idSuffix = Date.now().toString().slice(-4);
      const isDemoFarm = farmId === 'farm-cameron-01';
      const newFacilityBase: Omit<FacilityNode, 'tileX' | 'tileY' | 'wTiles' | 'hTiles'> = {
        id: `fac-${idSuffix}`,
        name: cleanName,
        type: input.type,
        zone: input.zone?.trim() || 'Zone 01',
        crop: cleanCrop,
        crops: cropsList,
        metrics: isDemoFarm
          ? {
              ec: 1.85,
              targetEc: 1.85,
              ph: 5.82,
              targetPh: 5.8,
              vpd: 1.1,
              vwc: 66.0,
              waterTemp: 20.5,
            }
          : {
              ec: 0,
              targetEc: 0,
              ph: 0,
              targetPh: 0,
              vpd: 0,
              vwc: 0,
              waterTemp: 0,
            },
        controllers: [],
      };

      setFarms((prev) =>
        prev.map((farm) => {
          if (farm.id !== farmId) return farm;
          const idx = farm.facilities.length;
          const placedFacility: FacilityNode = {
            ...newFacilityBase,
            tileX: (idx % 2) * 5 + 1,
            tileY: Math.floor(idx / 2) * 4 + 1,
            wTiles: 4,
            hTiles: 3,
          };
          return { ...farm, facilities: [...farm.facilities, placedFacility] };
        })
      );
      setSelectedFarmId(farmId);
      setSelectedFacilityId(newFacilityBase.id);
      setSelectedControllerId('');
      return { ok: true, facilityId: newFacilityBase.id };
    },
    [gateways]
  );

  const renameFacility = useCallback(
    (
      farmId: string,
      facilityId: string,
      updates: { name: string; zone: string; crop?: string; type?: FacilityType }
    ): { ok: true } | { ok: false; error: string } => {
      const cleanName = updates.name.trim();
      if (cleanName.length < 2) {
        return { ok: false, error: 'Facility name must be at least 2 characters.' };
      }
      const cropsList = updates.crop !== undefined ? parseCropList(updates.crop) : null;
      setFarms((prev) =>
        prev.map((f) =>
          f.id !== farmId
            ? f
            : {
              ...f,
              facilities: f.facilities.map((fac) =>
                fac.id !== facilityId
                  ? fac
                  : {
                    ...fac,
                    name: cleanName,
                    crop: cropsList ? (cropsList[0] || fac.crop) : fac.crop,
                    crops: cropsList && cropsList.length > 0 ? cropsList : fac.crops,
                    zone: updates.zone.trim() || fac.zone,
                    type: updates.type || fac.type,
                  }
              ),
            }
        )
      );
      return { ok: true };
    },
    []
  );

  const deleteFacility = useCallback(
    (
      farmId: string,
      facilityId: string
    ): { ok: true } | { ok: false; error: string } => {
      const farm = farms.find((f) => f.id === farmId);
      if (!farm || farm.facilities.length <= 1) {
        return { ok: false, error: 'A farm must keep at least one facility.' };
      }
      const nextFacilities = farm.facilities.filter((fac) => fac.id !== facilityId);
      setFarms((prev) =>
        prev.map((f) => (f.id === farmId ? { ...f, facilities: nextFacilities } : f))
      );
      if (selectedFacilityId === facilityId) {
        if (nextFacilities[0]) {
          setSelectedFacilityId(nextFacilities[0].id);
          setSelectedControllerId(nextFacilities[0].controllers[0]?.id || '');
        } else {
          setSelectedFacilityId('');
          setSelectedControllerId('');
        }
      }
      return { ok: true };
    },
    [farms, selectedFacilityId]
  );

  // ==================== CONTROLLER CRUD, QR LINK & RENAME ====================
  const linkControllerToFacility = useCallback(
    (
      input: LinkControllerInput
    ): { ok: true; controllerId: string } | { ok: false; error: string } => {
      const cleanSerial = input.serial.trim().toUpperCase();
      if (cleanSerial.length < 3) {
        return { ok: false, error: 'Enter or scan a valid Controller Serial ID.' };
      }

      const targetFarm = farms.find((f) => f.id === input.farmId);
      const targetFac = targetFarm?.facilities.find((fac) => fac.id === input.facilityId);
      if (!targetFarm || !targetFac) {
        return { ok: false, error: 'Selected facility was not found.' };
      }

      const ctrlCrops = parseCropList(input.crop);
      if (isGrowFacilityType(targetFac.type) && ctrlCrops.length === 0) {
        return {
          ok: false,
          error: 'Enter the crop(s) this controller reads/controls (e.g. Kangkung, Tomato).',
        };
      }

      const existing = targetFac.controllers.find(
        (c) => c.serial.toUpperCase() === cleanSerial
      );
      const newId = existing ? existing.id : `${cleanSerial}-${Date.now().toString().slice(-3)}`;

      setFarms((prev) =>
        prev.map((farm) => {
          if (farm.id !== input.farmId) return farm;
          return {
            ...farm,
            facilities: farm.facilities.map((fac) => {
              if (fac.id !== input.facilityId) return fac;
              const assignedList =
                ctrlCrops.length > 0
                  ? ctrlCrops
                  : isGrowFacilityType(fac.type)
                    ? []
                    : ['General Utility'];
              if (existing) {
                const nextControllers = fac.controllers.map((c) =>
                  c.id === existing.id
                    ? {
                      ...c,
                      label: input.label?.trim() || c.label,
                      crop: assignedList[0] || c.crop || fac.crop,
                      crops:
                        ctrlCrops.length > 0
                          ? ctrlCrops
                          : c.crops || assignedList,
                      areaSqM: input.areaSqM && input.areaSqM > 0 ? input.areaSqM : c.areaSqM || fac.areaSqM || 200,
                      model: input.model,
                      intelliLinkId: input.intelliLinkId,
                      usbPort: input.usbPort,
                      status: 'ONLINE' as const,
                    }
                    : c
                );
                const nextFacCrops = isGrowFacilityType(fac.type)
                  ? Array.from(
                    new Set(
                      nextControllers.flatMap((c) =>
                        c.crops && c.crops.length > 0 ? c.crops : c.crop ? [c.crop] : []
                      )
                    )
                  )
                  : fac.crops;
                return {
                  ...fac,
                  crop: nextFacCrops?.[0] || fac.crop,
                  crops: nextFacCrops,
                  controllers: nextControllers,
                };
              }
              const isLiveHardwareOrTest =
                farm.id === 'farm-cameron-01' ||
                (connectionMode === 'CONNECTED' &&
                  Boolean(gatewayRuntime && (gatewayRuntime.controllerAttached || gatewayRuntime.testGeneratorEnabled)));
              const newCtrl: AttachedController = {
                id: newId,
                label: input.label?.trim() || input.model,
                crop: assignedList[0] || 'General Utility',
                crops: assignedList,
                areaSqM: input.areaSqM && input.areaSqM > 0 ? input.areaSqM : fac.areaSqM || 200,
                model: input.model,
                serial: cleanSerial,
                intelliLinkId: input.intelliLinkId,
                usbPort: input.usbPort,
                firmware: 'v5.0-Rev3',
                wifiSSID: 'Autogrow_Edge_WiFi',
                rssi: -46,
                ipAddress: `192.168.10.${60 + fac.controllers.length}`,
                status: 'ONLINE',
                doseCountHour: 0,
                doseCountTotal: 0,
                linkMode: connectionMode === 'CONNECTED' ? 'EDGE_TLS' : 'DEMO_SAFE',
                alarmConfigured: false,
                settings: { ...DEFAULT_CONTROLLER_SETTINGS },
                sensors: buildAutoDiscoveredSensors(
                  newId,
                  input.model,
                  isLiveHardwareOrTest ? fac.metrics.ec || 2.0 : 0,
                  isLiveHardwareOrTest ? fac.metrics.ph || 5.8 : 0,
                  isLiveHardwareOrTest ? fac.metrics.vpd || 1.1 : 0,
                  isLiveHardwareOrTest ? fac.metrics.vwc || 66.0 : 0,
                  isLiveHardwareOrTest ? fac.metrics.waterTemp || 20.5 : 0,
                  !isLiveHardwareOrTest
                ),
              };
              const nextControllers = [...fac.controllers, newCtrl];
              const nextFacCrops = isGrowFacilityType(fac.type)
                ? Array.from(
                  new Set(
                    nextControllers.flatMap((c) =>
                      c.crops && c.crops.length > 0 ? c.crops : c.crop ? [c.crop] : []
                    )
                  )
                )
                : fac.crops;
              return {
                ...fac,
                crop: nextFacCrops?.[0] || fac.crop,
                crops: nextFacCrops,
                controllers: nextControllers,
              };
            }),
          };
        })
      );

      setSelectedFarmId(input.farmId);
      setSelectedFacilityId(input.facilityId);
      setSelectedControllerId(newId);

      if (isGrowFacilityType(targetFac.type) && ctrlCrops.length > 0) {
        const hwCtx = resolveControllerHardwareContext(
          targetFarm,
          targetFac,
          { id: newId, model: input.model, serial: cleanSerial } as AttachedController
        );
        const areaVal = input.areaSqM && input.areaSqM > 0 ? input.areaSqM : targetFac.areaSqM || 200;
        const todayIso = new Date().toISOString().split('T')[0];
        const hasTelemetry =
          targetFarm.id === 'farm-cameron-01' ||
          (connectionMode === 'CONNECTED' &&
            Boolean(gatewayRuntime && (gatewayRuntime.controllerAttached || gatewayRuntime.testGeneratorEnabled)));
        const nextCycles: CropCycleRecord[] = ctrlCrops.map((cName) => ({
          cycle_id: `cyc-${cleanSerial}-${normalizeCropKey(cName)}`,
          farm_id: targetFarm.id,
          facility_id: targetFac.id,
          facility_name: targetFac.name,
          controller_serial: cleanSerial,
          climate_serial: hwCtx.climateCtrl?.serial || '',
          shared_with: ctrlCrops.filter((x) => x !== cName).join(', '),
          crop_key: normalizeCropKey(cName),
          crop_name: cName,
          area_sqm: areaVal,
          target_ec: targetFac.metrics.targetEc || 0,
          target_ph: targetFac.metrics.targetPh || 0,
          started_at: todayIso,
          status: 'ACTIVE',
          summary: {
            days_elapsed: 1,
            avg_ec: hasTelemetry ? targetFac.metrics.ec : 0,
            avg_ph: hasTelemetry ? targetFac.metrics.ph : 0,
            avg_vpd: hasTelemetry ? targetFac.metrics.vpd : 0,
            avg_vwc: hasTelemetry ? targetFac.metrics.vwc : 0,
            avg_temp_air: hasTelemetry ? 24.0 : 0,
            in_target_pct: hasTelemetry ? 95.0 : 0,
            dose_a_count: 0,
            dose_b_count: 0,
            dose_acid_count: 0,
            total_doses: 0,
            target_ec: targetFac.metrics.targetEc || 0,
            target_ph: targetFac.metrics.targetPh || 0,
          },
        }));
        setCropCycles((prev) => {
          const filtered = prev.filter(
            (c) => !nextCycles.some((nc) => nc.controller_serial === c.controller_serial && nc.crop_key === c.crop_key)
          );
          return [...nextCycles, ...filtered];
        });
        if (connectionMode !== 'DEMO_SAFE' && validatedHttpRef.current) {
          for (const cy of nextCycles) {
            void postGatewayJson('/api/cycles', cy as unknown as Record<string, unknown>);
          }
        }
      }
      return { ok: true, controllerId: newId };
    },
    [farms, connectionMode, parseCropList, postGatewayJson]
  );

  const renameController = useCallback(
    (
      farmId: string,
      facilityId: string,
      controllerId: string,
      updates: { label?: string; crop?: string; areaSqM?: number; usbPort?: string; intelliLinkId?: string }
    ): { ok: true; canonicalCrops?: string[] } | { ok: false; error: string } => {
      const cleanLabel = updates.label?.trim();
      if (updates.label !== undefined && (!cleanLabel || cleanLabel.length < 2)) {
        return { ok: false, error: 'Controller name must be at least 2 characters.' };
      }
      const targetFarm = farms.find((f) => f.id === farmId);
      const targetFac = targetFarm?.facilities.find((fc) => fc.id === facilityId);
      const targetCtrl = targetFac?.controllers.find((c) => c.id === controllerId);
      const ctrlCrops = parseCropList(updates.crop);
      if (updates.crop !== undefined && targetFac && isGrowFacilityType(targetFac.type) && ctrlCrops.length === 0) {
        return { ok: false, error: 'Enter at least one crop name for this controller.' };
      }
      setFarms((prev) =>
        prev.map((farm) =>
          farm.id !== farmId
            ? farm
            : {
              ...farm,
              facilities: farm.facilities.map((fac) => {
                if (fac.id !== facilityId) return fac;
                const nextControllers = fac.controllers.map((c) =>
                  c.id !== controllerId
                    ? c
                    : {
                      ...c,
                      label: cleanLabel || c.label,
                      crop:
                        updates.crop !== undefined
                          ? ctrlCrops[0] || c.crop
                          : c.crop,
                      crops:
                        updates.crop !== undefined && ctrlCrops.length > 0
                          ? ctrlCrops
                          : c.crops,
                      areaSqM:
                        updates.areaSqM && updates.areaSqM > 0
                          ? updates.areaSqM
                          : c.areaSqM,
                      usbPort: updates.usbPort || c.usbPort,
                      intelliLinkId: updates.intelliLinkId || c.intelliLinkId,
                    }
                );
                const nextFacCrops = isGrowFacilityType(fac.type)
                  ? Array.from(
                    new Set(
                      nextControllers.flatMap((c) =>
                        c.crops && c.crops.length > 0 ? c.crops : c.crop ? [c.crop] : []
                      )
                    )
                  )
                  : fac.crops;
                return {
                  ...fac,
                  crop: nextFacCrops?.[0] || fac.crop,
                  crops: nextFacCrops,
                  controllers: nextControllers,
                };
              }),
            }
        )
      );

      if (targetFarm && targetFac && targetCtrl && updates.crop !== undefined && isGrowFacilityType(targetFac.type)) {
        const hwCtx = resolveControllerHardwareContext(targetFarm, targetFac, targetCtrl);
        const areaVal = updates.areaSqM && updates.areaSqM > 0 ? updates.areaSqM : targetCtrl.areaSqM || targetFac.areaSqM || 200;
        const todayIso = new Date().toISOString().split('T')[0];
        const hasTelemetry =
          targetFarm.id === 'farm-cameron-01' ||
          (connectionMode === 'CONNECTED' &&
            Boolean(gatewayRuntime && (gatewayRuntime.controllerAttached || gatewayRuntime.testGeneratorEnabled)));
        const nextCycles: CropCycleRecord[] = ctrlCrops.map((cName) => ({
          cycle_id: `cyc-${targetCtrl.serial}-${normalizeCropKey(cName)}`,
          farm_id: targetFarm.id,
          facility_id: targetFac.id,
          facility_name: targetFac.name,
          controller_serial: targetCtrl.serial,
          climate_serial: hwCtx.climateCtrl?.serial || '',
          shared_with: ctrlCrops.filter((x) => x !== cName).join(', '),
          crop_key: normalizeCropKey(cName),
          crop_name: cName,
          area_sqm: areaVal,
          target_ec: targetFac.metrics.targetEc || 0,
          target_ph: targetFac.metrics.targetPh || 0,
          started_at: todayIso,
          status: 'ACTIVE',
          summary: {
            days_elapsed: 1,
            avg_ec: hasTelemetry ? targetFac.metrics.ec : 0,
            avg_ph: hasTelemetry ? targetFac.metrics.ph : 0,
            avg_vpd: hasTelemetry ? targetFac.metrics.vpd : 0,
            avg_vwc: hasTelemetry ? targetFac.metrics.vwc : 0,
            avg_temp_air: hasTelemetry ? 24.0 : 0,
            in_target_pct: hasTelemetry ? 95.0 : 0,
            dose_a_count: 0,
            dose_b_count: 0,
            dose_acid_count: 0,
            total_doses: 0,
            target_ec: targetFac.metrics.targetEc || 0,
            target_ph: targetFac.metrics.targetPh || 0,
          },
        }));
        setCropCycles((prev) => {
          const kept = prev.filter((c) => c.controller_serial !== targetCtrl.serial);
          return [...nextCycles, ...kept];
        });
        if (connectionMode !== 'DEMO_SAFE' && validatedHttpRef.current) {
          for (const cy of nextCycles) {
            void postGatewayJson('/api/cycles', cy as unknown as Record<string, unknown>);
          }
        }
      }
      return { ok: true, canonicalCrops: ctrlCrops };
    },
    [farms, connectionMode, parseCropList, postGatewayJson]
  );

  const deleteController = useCallback(
    (
      farmId: string,
      facilityId: string,
      controllerId: string
    ): { ok: true } | { ok: false; error: string } => {
      const farm = farms.find((f) => f.id === farmId);
      const fac = farm?.facilities.find((fc) => fc.id === facilityId);
      if (!fac || fac.controllers.length <= 1) {
        return {
          ok: false,
          error: 'Each facility must retain at least one linked controller.',
        };
      }
      const nextCtrls = fac.controllers.filter((c) => c.id !== controllerId);
      setFarms((prev) =>
        prev.map((f) =>
          f.id !== farmId
            ? f
            : {
              ...f,
              facilities: f.facilities.map((fc) =>
                fc.id !== facilityId ? fc : { ...fc, controllers: nextCtrls }
              ),
            }
        )
      );
      if (selectedControllerId === controllerId && nextCtrls[0]) {
        setSelectedControllerId(nextCtrls[0].id);
      }
      return { ok: true };
    },
    [farms, selectedControllerId]
  );

  // ==================== INTELLILINK GATEWAY CRUD & RENAME ====================
  const addGateway = useCallback(
    (input: AddGatewayInput): { ok: true } | { ok: false; error: string } => {
      const cleanId = input.id.trim().toUpperCase();
      const cleanName = input.name.trim();
      if (cleanId.length < 3 || cleanName.length < 2) {
        return { ok: false, error: 'Enter a valid Gateway ID and display name.' };
      }
      if (gateways.some((g) => g.id.toUpperCase() === cleanId)) {
        return { ok: false, error: 'A Gateway with this ID already exists.' };
      }
      const created: IntelliLinkGateway = {
        id: cleanId,
        name: cleanName,
        farmId: input.farmId,
        hardware: 'Raspberry Pi 4B · USB/Modbus Bridge',
        firmware: 'EdgeOS v2.1.4',
        uplink: input.uplink,
        ipAddress: input.ipAddress.trim() || '192.168.10.2',
        status: 'ONLINE',
      };
      setGateways((prev) => [...prev, created]);
      return { ok: true };
    },
    [gateways]
  );

  const addFacilityCrop = useCallback(
    (
      farmId: string,
      facilityId: string,
      rawCrop: string
    ): { ok: true; crops: string[] } | { ok: false; error: string } => {
      const { cropName: clean } = canonicalizeCropName(rawCrop, knownFarmCrops);
      if (clean.length < 2) {
        return { ok: false, error: 'Enter a crop name (at least 2 characters).' };
      }
      let nextList: string[] = [];
      setFarms((prev) =>
        prev.map((farm) => {
          if (farm.id !== farmId) return farm;
          return {
            ...farm,
            facilities: farm.facilities.map((fac) => {
              if (fac.id !== facilityId) return fac;
              const existing = fac.crops && fac.crops.length > 0 ? fac.crops : fac.crop ? [fac.crop] : [];
              const deduped = existing.some((c) => c.toLowerCase() === clean.toLowerCase())
                ? existing
                : [...existing, clean];
              nextList = deduped;
              return {
                ...fac,
                crop: deduped[0] || clean,
                crops: deduped,
              };
            }),
          };
        })
      );
      return { ok: true, crops: nextList };
    },
    []
  );

  const [discoveredGateways, setDiscoveredGateways] = useState<
    Array<{
      gatewayId: string;
      hardwareUid?: string;
      lanIp?: string;
      lanUrl?: string;
      mdnsHost?: string;
      mdnsUrl?: string;
      wifiSsid?: string;
      wifiRssiDbm?: number | null;
      cpuTempC?: number | null;
      controllerAttached: boolean;
      usbDevices: string[];
      piRelayOnline: boolean;
      lastPiIngestAt?: number;
    }>
  >([]);

  const discoverGatewaysFromCloud = useCallback(
    async (
      cloudBaseOverride?: string
    ): Promise<{
      ok: boolean;
      gateways: typeof discoveredGateways;
      updatedCount: number;
      error?: string;
    }> => {
      const base = (cloudBaseOverride ?? cloudEndpointUrl ?? '').trim().replace(/\/+$/, '');
      if (!base) {
        return {
          ok: false,
          gateways: [],
          updatedCount: 0,
          error: 'Enter or configure a Cloud Relay URL first.',
        };
      }
      try {
        const headers: Record<string, string> = {};
        if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
        const res = await fetch(`${base}/api/gateways`, { headers });
        if (!res.ok) {
          return { ok: false, gateways: [], updatedCount: 0, error: `Relay HTTP ${res.status}` };
        }
        const payload = await res.json();
        const rows = Array.isArray(payload?.gateways) ? payload.gateways : [];
        const mapped = rows
          .filter((r: any) => typeof r?.gateway_id === 'string' && r.gateway_id.trim())
          .map((r: any) => ({
            gatewayId: String(r.gateway_id).trim(),
            hardwareUid: typeof r.hardware_uid === 'string' ? r.hardware_uid : undefined,
            lanIp: typeof r.lan_ip === 'string' ? r.lan_ip : undefined,
            lanUrl: typeof r.lan_url === 'string' ? r.lan_url : undefined,
            mdnsHost: typeof r.mdns_host === 'string' ? r.mdns_host : undefined,
            mdnsUrl: typeof r.mdns_url === 'string' ? r.mdns_url : undefined,
            wifiSsid: typeof r.wifi_ssid === 'string' ? r.wifi_ssid : undefined,
            wifiRssiDbm: typeof r.wifi_rssi_dbm === 'number' ? r.wifi_rssi_dbm : null,
            cpuTempC: typeof r.cpu_temp_c === 'number' ? r.cpu_temp_c : null,
            controllerAttached: Boolean(r.controller_attached),
            usbDevices: Array.isArray(r.usb_devices)
              ? r.usb_devices.map((d: unknown) =>
                typeof d === 'string'
                  ? d
                  : `${(d as { port?: string; model?: string; serial?: string })?.port || 'USB'} · ${(d as { model?: string })?.model || 'Controller'} (${(d as { serial?: string })?.serial || 'Detected'})`
              )
              : [],
            piRelayOnline: Boolean(r.pi_relay_online),
            lastPiIngestAt: typeof r.last_pi_ingest_at === 'number' ? r.last_pi_ingest_at : undefined,
          }));

        setDiscoveredGateways(mapped);

        let updatedCount = 0;
        const nowIso = new Date().toISOString();
        setGateways((prev) =>
          prev.map((gw) => {
            const match = mapped.find(
              (m: any) =>
                m.gatewayId.toLowerCase() === gw.id.toLowerCase() ||
                (gw.hardwareUid && m.hardwareUid && m.hardwareUid === gw.hardwareUid)
            );
            if (!match) return gw;
            updatedCount += 1;
            const hostOrIp = match.lanIp || match.lanUrl || gw.ipAddress;
            return {
              ...gw,
              hardwareUid: match.hardwareUid || gw.hardwareUid,
              mdnsHost: match.mdnsHost || gw.mdnsHost,
              lanUrl: match.lanUrl || gw.lanUrl,
              cloudUrl: base,
              wifiSsid: match.wifiSsid || gw.wifiSsid,
              wifiRssiDbm: match.wifiRssiDbm ?? gw.wifiRssiDbm,
              ipAddress: hostOrIp,
              uplink: match.wifiSsid ? 'Wi-Fi 2.4 GHz' : gw.uplink,
              status: match.piRelayOnline ? 'ONLINE' : gw.status,
              lastDiscoveredAt: nowIso,
            };
          })
        );

        return { ok: true, gateways: mapped, updatedCount };
      } catch {
        return {
          ok: false,
          gateways: [],
          updatedCount: 0,
          error: `Cloud Relay unreachable at ${base}`,
        };
      }
    },
    [cloudEndpointUrl]
  );

  const claimGateway = useCallback(
    (input: {
      gatewayId: string;
      name?: string;
      farmId: string;
      facilityId?: string;
      hardwareUid?: string;
      mdnsHost?: string;
      lanUrl?: string;
      cloudUrl?: string;
      setupApSsid?: string;
      bindFacilityControllers?: boolean;
      verifiedOnline?: boolean;
    }): { ok: true; gatewayId: string; resolvedLanUrl?: string } | { ok: false; error: string } => {
      const rawId = input.gatewayId.trim();
      if (rawId.length < 3) {
        return { ok: false, error: 'Invalid IntelliLink Gateway ID.' };
      }
      const discovered = discoveredGateways.find(
        (d) =>
          d.gatewayId.toLowerCase() === rawId.toLowerCase() ||
          (input.hardwareUid && d.hardwareUid === input.hardwareUid)
      );
      const resolvedLanUrl = discovered?.lanUrl || input.lanUrl;
      const resolvedMdns = discovered?.mdnsHost || input.mdnsHost;
      const resolvedCloud = input.cloudUrl || cloudEndpointUrl || undefined;
      const resolvedIp =
        discovered?.lanIp ||
        (resolvedLanUrl ? resolvedLanUrl.replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '') : '') ||
        resolvedMdns ||
        '192.168.10.2';
      const nextStatus: 'ONLINE' | 'OFFLINE' =
        input.verifiedOnline === true || discovered?.piRelayOnline === true
          ? 'ONLINE'
          : 'OFFLINE';

      let targetGatewayId = rawId;
      setGateways((prev) => {
        const existingIdx = prev.findIndex(
          (g) =>
            g.id.toLowerCase() === rawId.toLowerCase() ||
            (input.hardwareUid && g.hardwareUid && g.hardwareUid === input.hardwareUid)
        );
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          targetGatewayId = existing.id;
          const nextFacilityIds = input.facilityId
            ? Array.from(new Set([...(existing.facilityIds || []), input.facilityId]))
            : existing.facilityIds;
          const updated: IntelliLinkGateway = {
            ...existing,
            farmId: input.farmId,
            name: input.name?.trim() || existing.name,
            hardwareUid: input.hardwareUid || discovered?.hardwareUid || existing.hardwareUid,
            mdnsHost: resolvedMdns || existing.mdnsHost,
            lanUrl: resolvedLanUrl || existing.lanUrl,
            cloudUrl: resolvedCloud || existing.cloudUrl,
            wifiSsid: discovered?.wifiSsid || existing.wifiSsid,
            wifiRssiDbm: discovered?.wifiRssiDbm ?? existing.wifiRssiDbm,
            setupApSsid: input.setupApSsid || existing.setupApSsid,
            facilityIds: nextFacilityIds,
            ipAddress: resolvedIp || existing.ipAddress,
            status: nextStatus,
          };
          return prev.map((item, idx) => (idx === existingIdx ? updated : item));
        }

        const created: IntelliLinkGateway = {
          id: rawId,
          name: input.name?.trim() || `IntelliLink ${rawId}`,
          farmId: input.farmId,
          hardware: 'Raspberry Pi 3B+ · Headless Edge Gateway',
          firmware: 'Proto-Py v1.2',
          uplink: discovered?.wifiSsid ? 'Wi-Fi 2.4 GHz' : 'Ethernet LAN',
          ipAddress: resolvedIp,
          status: nextStatus,
          hardwareUid: input.hardwareUid || discovered?.hardwareUid,
          mdnsHost: resolvedMdns,
          lanUrl: resolvedLanUrl,
          cloudUrl: resolvedCloud,
          wifiSsid: discovered?.wifiSsid,
          wifiRssiDbm: discovered?.wifiRssiDbm ?? null,
          setupApSsid: input.setupApSsid,
          facilityIds: input.facilityId ? [input.facilityId] : undefined,
        };
        return [...prev, created];
      });

      if (input.facilityId && input.bindFacilityControllers === true) {
        setFarms((prev) =>
          prev.map((farm) =>
            farm.id !== input.farmId
              ? farm
              : {
                ...farm,
                facilities: farm.facilities.map((fac) =>
                  fac.id !== input.facilityId
                    ? fac
                    : {
                      ...fac,
                      controllers: fac.controllers.map((ctrl) => ({
                        ...ctrl,
                        intelliLinkId: targetGatewayId,
                      })),
                    }
                ),
              }
          )
        );
      }

      return { ok: true, gatewayId: targetGatewayId, resolvedLanUrl };
    },
    [cloudEndpointUrl, discoveredGateways]
  );

  const renameGateway = useCallback(
    (
      gatewayId: string,
      updates: { name: string; ipAddress: string; farmId: string }
    ): { ok: true } | { ok: false; error: string } => {
      const cleanName = updates.name.trim();
      if (cleanName.length < 2) {
        return { ok: false, error: 'Gateway name must be at least 2 characters.' };
      }
      setGateways((prev) =>
        prev.map((g) =>
          g.id !== gatewayId
            ? g
            : {
              ...g,
              name: cleanName,
              ipAddress: updates.ipAddress.trim() || g.ipAddress,
              farmId: updates.farmId || g.farmId,
            }
        )
      );
      return { ok: true };
    },
    []
  );

  const deleteGateway = useCallback(
    (gatewayId: string): { ok: true } | { ok: false; error: string } => {
      if (gateways.length <= 1) {
        return { ok: false, error: 'Keep at least one IntelliLink gateway registered.' };
      }
      setGateways((prev) => prev.filter((g) => g.id !== gatewayId));
      return { ok: true };
    },
    [gateways]
  );

  // ==================== CONTROLLER SETTINGS & ALARM THRESHOLDS ====================
  const updateControllerSettings = useCallback(
    (
      farmId: string,
      facilityId: string,
      controllerId: string,
      nextSettings: ControllerSettings
    ) => {
      setFarms((prev) =>
        prev.map((farm) => {
          if (farm.id !== farmId) return farm;
          return {
            ...farm,
            facilities: farm.facilities.map((fac) => {
              if (fac.id !== facilityId) return fac;
              return {
                ...fac,
                controllers: fac.controllers.map((ctrl) => {
                  if (ctrl.id !== controllerId) return ctrl;
                  const m = deriveControllerMetrics(fac, ctrl);
                  const stillOut =
                    (m.ec > 0 &&
                      (m.ec < nextSettings.ecLowLimit || m.ec > nextSettings.ecHighLimit)) ||
                    m.ph < nextSettings.phLowLimit ||
                    m.ph > nextSettings.phHighLimit ||
                    m.temp_water > nextSettings.tempHighLimit;
                  return {
                    ...ctrl,
                    status: stillOut ? 'ATTENTION' : 'ONLINE',
                    alarmConfigured: true,
                    settings: nextSettings,
                  };
                }),
              };
            }),
          };
        })
      );
    },
    []
  );

  // ==================== HARVEST YIELD CRUD & CALCULATION ====================
  const addYieldBatch = useCallback(
    (input: RecordHarvestInput): { ok: true } | { ok: false; error: string } => {
      if (!input.crop.trim() || !input.facilityName.trim()) {
        return { ok: false, error: 'Crop and facility name are required.' };
      }
      if (input.totalKg <= 0 || input.areaSqM <= 0) {
        return { ok: false, error: 'Harvest weight (kg) and area (m²) must be greater than 0.' };
      }
      const { cropName: cleanCrop, cropKey } = canonicalizeCropName(input.crop, knownFarmCrops);
      const calc = calculateHarvestMetrics({
        totalKg: input.totalKg,
        areaSqM: input.areaSqM,
        cycleDays: input.cycleDays,
        gradeAKg: input.gradeAKg,
        gradeAPercent: input.gradeAPercent,
      });
      const idSuffix = Date.now().toString().slice(-4);
      const da = input.doseACount ?? 0;
      const dbCount = input.doseBCount ?? 0;
      const dacid = input.doseAcidCount ?? 0;
      const totalDoses = input.totalDoses ?? da + dbCount + dacid;
      const dosesPerKg = calc.totalKg > 0 ? Number((totalDoses / calc.totalKg).toFixed(2)) : 0;

      const record: YieldBatchRecord = {
        id: `batch-${idSuffix}`,
        batchCode:
          input.batchCode?.trim().toUpperCase() ||
          `2026-B${String(yieldBatches.length + 1).padStart(2, '0')}-${cleanCrop.slice(0, 3).toUpperCase()}`,
        cycleId: input.cycleId,
        farmId: input.farmId,
        facilityId: input.facilityId,
        facilityName: input.facilityName.trim(),
        controllerSerial: input.controllerSerial?.trim() || undefined,
        climateSerial: input.climateSerial?.trim() || undefined,
        sharedClimateWith: input.sharedClimateWith?.trim() || undefined,
        sharedDosingWith: input.sharedDosingWith?.trim() || undefined,
        cropKey,
        crop: cleanCrop,
        startedAt: input.startedAt,
        harvestDate: new Date().toISOString().split('T')[0],
        totalKg: calc.totalKg,
        gradeAKg: input.gradeAKg,
        areaSqM: calc.areaSqM,
        cycleDays: calc.cycleDays,
        yieldDensity: calc.yieldDensity,
        dailyRateKg: calc.dailyRateKg,
        gradeAPercent: calc.gradeAPercent,
        avgBrix: Number((input.avgBrix || 7.5).toFixed(1)),
        targetEc: input.targetEc,
        targetPh: input.targetPh,
        avgEc: input.avgEc,
        avgPh: input.avgPh,
        avgVpd: input.avgVpd,
        avgVwc: input.avgVwc,
        avgTempAir: input.avgTempAir,
        inTargetPct: input.inTargetPct,
        doseACount: da,
        doseBCount: dbCount,
        doseAcidCount: dacid,
        totalDoses,
        dosesPerKg,
        envSummary: input.envSummary?.trim() || undefined,
        notes: input.notes?.trim() || 'Recorded via Autogrow Cycle Yield Calculator.',
      };
      setYieldBatches((prev) => [record, ...prev]);

      if (connectionMode !== 'DEMO_SAFE' && validatedHttpRef.current) {
        void postGatewayJson('/api/yield/batches', {
          id: record.id,
          batch_code: record.batchCode,
          cycle_id: record.cycleId,
          farm_id: record.farmId,
          facility_id: record.facilityId,
          facility_name: record.facilityName,
          controller_serial: record.controllerSerial,
          climate_serial: record.climateSerial,
          shared_climate_with: record.sharedClimateWith,
          shared_dosing_with: record.sharedDosingWith,
          crop_name: record.crop,
          started_at: record.startedAt,
          harvest_date: record.harvestDate,
          cycle_days: record.cycleDays,
          area_sqm: record.areaSqM,
          total_kg: record.totalKg,
          grade_a_kg: record.gradeAKg,
          grade_a_percent: record.gradeAPercent,
          avg_brix: record.avgBrix,
          target_ec: record.targetEc,
          target_ph: record.targetPh,
          avg_ec: record.avgEc,
          avg_ph: record.avgPh,
          avg_vpd: record.avgVpd,
          avg_vwc: record.avgVwc,
          avg_temp_air: record.avgTempAir,
          in_target_pct: record.inTargetPct,
          dose_a_count: record.doseACount,
          dose_b_count: record.doseBCount,
          dose_acid_count: record.doseAcidCount,
          total_doses: record.totalDoses,
          notes: record.notes,
        });
      }
      return { ok: true };
    },
    [yieldBatches.length, knownFarmCrops, connectionMode, postGatewayJson]
  );

  const updateYieldBatch = useCallback(
    (
      batchId: string,
      updates: { crop: string; totalKg: number; areaSqM: number; gradeAPercent: number }
    ) => {
      setYieldBatches((prev) =>
        prev.map((b) => {
          if (b.id !== batchId) return b;
          const calc = calculateHarvestMetrics({
            totalKg: updates.totalKg,
            areaSqM: updates.areaSqM,
            cycleDays: b.cycleDays,
            gradeAPercent: updates.gradeAPercent,
          });
          return {
            ...b,
            crop: updates.crop.trim() || b.crop,
            totalKg: calc.totalKg,
            areaSqM: calc.areaSqM,
            yieldDensity: calc.yieldDensity,
            gradeAPercent: calc.gradeAPercent,
          };
        })
      );
    },
    []
  );

  const deleteYieldBatch = useCallback((batchId: string) => {
    setYieldBatches((prev) => prev.filter((b) => b.id !== batchId));
  }, []);

  // ==================== USER PROFILE & TECHNICIAN TLS CONNECTION ====================
  const updateOperatorProfile = useCallback(
    (nextProfile: OperatorProfile): { ok: true } | { ok: false; error: string } => {
      if (nextProfile.fullName.trim().length < 2) {
        return { ok: false, error: 'Name must be at least 2 characters.' };
      }
      setOperatorProfile({
        ...nextProfile,
        fullName: nextProfile.fullName.trim(),
        email: nextProfile.email.trim(),
        organization: nextProfile.organization.trim(),
      });
      return { ok: true };
    },
    []
  );

  const probeStatusEndpoint = async (
    httpBase: string,
    token: string,
    timeoutMs: number,
    expectedGatewayId?: string
  ): Promise<{ reachable: boolean; piOnline: boolean; gatewayId?: string }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const q = expectedGatewayId ? `?gatewayId=${encodeURIComponent(expectedGatewayId)}` : '';
      const res = await fetch(`${httpBase}/api/status${q}`, { headers, signal: controller.signal });
      if (!res.ok) return { reachable: false, piOnline: false };
      try {
        const data = (await res.json()) as {
          relay_mode?: boolean;
          pi_relay_online?: boolean;
          gateway_id?: string;
        };
        if (data && data.relay_mode === true) {
          return {
            reachable: true,
            piOnline: data.pi_relay_online === true,
            gatewayId: typeof data.gateway_id === 'string' ? data.gateway_id : undefined,
          };
        }
        return {
          reachable: true,
          piOnline: true,
          gatewayId: typeof data?.gateway_id === 'string' ? data.gateway_id : undefined,
        };
      } catch {
        return { reachable: true, piOnline: true };
      }
    } catch {
      return { reachable: false, piOnline: false };
    } finally {
      clearTimeout(timer);
    }
  };

  const markGatewayConnectionStatus = (
    targetIdOrUrl: string | undefined,
    status: 'ONLINE' | 'OFFLINE'
  ) => {
    if (!targetIdOrUrl) return;
    const needle = targetIdOrUrl.toLowerCase();
    setGateways((prev) =>
      prev.map((g) => {
        const matchesId = g.id.toLowerCase() === needle;
        const matchesLan = (g.lanUrl || '').toLowerCase() === needle;
        if (!matchesId && !matchesLan) return g;
        return g.status === status ? g : { ...g, status };
      })
    );
  };

  const connectWithConfig = useCallback(
    async (
      rawEndpoint: string,
      token: string,
      rawCloudEndpoint = '',
      expectedGatewayId?: string
    ): Promise<{ ok: true; gatewayId?: string } | { ok: false; error: string }> => {
      stopWs();
      const myGen = ++connectGenRef.current;
      bearerRef.current = token;
      setHasToken(Boolean(token));

      const cleanLan = rawEndpoint.trim();
      const cleanCloud = rawCloudEndpoint.trim();

      if (!cleanLan && !cleanCloud) {
        validatedHttpRef.current = '';
        setEndpointUrl('');
        setCloudEndpointUrl('');
        setGatewayRuntime(null);
        setLinkNotice(null);
        setRouteMode('DEMO_SAFE');
        setConnectionMode('DEMO_SAFE');
        return { ok: true };
      }

      const lanCheck = cleanLan ? validateEdgeEndpoint(cleanLan) : null;
      if (cleanLan && (!lanCheck?.valid || !lanCheck.httpBaseUrl || !lanCheck.wsUrl)) {
        setConnectionMode('OFFLINE');
        return { ok: false, error: lanCheck?.error || 'Invalid Direct LAN URL' };
      }

      const cloudCheck = cleanCloud ? validateEdgeEndpoint(cleanCloud) : null;
      if (cleanCloud && (!cloudCheck?.valid || !cloudCheck.httpBaseUrl || !cloudCheck.wsUrl)) {
        setConnectionMode('OFFLINE');
        return { ok: false, error: cloudCheck?.error || 'Invalid Cloud Server URL' };
      }

      setEndpointUrl(lanCheck?.httpBaseUrl || '');
      setCloudEndpointUrl(cloudCheck?.httpBaseUrl || '');
      setConnectionMode('CONNECTING');

      let activeCheck = lanCheck;
      let chosenRoute: GatewayRouteMode = 'DIRECT_LAN';
      let notice: string | null = null;
      let verifiedGatewayId: string | undefined = expectedGatewayId;

      const isHttpsMixedContent =
        typeof window !== 'undefined' &&
        window.location?.protocol === 'https:' &&
        Boolean(lanCheck?.httpBaseUrl?.startsWith('http://'));

      if (lanCheck?.httpBaseUrl) {
        const lanProbe = await probeStatusEndpoint(lanCheck.httpBaseUrl, token, 1500);
        if (connectGenRef.current !== myGen) return { ok: true };
        if (lanProbe.piOnline) {
          verifiedGatewayId = lanProbe.gatewayId || verifiedGatewayId;
        } else if (cloudCheck?.httpBaseUrl) {
          const cloudProbe = await probeStatusEndpoint(
            cloudCheck.httpBaseUrl,
            token,
            1600,
            expectedGatewayId
          );
          if (connectGenRef.current !== myGen) return { ok: true };
          if (cloudProbe.piOnline) {
            activeCheck = cloudCheck;
            chosenRoute = 'CLOUD_RELAY';
            verifiedGatewayId = cloudProbe.gatewayId || verifiedGatewayId;
            notice = 'On-Site Pi LAN unreachable — switched to Cloud Server Relay.';
          } else {
            const reason = cloudProbe.reachable
              ? `Connection failed: Pi unreachable at ${lanCheck.httpBaseUrl}, and Cloud Relay reports ${expectedGatewayId || 'Pi'} is offline (WAITING_FOR_PI_UPLINK).`
              : `Connection failed: Pi unreachable at ${lanCheck.httpBaseUrl} and Cloud Relay unreachable at ${cloudCheck.httpBaseUrl}. Check Pi power and Wi-Fi.`;
            setConnectionMode('OFFLINE');
            setLinkNotice(reason);
            markGatewayConnectionStatus(expectedGatewayId || lanCheck.httpBaseUrl, 'OFFLINE');
            return { ok: false, error: reason };
          }
        } else {
          const reason = isHttpsMixedContent
            ? `Connection failed: Pi unreachable at ${lanCheck.httpBaseUrl} (HTTPS browser blocks local http:// LAN requests — use Android APK or http://localhost).`
            : `Connection failed: Pi unreachable at ${lanCheck.httpBaseUrl}. Verify Pi power, IP, and same Wi-Fi.`;
          setConnectionMode('OFFLINE');
          setLinkNotice(reason);
          markGatewayConnectionStatus(expectedGatewayId || lanCheck.httpBaseUrl, 'OFFLINE');
          return { ok: false, error: reason };
        }
      } else if (cloudCheck?.httpBaseUrl) {
        const cloudProbe = await probeStatusEndpoint(
          cloudCheck.httpBaseUrl,
          token,
          1600,
          expectedGatewayId
        );
        if (connectGenRef.current !== myGen) return { ok: true };
        if (!cloudProbe.piOnline) {
          const reason = cloudProbe.reachable
            ? `Connection failed: Cloud Relay at ${cloudCheck.httpBaseUrl} reports Pi is offline (WAITING_FOR_PI_UPLINK).`
            : `Connection failed: Cloud Relay unreachable at ${cloudCheck.httpBaseUrl}.`;
          setConnectionMode('OFFLINE');
          setLinkNotice(reason);
          markGatewayConnectionStatus(expectedGatewayId || cloudCheck.httpBaseUrl, 'OFFLINE');
          return { ok: false, error: reason };
        }
        activeCheck = cloudCheck;
        chosenRoute = 'CLOUD_RELAY';
        verifiedGatewayId = cloudProbe.gatewayId || verifiedGatewayId;
      }

      if (!activeCheck?.httpBaseUrl || !activeCheck?.wsUrl) {
        setConnectionMode('OFFLINE');
        setLinkNotice(notice || 'No reachable gateway endpoint.');
        return { ok: false, error: notice || 'No reachable gateway endpoint.' };
      }

      validatedHttpRef.current = activeCheck.httpBaseUrl;
      setRouteMode(chosenRoute);
      setLinkNotice(notice);
      markGatewayConnectionStatus(verifiedGatewayId || activeCheck.httpBaseUrl, 'ONLINE');

      try {
        const ws = new WebSocket(`${activeCheck.wsUrl}?client=mobile`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (connectGenRef.current !== myGen) return;
          setLinkNotice(notice);
          setConnectionMode('CONNECTED');
          markGatewayConnectionStatus(verifiedGatewayId || activeCheck?.httpBaseUrl, 'ONLINE');
          const gwQ =
            chosenRoute === 'CLOUD_RELAY' && verifiedGatewayId
              ? `&gatewayId=${encodeURIComponent(verifiedGatewayId)}`
              : '';
          fetch(`${activeCheck.httpBaseUrl}/api/telemetry/history?metric=all&limit=40${gwQ}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (connectGenRef.current !== myGen || !json?.series) return;
              setTelemetryHistory(json.series);
            })
            .catch(() => undefined);
          fetch(`${activeCheck.httpBaseUrl}/api/cycles${gwQ ? `?gatewayId=${encodeURIComponent(verifiedGatewayId || '')}` : ''}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json) => {
              if (connectGenRef.current !== myGen || !Array.isArray(json?.cycles)) return;
              setCropCycles((prev) => {
                const incoming = json.cycles as CropCycleRecord[];
                const kept = prev.filter((p) => !incoming.some((ic) => ic.cycle_id === p.cycle_id));
                return [...incoming, ...kept];
              });
            })
            .catch(() => undefined);
        };
        ws.onmessage = (event) => {
          if (connectGenRef.current !== myGen) return;
          try {
            const data = JSON.parse(String(event.data));
            if (data && data.type === 'TELEMETRY_TICK') {
              if (data.metrics && Object.keys(data.metrics).length > 0) {
                setMetricsOverride((prev) => {
                  const base = prev || {
                    ec: 0,
                    ph: 0,
                    vpd: 0,
                    temp_air: 0,
                    temp_water: 0,
                    co2: 0,
                    vwc: 0,
                    rootzone_pore_ec: 0,
                  };
                  return {
                    ec: typeof data.metrics.ec === 'number' ? data.metrics.ec : base.ec,
                    ph: typeof data.metrics.ph === 'number' ? data.metrics.ph : base.ph,
                    vpd: typeof data.metrics.vpd === 'number' ? data.metrics.vpd : base.vpd,
                    temp_air:
                      typeof data.metrics.temp_air === 'number'
                        ? data.metrics.temp_air
                        : base.temp_air,
                    temp_water:
                      typeof data.metrics.temp_water === 'number'
                        ? data.metrics.temp_water
                        : typeof data.metrics.water_temp === 'number'
                          ? data.metrics.water_temp
                          : base.temp_water,
                    co2: typeof data.metrics.co2 === 'number' ? data.metrics.co2 : base.co2,
                    vwc: typeof data.metrics.vwc === 'number' ? data.metrics.vwc : base.vwc,
                    rootzone_pore_ec:
                      typeof data.metrics.rootzone_pore_ec === 'number'
                        ? data.metrics.rootzone_pore_ec
                        : base.rootzone_pore_ec,
                  };
                });
              } else {
                setMetricsOverride(null);
              }
              const tickGwId = String(data.gateway_id || 'intellilink-pi');
              const tickOnline = data.relay_mode ? data.pi_relay_online !== false : true;
              markGatewayConnectionStatus(tickGwId, tickOnline ? 'ONLINE' : 'OFFLINE');
              setGatewayRuntime({
                gatewayId: tickGwId,
                hardwareUid: String(data.hardware_uid || ''),
                cpuTempC: typeof data.cpu_temp_c === 'number' ? data.cpu_temp_c : null,
                memFreeMb: typeof data.mem_free_mb === 'number' ? data.mem_free_mb : null,
                uptimeSeconds: typeof data.uptime_seconds === 'number' ? data.uptime_seconds : 0,
                osUptimeSeconds: typeof data.os_uptime_seconds === 'number' ? data.os_uptime_seconds : null,
                controllerAttached: Boolean(data.hardware_attached),
                usbDevices: Array.isArray(data.usb_devices)
                  ? data.usb_devices.map((d: unknown) =>
                    typeof d === 'string'
                      ? d
                      : `${(d as { port?: string; model?: string; serial?: string })?.port || 'USB'} · ${(d as { model?: string })?.model || 'Controller'} (${(d as { serial?: string })?.serial || 'Detected'})`
                  )
                  : [],
                lastUsbScanAt: data.last_usb_scan_at,
                dataSource: typeof data.data_source === 'string' ? data.data_source : 'STANDBY',
                testGeneratorEnabled: Boolean(data.test_generator_enabled),
                testRowCount: typeof data.test_row_count === 'number' ? data.test_row_count : 0,
                liveRowCount: typeof data.live_row_count === 'number' ? data.live_row_count : 0,
                maxTestRows: typeof data.max_test_rows === 'number' ? data.max_test_rows : 2000,
                license: data.license || null,
                connectedWsClients: typeof data.connected_ws_clients === 'number' ? data.connected_ws_clients : 0,
                scadaClients: typeof data.scada_clients === 'number' ? data.scada_clients : 0,
                mobileClients: typeof data.mobile_clients === 'number' ? data.mobile_clients : 0,
                lastPing: data.last_ping || null,
                lastCommand: data.last_command || null,
                relayMode: Boolean(data.relay_mode),
              });
              const reason = String(data.reason || '');
              const nowMs = Date.now();
              if (
                reason === 'CYCLE_UPDATED' ||
                reason === 'YIELD_BATCH_RECORDED' ||
                reason.startsWith('TEST_TELEMETRY') ||
                reason === 'COMMAND_EXECUTED'
              ) {
                const gwQ =
                  chosenRoute === 'CLOUD_RELAY' && verifiedGatewayId
                    ? `?gatewayId=${encodeURIComponent(verifiedGatewayId)}`
                    : '';
                fetch(`${activeCheck.httpBaseUrl}/api/cycles${gwQ}`)
                  .then((r) => (r.ok ? r.json() : null))
                  .then((json) => {
                    if (connectGenRef.current !== myGen || !Array.isArray(json?.cycles)) return;
                    setCropCycles((prev) => {
                      const incoming = json.cycles as CropCycleRecord[];
                      const kept = prev.filter((p) => !incoming.some((ic) => ic.cycle_id === p.cycle_id));
                      return [...incoming, ...kept];
                    });
                  })
                  .catch(() => undefined);
              }
              if (
                reason.startsWith('TEST_TELEMETRY') ||
                reason === 'TEST_DATA_CLEARED' ||
                (data.test_generator_enabled && nowMs - lastHistoryFetchRef.current > 4500)
              ) {
                lastHistoryFetchRef.current = nowMs;
                const gwQ =
                  chosenRoute === 'CLOUD_RELAY' && verifiedGatewayId
                    ? `&gatewayId=${encodeURIComponent(verifiedGatewayId)}`
                    : '';
                fetch(`${activeCheck.httpBaseUrl}/api/telemetry/history?metric=all&limit=40${gwQ}`)
                  .then((r) => (r.ok ? r.json() : null))
                  .then((json) => {
                    if (connectGenRef.current !== myGen || !json?.series) return;
                    setTelemetryHistory(json.series);
                  })
                  .catch(() => undefined);
              }
              if (data.actuators) setActuators(data.actuators);
              if (Array.isArray(data.active_alarms)) setActiveAlarms(data.active_alarms);
            }
          } catch {
            // ignore malformed frames
          }
        };
        ws.onerror = () => {
          if (connectGenRef.current !== myGen) return;
          setConnectionMode('OFFLINE');
          markGatewayConnectionStatus(verifiedGatewayId || activeCheck?.httpBaseUrl, 'OFFLINE');
        };
        ws.onclose = () => {
          if (connectGenRef.current !== myGen) return;
          setConnectionMode((curr) => (curr === 'DEMO_SAFE' ? 'DEMO_SAFE' : 'OFFLINE'));
          markGatewayConnectionStatus(verifiedGatewayId || activeCheck?.httpBaseUrl, 'OFFLINE');
          retryTimerRef.current = setTimeout(() => {
            void connectWithConfig(cleanLan, token, cleanCloud, verifiedGatewayId);
          }, 3000);
        };
        return { ok: true, gatewayId: verifiedGatewayId };
      } catch {
        setConnectionMode('OFFLINE');
        markGatewayConnectionStatus(verifiedGatewayId || activeCheck?.httpBaseUrl, 'OFFLINE');
        return { ok: false, error: 'Unable to open WebSocket connection.' };
      }
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await loadSecureConfig();
        if (!mounted) return;
        if (saved.endpoint || saved.cloudEndpoint) {
          connectWithConfig(saved.endpoint, saved.token, saved.cloudEndpoint);
        }
      } catch {
        // stay safely in DEMO_SAFE mode
      }
    })();
    return () => {
      mounted = false;
      connectGenRef.current += 1;
      stopWs();
    };
  }, [connectWithConfig]);

  useEffect(() => {
    if (connectionMode !== 'DEMO_SAFE') return;
    const interval = setInterval(() => {
      setMetricsOverride((prev) => {
        const base = prev || baseControllerMetrics;
        const nextEc = Number(
          Math.max(0.0, Math.min(3.5, base.ec + (Math.random() * 0.04 - 0.02))).toFixed(2)
        );
        const nextPh = Number(
          Math.max(5.0, Math.min(7.5, base.ph + (Math.random() * 0.02 - 0.01))).toFixed(2)
        );
        const nextTemp = Number((base.temp_air + (Math.random() * 0.2 - 0.1)).toFixed(1));
        return {
          ...base,
          ec: nextEc,
          ph: nextPh,
          temp_air: nextTemp,
          co2: Math.round(base.co2 + (Math.random() * 14 - 7)),
          vwc: Number(Math.max(0, Math.min(95, base.vwc + (Math.random() * 0.4 - 0.2))).toFixed(1)),
          rootzone_pore_ec: Number((nextEc + 0.25).toFixed(2)),
        };
      });
    }, 2400);
    return () => clearInterval(interval);
  }, [connectionMode, baseControllerMetrics]);

  useEffect(() => {
    const timer = setInterval(() => {
      setActuators((prev) => {
        let changed = false;
        const next: Record<string, ActuatorState> = {};
        for (const [k, st] of Object.entries(prev)) {
          if (st.status === 'ACTIVE' && st.remaining_seconds > 1) {
            changed = true;
            next[k] = { status: 'ACTIVE', remaining_seconds: st.remaining_seconds - 1 };
          } else if (st.status === 'ACTIVE' && st.remaining_seconds <= 1) {
            changed = true;
            next[k] = { status: 'IDLE', remaining_seconds: 0 };
          } else {
            next[k] = st;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const configureConnection = async (
    rawEndpoint: string,
    token: string,
    rawCloudEndpoint = '',
    expectedGatewayId?: string
  ) => {
    const res = await connectWithConfig(rawEndpoint, token, rawCloudEndpoint, expectedGatewayId);
    if (res.ok) await saveSecureConfig(rawEndpoint.trim(), token.trim(), rawCloudEndpoint.trim());
    return res;
  };

  const resetToDemoMode = async () => {
    await clearSecureConfig();
    await connectWithConfig('', '', '');
  };

  const triggerActuatorPulse = async (
    actuatorId: ActuatorId,
    requestedSeconds: number
  ): Promise<boolean> => {
    if (!isAllowedActuator(actuatorId) || isControllerThresholdLocked) return false;
    const safeSeconds = clampDurationSeconds(requestedSeconds);

    if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) {
      setActuators((prev) => ({
        ...prev,
        [actuatorId]: { status: 'ACTIVE', remaining_seconds: safeSeconds },
      }));
      return true;
    }

    const now = Date.now();
    const payload = {
      command_id: generateCommandUuid(),
      farm_id: selectedFarm.id,
      zone_id: selectedFacility?.zone || selectedFacility?.id || 'zone-1',
      controller_serial: selectedController?.serial || 'UNASSIGNED',
      intelli_link_id: selectedController?.intelliLinkId || activeGateway?.id || 'IL-PI-01',
      actuator_id: actuatorId,
      action: 'RUN_TIMED',
      duration_sec: safeSeconds,
      issued_by: operatorProfile.email || 'autogrow-mobile-operator',
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + 10000).toISOString(),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
      const res = await fetch(`${validatedHttpRef.current}/api/commands`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res.ok) {
        setActuators((prev) => ({
          ...prev,
          [actuatorId]: { status: 'ACTIVE', remaining_seconds: safeSeconds },
        }));
      }
      return res.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const acknowledgeAlarm = async (alarmId: string) => {
    const target = activeAlarms.find((a) => a.alarm_id === alarmId);
    setActiveAlarms((prev) => prev.filter((a) => a.alarm_id !== alarmId));
    if (target) {
      setHistoricalAlarms((prev) => [
        {
          id: `hist-${Date.now()}`,
          severity: target.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
          timeframe: '24H',
          timestamp: 'Just now',
          farmName: target.farm_name || selectedFarm.name,
          facilityName: selectedFacility?.name || selectedFarm.name,
          controllerSerial: target.controller_serial || selectedController?.serial || 'UNASSIGNED',
          reason: target.message,
          duration: 'Active until ack',
          resolution: 'ACKNOWLEDGED',
        },
        ...prev,
      ]);
    }
    if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const headers: Record<string, string> = {};
      if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
      await fetch(`${validatedHttpRef.current}/api/alarms/${encodeURIComponent(alarmId)}/ack`, {
        method: 'POST',
        headers,
        signal: controller.signal,
      });
    } catch {
      // alarm already acknowledged optimistically
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const toggleSiteTask = useCallback((taskId: string) => {
    setSiteTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
            ...t,
            completed: !t.completed,
            dueLabel: !t.completed ? 'Completed just now' : 'Pending verification',
          }
          : t
      )
    );
  }, []);

  const addSiteTask = useCallback(
    (
      farmId: string,
      facilityId: string,
      title: string,
      category: SiteTask['category'],
      controllerSerial?: string
    ): { ok: true } | { ok: false; error: string } => {
      const clean = title.trim();
      if (clean.length < 3) return { ok: false, error: 'Task title must be at least 3 chars.' };
      setSiteTasks((prev) => [
        {
          id: `task-${Date.now()}`,
          farmId,
          facilityId,
          controllerSerial,
          title: clean,
          category,
          dueLabel: 'Scheduled · Today',
          completed: false,
        },
        ...prev,
      ]);
      return { ok: true };
    },
    []
  );

  const farmGateways = gateways.filter(
    (g) =>
      g.farmId === selectedFarm?.id ||
      selectedFarm?.facilities.some((fc) =>
        fc.controllers.some(
          (c) => (c.intelliLinkId || '').toLowerCase() === (g.id || '').toLowerCase()
        )
      )
  );

  const activeGateway =
    (selectedFacility
      ? gateways.find((g) => g.facilityIds?.includes(selectedFacility.id))
      : undefined) ||
    (selectedController
      ? gateways.find(
        (g) =>
          (g.id || '').toLowerCase() === (selectedController.intelliLinkId || '').toLowerCase()
      )
      : undefined) ||
    (selectedFacility?.controllers[0]
      ? gateways.find(
        (g) =>
          (g.id || '').toLowerCase() ===
          (selectedFacility.controllers[0].intelliLinkId || '').toLowerCase()
      )
      : undefined) ||
    farmGateways[0] ||
    gateways[0];

  const rescanGateway = useCallback(
    async (
      intelliLinkId: string
    ): Promise<{ ok: boolean; message: string; devices?: string[] }> => {
      const now = new Date();
      const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

      if (connectionMode !== 'DEMO_SAFE' && validatedHttpRef.current) {
        try {
          const headers: Record<string, string> = {};
          if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
          const gwQ =
            routeMode === 'CLOUD_RELAY' && intelliLinkId
              ? `?gatewayId=${encodeURIComponent(intelliLinkId)}`
              : '';
          const res = await fetch(`${validatedHttpRef.current}/api/gateway/scan${gwQ}`, {
            method: 'POST',
            headers,
          });
          if (res.ok) {
            const data = await res.json();
            const devList: string[] = Array.isArray(data.devices)
              ? data.devices.map((d: unknown) =>
                typeof d === 'string'
                  ? d
                  : `${(d as { port?: string; serial?: string; model?: string })?.port || 'USB'} · ${(d as { model?: string })?.model || 'Controller'} (${(d as { serial?: string })?.serial || 'Detected'})`
              )
              : [];
            const count = devList.length;
            const msg =
              count > 0
                ? `USB Scan on ${data.gateway_id || intelliLinkId}: ${count} controller(s) detected`
                : `USB Scan on ${data.gateway_id || intelliLinkId}: 0 physical controllers attached`;
            setGatewayLogs((prev) => [
              { id: `log-${Date.now()}`, intelliLinkId, timestamp: ts, level: 'OK', message: msg },
              ...prev,
            ]);
            return { ok: true, message: msg, devices: devList };
          }
        } catch {
          const errMsg = `Scan failed: Gateway unreachable at ${validatedHttpRef.current}`;
          setGatewayLogs((prev) => [
            { id: `log-${Date.now()}`, intelliLinkId, timestamp: ts, level: 'WARN', message: errMsg },
            ...prev,
          ]);
          return { ok: false, message: errMsg };
        }
      }

      const scanMsg = `USB / RS-485 bus scan completed on ${intelliLinkId}`;
      setGatewayLogs((prev) => [
        { id: `log-${Date.now()}`, intelliLinkId, timestamp: ts, level: 'OK', message: scanMsg },
        ...prev,
      ]);
      return { ok: true, message: scanMsg, devices: [] };
    },
    [connectionMode, routeMode]
  );

  const sendGatewayPing = useCallback(
    async (message = 'Ping from Expo Mobile App'): Promise<boolean> => {
      if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) return false;
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
        const gwId = activeGateway?.id;
        const gwQ =
          routeMode === 'CLOUD_RELAY' && gwId
            ? `?gatewayId=${encodeURIComponent(gwId)}`
            : '';
        const res = await fetch(`${validatedHttpRef.current}/api/proto/ping${gwQ}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            source: operatorProfile.email || 'mobile-app',
            message,
          }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [connectionMode, routeMode, operatorProfile.email, activeGateway?.id]
  );

  const applyRecipeToFacility = useCallback(
    (farmId: string, facilityId: string, recipe: CropRecipe) => {
      setFarms((prev) =>
        prev.map((f) => {
          if (f.id !== farmId) return f;
          return {
            ...f,
            facilities: f.facilities.map((fac) => {
              if (fac.id !== facilityId) return fac;
              return {
                ...fac,
                metrics: {
                  ...fac.metrics,
                  targetEc: recipe.targetEc,
                  targetPh: recipe.targetPh,
                },
              };
            }),
          };
        })
      );
      if (connectionMode !== 'DEMO_SAFE' && validatedHttpRef.current) {
        void postGatewayJson('/api/yield/apply-recipe', {
          crop_name: recipe.crop,
          target_ec: recipe.targetEc,
          target_ph: recipe.targetPh,
          target_vpd: recipe.targetVpd,
        });
      }
    },
    [connectionMode, postGatewayJson]
  );

  const applyWinningBatchRecipe = useCallback(
    (farmId: string, facilityId: string, batch: YieldBatchRecord) => {
      applyRecipeToFacility(farmId, facilityId, {
        id: `win-${batch.id}`,
        crop: batch.crop,
        stage: 'Peak',
        targetEc: batch.targetEc ?? batch.avgEc ?? 2.4,
        targetPh: batch.targetPh ?? batch.avgPh ?? 5.8,
        targetVpd: batch.avgVpd ?? 1.15,
        historicalDensity: batch.yieldDensity,
        note: `Winning recipe from ${batch.batchCode}`,
      });
    },
    [applyRecipeToFacility]
  );

  const refreshTelemetryHistory = useCallback(async () => {
    if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) return;
    try {
      const gwId = activeGateway?.id;
      const gwQ = routeMode === 'CLOUD_RELAY' && gwId ? `&gatewayId=${encodeURIComponent(gwId)}` : '';
      const res = await fetch(`${validatedHttpRef.current}/api/telemetry/history?metric=all&limit=40${gwQ}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.series) setTelemetryHistory(json.series);
      }
    } catch {
      // ignore history refresh failure
    }
  }, [connectionMode, routeMode, activeGateway?.id]);

  const toggleTestTelemetry = useCallback(
    async (opts: { enabled?: boolean; clearTestData?: boolean }): Promise<{
      ok: boolean;
      testGeneratorEnabled?: boolean;
      testRowCount?: number;
      error?: string;
    }> => {
      if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) {
        return { ok: false, error: 'Connect to an IntelliLink Pi gateway first.' };
      }
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
        const gwId = activeGateway?.id;
        const gwQ = routeMode === 'CLOUD_RELAY' && gwId ? `?gatewayId=${encodeURIComponent(gwId)}` : '';
        const res = await fetch(`${validatedHttpRef.current}/api/proto/test-telemetry${gwQ}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ...(typeof opts.enabled === 'boolean' ? { enabled: opts.enabled } : {}),
            clear_test_data: Boolean(opts.clearTestData),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          return { ok: false, error: json?.error || `HTTP ${res.status}` };
        }
        await refreshTelemetryHistory();
        return {
          ok: true,
          testGeneratorEnabled: Boolean(json?.test_generator_enabled),
          testRowCount: typeof json?.test_row_count === 'number' ? json.test_row_count : undefined,
        };
      } catch {
        return { ok: false, error: 'Pi gateway unreachable while updating test telemetry.' };
      }
    },
    [connectionMode, routeMode, activeGateway?.id, refreshTelemetryHistory]
  );

  const scanWifiNetworks = useCallback(async (): Promise<{
    ok: boolean;
    networks: Array<{ ssid: string; signal_dbm?: number | null; encrypted?: boolean }>;
    error?: string;
  }> => {
    if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) {
      return { ok: false, networks: [], error: 'Connect directly to the Pi over local LAN/AP to scan Wi-Fi.' };
    }
    try {
      const res = await fetch(`${validatedHttpRef.current}/api/wifi/scan`);
      if (!res.ok) return { ok: false, networks: [], error: `Wi-Fi scan HTTP ${res.status}` };
      const json = await res.json();
      return { ok: true, networks: Array.isArray(json?.networks) ? json.networks : [] };
    } catch {
      return { ok: false, networks: [], error: 'Pi unreachable during Wi-Fi scan.' };
    }
  }, [connectionMode]);

  const configureWifi = useCallback(
    async (ssid: string, password: string): Promise<{ ok: boolean; message?: string; error?: string }> => {
      if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) {
        return { ok: false, error: 'Connect directly to the Pi over local LAN/AP to set farm Wi-Fi.' };
      }
      try {
        const res = await fetch(`${validatedHttpRef.current}/api/wifi/configure`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ssid, password }),
        });
        const json = await res.json();
        if (!res.ok) return { ok: false, error: json?.error || `HTTP ${res.status}` };
        return { ok: true, message: json?.message || `Saved Wi-Fi ${ssid}` };
      } catch {
        return { ok: false, error: 'Pi unreachable while saving Wi-Fi settings.' };
      }
    },
    [connectionMode]
  );

  const updateLicense = useCallback(
    async (patch: Partial<GatewayLicenseInfo>): Promise<{ ok: boolean; license?: GatewayLicenseInfo; error?: string }> => {
      if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) {
        return { ok: false, error: 'Connect to a Pi Gateway first.' };
      }
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (bearerRef.current) headers.Authorization = `Bearer ${bearerRef.current}`;
        const gwId = activeGateway?.id;
        const gwQ = routeMode === 'CLOUD_RELAY' && gwId ? `?gatewayId=${encodeURIComponent(gwId)}` : '';
        const res = await fetch(`${validatedHttpRef.current}/api/license${gwQ}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(patch),
        });
        const json = await res.json();
        if (!res.ok) return { ok: false, error: json?.error || `HTTP ${res.status}` };
        return { ok: true, license: json?.license };
      } catch {
        return { ok: false, error: 'Pi unreachable while saving license/upgrade status.' };
      }
    },
    [connectionMode, routeMode, activeGateway?.id]
  );

  return {
    farms,
    gateways,
    yieldBatches,
    cropCycles,
    knownFarmCrops,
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
    addFacilityCrop,
    renameFacility,
    deleteFacility,
    linkControllerToFacility,
    renameController,
    deleteController,
    addGateway,
    claimGateway,
    renameGateway,
    deleteGateway,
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
    refreshTelemetryHistory,
    triggerActuatorPulse,
    acknowledgeAlarm,
  };
}
