export type ScreenTab =
  | 'trends'
  | 'yield'
  | 'yield_crop'
  | 'farms'
  | 'alarms'
  | 'profile'
  | 'facilities'
  | 'controllers'
  | 'controller_detail'
  | 'add_farm'
  | 'link_controller';

export type StandardTimeFilter = '24H' | '7D' | '30D' | '90D' | '12M';

export type ActuatorId =
  | 'pump-nutrient-a'
  | 'pump-nutrient-b'
  | 'pump-acid'
  | 'valve-irrigation-1';

export type DosingMode = 'Auto' | 'Manual' | 'Off';

export type ConnectionMode = 'DEMO_SAFE' | 'CONNECTED' | 'CONNECTING' | 'OFFLINE';

export type GatewayRouteMode = 'DIRECT_LAN' | 'CLOUD_RELAY' | 'DEMO_SAFE';

export interface GatewayLicenseInfo {
  gateway_id?: string;
  client_org: string;
  plan_tier: string;
  contract_status: string;
  max_controllers: number;
  approved_version: string;
  updated_at?: string;
}

export interface TelemetryHistoryPoint {
  metric: string;
  value: number;
  unit?: string;
  source: string;
  recorded_at: string;
}

export interface GatewayRuntimeStatus {
  gatewayId: string;
  hardwareUid: string;
  cpuTempC: number | null;
  memFreeMb: number | null;
  uptimeSeconds: number;
  osUptimeSeconds: number | null;
  controllerAttached: boolean;
  usbDevices: Array<{ port: string; model: string; serial: string; status: string }>;
  lastUsbScanAt?: string;
  dataSource?: string;
  testGeneratorEnabled?: boolean;
  testRowCount?: number;
  liveRowCount?: number;
  maxTestRows?: number;
  license?: GatewayLicenseInfo | null;
  connectedWsClients: number;
  scadaClients: number;
  mobileClients: number;
  lastPing?: { id: string; source: string; message: string; timestamp: string } | null;
  lastCommand?: {
    command_id: string;
    actuator_id: string;
    action: string;
    duration_sec: number;
    issued_by: string;
    executed_at: string;
  } | null;
  relayMode?: boolean;
}

export type FacilityType =
  | 'greenhouse'
  | 'polyhouse'
  | 'beds'
  | 'silos'
  | 'water_tank'
  | 'headhouse'
  | 'controller_station';

export const isGrowFacilityType = (type: FacilityType): boolean =>
  type === 'greenhouse' || type === 'polyhouse' || type === 'beds';

export type ControllerModel =
  | 'IntelliDose Controller'
  | 'MultiGrow MGC-Pro 16-Ch'
  | 'Autogrow EC Mini'
  | 'IntelliClimate Pro';

export type SensorType = 'ec' | 'ph' | 'vpd' | 'vwc' | 'temp' | 'co2' | 'par';

export interface AttachedSensor {
  id: string;
  name: string;
  type: SensorType;
  value: number;
  unit: string;
  pin: string;
  status: 'NORMAL' | 'ALERT' | 'CALIBRATING';
}

export interface ControllerSettings {
  dosingPattern: 'Sequential' | 'Proportional';
  doseIntervalSec: number;
  ecLowLimit: number;
  ecHighLimit: number;
  phLowLimit: number;
  phHighLimit: number;
  tempHighLimit: number;
  autoLockoutOnAlarm: boolean;
  pushAlertsEnabled: boolean;
  dayStart: string;
  dayStop: string;
  nightEcTarget: number;
  freshWaterDilution: boolean;
  irrigationMode: 'Single' | 'Sequential' | 'Independent';
  irrigationStations: number;
  irrigationDurationSec: number;
  irrigationIntervalMin: number;
  daytimeIrrigationOnly: boolean;
  buzzerMuted: boolean;
}

export interface AttachedController {
  id: string;
  label?: string;
  crop?: string;
  crops?: string[];
  model: ControllerModel;
  serial: string;
  intelliLinkId: string;
  usbPort: string;
  firmware: string;
  wifiSSID: string;
  rssi: number;
  ipAddress: string;
  status: 'ONLINE' | 'DOSING' | 'ATTENTION';
  doseCountHour: number;
  doseCountTotal: number;
  linkMode: 'DEMO_SAFE' | 'EDGE_TLS';
  alarmConfigured?: boolean;
  areaSqM?: number;
  settings: ControllerSettings;
  sensors: AttachedSensor[];
}

