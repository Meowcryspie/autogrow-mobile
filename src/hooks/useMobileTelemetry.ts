import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type {
  ActuatorId,
  ActuatorState,
  AlarmEvent,
  AttachedController,
  ConnectionMode,
  ControllerModel,
  ControllerSettings,
  FacilityNode,
  FacilityType,
  FarmEstate,
  IntelliLinkGateway,
  SensorType,
  TelemetryMetrics,
  ZoneSetpoint,
} from '../types/telemetry';
import {
  buildAutoDiscoveredSensors,
  DEFAULT_CONTROLLER_SETTINGS,
  INITIAL_FARMS_DATA,
  INTELLILINK_GATEWAYS,
  YIELD_BATCHES,
} from '../data/farmsSeed';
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
  crop: string;
  template: 'starter' | 'minimal';
  starterFacilityName?: string;
}

export interface AddFacilityInput {
  name: string;
  type: FacilityType;
  crop: string;
  zone?: string;
}

export interface LinkControllerInput {
  farmId: string;
  facilityId: string;
  model: ControllerModel;
  serial: string;
  intelliLinkId: string;
  usbPort: string;
}

function deriveControllerMetrics(
  facility: FacilityNode,
  controller: AttachedController
): TelemetryMetrics {
  const findVal = (type: SensorType, fallback: number) => {
    const match = controller.sensors.find((s) => s.type === type);
    return match ? match.value : fallback;
  };
  const ec = findVal('ec', facility.metrics.ec || 1.85);
  return {
    ec,
    ph: findVal('ph', facility.metrics.ph || 5.85),
    vpd: findVal('vpd', facility.metrics.vpd || 1.15),
    temp_air: controller.model === 'IntelliClimate Pro' ? 23.1 : 22.4,
    temp_water: findVal('temp', facility.metrics.waterTemp || 20.8),
    co2: findVal('co2', 780),
    vwc: findVal('vwc', facility.metrics.vwc || 64.5),
    rootzone_pore_ec: Number((ec + 0.25).toFixed(2)),
  };
}