export interface IntelliLinkGateway {
  id: string;
  name: string;
  farmId: string;
  hardware: string;
  firmware: string;
  uplink: 'Ethernet LAN' | 'Wi-Fi 2.4 GHz';
  ipAddress: string;
  status: 'ONLINE' | 'OFFLINE';
  hardwareUid?: string;
  mdnsHost?: string;
  lanUrl?: string;
  cloudUrl?: string;
  wifiSsid?: string;
  wifiRssiDbm?: number | null;
  setupApSsid?: string;
  facilityIds?: string[];
  lastDiscoveredAt?: string;
}

export interface CloudDiscoveredGateway {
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
}

export interface CropCycleSummary {
  days_elapsed: number;
  sample_count?: number;
  avg_ec: number;
  avg_ph: number;
  avg_vpd: number;
  avg_vwc: number;
  avg_temp_air: number;
  in_target_pct: number;
  dose_a_count: number;
  dose_b_count: number;
  dose_acid_count: number;
  total_doses: number;
  target_ec: number;
  target_ph: number;
}

export interface CropCycleRecord {
  cycle_id: string;
  farm_id: string;
  facility_id: string;
  facility_name: string;
  controller_serial: string;
  climate_serial?: string;
  shared_with?: string;
  crop_key: string;
  crop_name: string;
  area_sqm: number;
  target_ec: number;
  target_ph: number;
  started_at: string;
  status: 'ACTIVE' | 'HARVESTED';
  summary?: CropCycleSummary;
}

export interface YieldBatchRecord {
  id: string;
  batchCode: string;
  cycleId?: string;
  farmId: string;
  facilityId?: string;
  facilityName: string;
  controllerSerial?: string;
  climateSerial?: string;
  sharedClimateWith?: string;
  sharedDosingWith?: string;
  cropKey?: string;
  crop: string;
  startedAt?: string;
  harvestDate: string;
  totalKg: number;
  gradeAKg?: number;
  areaSqM: number;
  cycleDays: number;
  yieldDensity: number;
  dailyRateKg?: number;
  gradeAPercent: number;
  avgBrix: number;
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
  dosesPerKg?: number;
  envSummary?: string;
  notes?: string;
}

export interface OperatorProfile {
  fullName: string;
  email: string;
  organization: string;
  role: string;
  tempUnit: '°C' | '°F';
  ecUnit: 'mS/cm' | 'ppm (500)' | 'ppm (700)';
  pushNotifications: boolean;
}

export interface FacilityMetrics {
  ec: number;
  targetEc: number;
  ph: number;
  targetPh: number;
  vpd: number;
  vwc: number;
  waterTemp: number;
}

export interface FacilityNode {
  id: string;
  name: string;
  type: FacilityType;
  zone: string;
  crop: string;
  crops?: string[];
  areaSqM?: number;
  tileX?: number;
  tileY?: number;
  wTiles?: number;
  hTiles?: number;
  metrics: FacilityMetrics;
  controllers: AttachedController[];
}

export interface FarmEstate {
  id: string;
  name: string;
  location: string;
  tag: string;
  crop: string;
  visualKind: 'glasshouse' | 'polybay';
  isActive: boolean;
  gridCols?: number;
  gridRows?: number;
  facilities: FacilityNode[];
}

export interface ActuatorState {
  status: 'IDLE' | 'ACTIVE' | 'LOCKOUT';
  remaining_seconds: number;
}

export interface AlarmEvent {
  alarm_id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  code: string;
  message: string;
  triggered_at: string;
  farm_name?: string;
  controller_serial?: string;
}

export interface TelemetryMetrics {
  ec: number;
  ph: number;
  vpd: number;
  temp_air: number;
  temp_water: number;
  co2: number;
  vwc: number;
  rootzone_pore_ec: number;
}

export interface ZoneSetpoint {
  zone_id: string;
  target_ec: number;
  target_ph: number;
}

export interface SiteTask {
  id: string;
  farmId: string;
  facilityId: string;
  controllerSerial?: string;
  title: string;
  category: 'Calibration' | 'Refill' | 'Filter' | 'Inspection';
  dueLabel: string;
  completed: boolean;
}

export interface GatewayLogEntry {
  id: string;
  intelliLinkId: string;
  timestamp: string;
  level: 'OK' | 'WARN' | 'ERROR';
  message: string;
}

export interface CropRecipe {
  id: string;
  crop: string;
  stage: 'Seedling' | 'Veg' | 'Bloom' | 'Peak';
  targetEc: number;
  targetPh: number;
  targetVpd: number;
  historicalDensity: number;
  note: string;
}

export interface HistoricalAlarmRecord {
  id: string;
  severity: 'WARNING' | 'CRITICAL';
  timeframe: '24H' | '7D';
  timestamp: string;
  farmName: string;
  facilityName: string;
  controllerSerial: string;
  reason: string;
  duration: string;
  resolution: 'AUTO-CLEARED' | 'ACKNOWLEDGED' | 'LOCKOUT';
}