export function useMobileTelemetry() {
  const [farms, setFarms] = useState<FarmEstate[]>(INITIAL_FARMS_DATA);
  const [gateways, setGateways] = useState<IntelliLinkGateway[]>(INTELLILINK_GATEWAYS);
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

  const selectedFacility = useMemo(
    () =>
      selectedFarm.facilities.find((fac) => fac.id === selectedFacilityId) ||
      selectedFarm.facilities[0],
    [selectedFarm, selectedFacilityId]
  );

  const selectedController = useMemo(
    () =>
      selectedFacility.controllers.find((c) => c.id === selectedControllerId) ||
      selectedFacility.controllers[0],
    [selectedFacility, selectedControllerId]
  );

  const [metricsOverride, setMetricsOverride] = useState<TelemetryMetrics | null>(null);
  const [actuators, setActuators] = useState<Record<string, ActuatorState>>({});
  const [activeAlarms, setActiveAlarms] = useState<AlarmEvent[]>([]);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('DEMO_SAFE');
  const [endpointUrl, setEndpointUrl] = useState<string>('');
  const [hasToken, setHasToken] = useState<boolean>(false);

  const baseControllerMetrics = useMemo(
    () => deriveControllerMetrics(selectedFacility, selectedController),
    [selectedFacility, selectedController]
  );

  useEffect(() => {
    setMetricsOverride(null);
  }, [selectedController.id, selectedFacility.id, selectedFarm.id]);

  const metrics = metricsOverride || baseControllerMetrics;

  // Bluelab safety rule: automatic dosing lockout when readings exceed High/Low thresholds or ATTENTION state
  const isControllerThresholdLocked = useMemo(() => {
    const s = selectedController.settings || DEFAULT_CONTROLLER_SETTINGS;
    if (selectedController.status === 'ATTENTION') return true;
    const ecBreach =
      metrics.ec > 0 && (metrics.ec < s.ecLowLimit || metrics.ec > s.ecHighLimit);
    const phBreach = metrics.ph < s.phLowLimit || metrics.ph > s.phHighLimit;
    return ecBreach || phBreach;
  }, [selectedController, metrics.ec, metrics.ph]);

  // Derived attention items across all farms/facilities/controllers
  const attentionCount = useMemo(
    () =>
      farms.reduce(
        (sum, f) =>
          sum +
          f.facilities.reduce(
            (fs, fac) =>
              fs + fac.controllers.filter((c) => c.status === 'ATTENTION').length,
            0
          ),
        0
      ),
    [farms]
  );

  const setpoint: ZoneSetpoint = useMemo(
    () => ({
      zone_id: selectedFacility.zone || selectedFacility.id,
      target_ec: selectedFacility.metrics.targetEc || 1.8,
      target_ph: selectedFacility.metrics.targetPh || 5.8,
    }),
    [selectedFacility]
  );

  const wsRef = useRef<WebSocket | null>(null);
  const bearerRef = useRef<string>('');
  const validatedHttpRef = useRef<string>('');

  const stopWs = () => {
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
        if (firstFac.controllers[0]) {
          setSelectedControllerId(firstFac.controllers[0].id);
        }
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

  const addFarm = useCallback(
    (input: AddFarmInput): { ok: true; farmId: string } | { ok: false; error: string } => {
      const cleanName = input.name.trim();
      const cleanLocation = input.location.trim();
      const cleanCrop = input.crop.trim();

      if (cleanName.length < 3) {
        return { ok: false, error: 'Enter a Farm / Place name (at least 3 characters).' };
      }
      if (!cleanLocation) {
        return { ok: false, error: 'Enter the Farm location or address.' };
      }
      if (!cleanCrop) {
        return { ok: false, error: 'Enter the primary crop or growing zone focus.' };
      }
      if (farms.some((f) => f.name.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: 'A farm with this name already exists.' };
      }

      const idSuffix = Date.now().toString().slice(-4);
      const facilityName = input.starterFacilityName?.trim() || 'Venlo Bay 01 · Main Facility';
      const baseSlug = cleanName.split(' ')[0].replace(/[^A-Za-z0-9]/g, '') || 'Autogrow';
      const ctrlSerial = `ID-${idSuffix}-NZ`;
      const gwId = `IL-PI-${idSuffix}`;

      const starterFac: FacilityNode = {
        id: `fac-${idSuffix}-1`,
        name: facilityName,
        type: input.template === 'starter' ? 'greenhouse' : 'headhouse',
        zone: 'Zone 01',
        crop: cleanCrop,
        metrics: {
          ec: 1.9,
          targetEc: 1.9,
          ph: 5.85,
          targetPh: 5.85,
          vpd: 1.05,
          vwc: 65.0,
          waterTemp: 20.4,
        },
        controllers: [
          {
            id: ctrlSerial,
            model:
              input.template === 'starter' ? 'IntelliDose Controller' : 'Autogrow EC Mini',
            serial: ctrlSerial,
            intelliLinkId: gwId,
            usbPort: 'USB-1',
            firmware: 'v5.0-Rev3',
            wifiSSID: `${baseSlug}_SCADA`,
            rssi: -48,
            ipAddress: '192.168.50.21',
            status: 'ONLINE',
            doseCountHour: 14,
            doseCountTotal: 80,
            linkMode: 'DEMO_SAFE',
            settings: { ...DEFAULT_CONTROLLER_SETTINGS },
            sensors: buildAutoDiscoveredSensors(
              ctrlSerial,
              input.template === 'starter' ? 'IntelliDose Controller' : 'Autogrow EC Mini',
              1.9,
              5.85,
              1.05,
              65.0,
              20.4
            ),
          },
        ],
      };

      const newFarm: FarmEstate = {
        id: `farm-${idSuffix}`,
        name: cleanName,
        location: cleanLocation,
        tag: 'Field SCADA Estate',
        crop: cleanCrop,
        visualKind: 'glasshouse',
        isActive: true,
        facilities: [starterFac],
      };

      const newGw: IntelliLinkGateway = {
        id: gwId,
        name: `IntelliLink Pi (${cleanName.split(' ')[0]})`,
        farmId: newFarm.id,
        hardware: 'Raspberry Pi 4B · USB/Modbus Hub',
        firmware: 'EdgeOS v2.1.4',
        uplink: 'Ethernet LAN',
        ipAddress: '192.168.50.2',
        status: 'ONLINE',
      };

      setFarms((prev) => [newFarm, ...prev]);
      setGateways((prev) => [...prev, newGw]);
      setSelectedFarmId(newFarm.id);
      setSelectedFacilityId(starterFac.id);
      setSelectedControllerId(ctrlSerial);
      return { ok: true, farmId: newFarm.id };
    },
    [farms]
  );

  const addFacility = useCallback(
    (
      farmId: string,
      input: AddFacilityInput
    ): { ok: true; facilityId: string } | { ok: false; error: string } => {
      const cleanName = input.name.trim();
      const cleanCrop = input.crop.trim() || 'Hydroponic Greens';
      if (cleanName.length < 2) {
        return { ok: false, error: 'Enter a facility name (at least 2 characters).' };
      }

      const idSuffix = Date.now().toString().slice(-4);
      const ctrlSerial = `ID-${idSuffix}-MY`;
      const farmGw = gateways.find((g) => g.farmId === farmId) || gateways[0];
      const newFacility: FacilityNode = {
        id: `fac-${idSuffix}`,
        name: cleanName,
        type: input.type,
        zone: input.zone?.trim() || 'New Bay',
        crop: cleanCrop,
        metrics: {
          ec: 1.85,
          targetEc: 1.85,
          ph: 5.82,
          targetPh: 5.8,
          vpd: 1.1,
          vwc: 66.0,
          waterTemp: 20.5,
        },
        controllers: [
          {
            id: ctrlSerial,
            model: 'IntelliDose Controller',
            serial: ctrlSerial,
            intelliLinkId: farmGw.id,
            usbPort: 'USB-1',
            firmware: 'v5.0-Rev3',
            wifiSSID: 'Autogrow_Edge_WiFi',
            rssi: -50,
            ipAddress: '192.168.50.30',
            status: 'ONLINE',
            doseCountHour: 10,
            doseCountTotal: 40,
            linkMode: 'DEMO_SAFE',
            settings: { ...DEFAULT_CONTROLLER_SETTINGS },
            sensors: buildAutoDiscoveredSensors(
              ctrlSerial,
              'IntelliDose Controller',
              1.85,
              5.82,
              1.1,
              66.0,
              20.5
            ),
          },
        ],
      };

      setFarms((prev) =>
        prev.map((farm) =>
          farm.id === farmId ? { ...farm, facilities: [...farm.facilities, newFacility] } : farm
        )
      );
      setSelectedFarmId(farmId);
      setSelectedFacilityId(newFacility.id);
      setSelectedControllerId(ctrlSerial);
      return { ok: true, facilityId: newFacility.id };
    },
    [gateways]
  );

  // Scan / Pair physical controller via site IntelliLink (Raspberry Pi) into this Facility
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
      const existing = targetFac?.controllers.find(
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
              if (existing) {
                return {
                  ...fac,
                  controllers: fac.controllers.map((c) =>
                    c.id === existing.id
                      ? {
                          ...c,
                          model: input.model,
                          intelliLinkId: input.intelliLinkId,
                          usbPort: input.usbPort,
                          status: 'ONLINE',
                        }
                      : c
                  ),
                };
              }
              const newCtrl: AttachedController = {
                id: newId,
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
                settings: { ...DEFAULT_CONTROLLER_SETTINGS },
                sensors: buildAutoDiscoveredSensors(
                  newId,
                  input.model,
                  fac.metrics.ec || 2.0,
                  fac.metrics.ph || 5.8,
                  fac.metrics.vpd || 1.1,
                  fac.metrics.vwc || 66.0,
                  fac.metrics.waterTemp || 20.5
                ),
              };
              return { ...fac, controllers: [...fac.controllers, newCtrl] };
            }),
          };
        })
      );

      setSelectedFarmId(input.farmId);
      setSelectedFacilityId(input.facilityId);
      setSelectedControllerId(newId);
      return { ok: true, controllerId: newId };
    },
    [farms, connectionMode]
  );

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
                controllers: fac.controllers.map((ctrl) =>
                  ctrl.id === controllerId ? { ...ctrl, settings: nextSettings } : ctrl
                ),
              };
            }),
          };
        })
      );
    },
    []
  );

  // Connect either to secure live endpoint or safe simulated demo stream (from Profile tab)
  const connectWithConfig = useCallback((rawEndpoint: string, token: string) => {
    stopWs();
    bearerRef.current = token;
    setHasToken(Boolean(token));

    if (!rawEndpoint.trim()) {
      validatedHttpRef.current = '';
      setEndpointUrl('');
      setConnectionMode('DEMO_SAFE');
      return { ok: true as const };
    }

    const check = validateEdgeEndpoint(rawEndpoint);
    if (!check.valid || !check.httpBaseUrl || !check.wsUrl) {
      setConnectionMode('OFFLINE');
      return { ok: false as const, error: check.error || 'Invalid endpoint' };
    }

    validatedHttpRef.current = check.httpBaseUrl;
    setEndpointUrl(check.httpBaseUrl);
    setConnectionMode('CONNECTING');

    try {
      const ws = new WebSocket(check.wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionMode('CONNECTED');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data));
          if (data && data.type === 'TELEMETRY_TICK' && data.metrics) {
            setMetricsOverride((prev) => {
              const base = prev || {
                ec: 1.85,
                ph: 5.85,
                vpd: 1.15,
                temp_air: 22.4,
                temp_water: 21.4,
                co2: 780,
                vwc: 64.5,
                rootzone_pore_ec: 2.1,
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
                    : base.temp_water,
                co2: typeof data.metrics.co2 === 'number' ? data.metrics.co2 : base.co2,
                vwc: typeof data.metrics.vwc === 'number' ? data.metrics.vwc : base.vwc,
                rootzone_pore_ec:
                  typeof data.metrics.rootzone_pore_ec === 'number'
                    ? data.metrics.rootzone_pore_ec
                    : base.rootzone_pore_ec,
              };
            });
            if (data.actuators) setActuators(data.actuators);
            if (Array.isArray(data.active_alarms)) setActiveAlarms(data.active_alarms);
          }
        } catch {
          // ignore malformed telemetry frames
        }
      };

      ws.onerror = () => {
        setConnectionMode('OFFLINE');
      };

      ws.onclose = () => {
        setConnectionMode((curr) => (curr === 'DEMO_SAFE' ? 'DEMO_SAFE' : 'OFFLINE'));
      };

      return { ok: true as const };
    } catch {
      setConnectionMode('OFFLINE');
      return { ok: false as const, error: 'Unable to open WebSocket connection.' };
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await loadSecureConfig();
        if (!mounted) return;
        if (saved.endpoint) {
          connectWithConfig(saved.endpoint, saved.token);
        }
      } catch {
        // stay safely in DEMO_SAFE mode
      }
    })();
    return () => {
      mounted = false;
      stopWs();
    };
  }, [connectWithConfig]);

  // Safe simulation micro-drift for active controller readings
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

  // Bounded 1s countdown ticker for locally simulated actuator pulses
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

  const configureConnection = async (rawEndpoint: string, token: string) => {
    const res = connectWithConfig(rawEndpoint, token);
    if (res.ok) {
      await saveSecureConfig(rawEndpoint.trim(), token.trim());
    }
    return res;
  };

  const resetToDemoMode = async () => {
    await clearSecureConfig();
    connectWithConfig('', '');
  };

  const triggerActuatorPulse = async (
    actuatorId: ActuatorId,
    requestedSeconds: number
  ): Promise<boolean> => {
    if (!isAllowedActuator(actuatorId) || isControllerThresholdLocked) {
      return false;
    }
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
      zone_id: selectedFacility.zone || selectedFacility.id,
      controller_serial: selectedController.serial,
      intelli_link_id: selectedController.intelliLinkId,
      actuator_id: actuatorId,
      action: 'RUN_TIMED',
      duration_sec: safeSeconds,
      issued_by: 'autogrow-mobile-operator',
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + 10000).toISOString(),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (bearerRef.current) {
        headers.Authorization = `Bearer ${bearerRef.current}`;
      }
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
    setActiveAlarms((prev) => prev.filter((a) => a.alarm_id !== alarmId));
    if (connectionMode === 'DEMO_SAFE' || !validatedHttpRef.current) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const headers: Record<string, string> = {};
      if (bearerRef.current) {
        headers.Authorization = `Bearer ${bearerRef.current}`;
      }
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

  return {
    farms,
    gateways,
    yieldBatches: YIELD_BATCHES,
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
  };
}
