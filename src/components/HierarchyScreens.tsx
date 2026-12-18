import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cpu,
  HelpCircle,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Square,
  Trash2,
  Wifi,
} from 'lucide-react-native';
import { isGrowFacilityType } from '../types/telemetry';
import type {
  ConnectionMode,
  ControllerModel,
  FacilityNode,
  FacilityType,
  FarmEstate,
  GatewayLogEntry,
  GatewayRouteMode,
  GatewayRuntimeStatus,
  IntelliLinkGateway,
  SiteTask,
} from '../types/telemetry';
import type {
  AddFacilityInput,
  AddFarmInput,
  LinkControllerInput,
} from '../hooks/useMobileTelemetry';
import {
  CONTROLLER_MODELS,
  FACILITY_TYPE_LABELS,
} from '../data/farmsSeed';
import { buildGatewayQrPayload, parseControllerQrPayload, parseGatewayQrPayload } from '../utils/qrParser';
import { QrScannerModal } from './QrScannerModal';
import { FarmDesignSvg } from './graphics/NativeGraphics';
import { mobileStyles as styles } from '../styles/mobileStyles';

interface FarmsHomeViewProps {
  farms: FarmEstate[];
  attentionCount: number;
  connectionMode: ConnectionMode;
  routeMode: GatewayRouteMode;
  gatewayRuntime: GatewayRuntimeStatus | null;
  statusBadgeText: string;
  statusBadgeColor: string;
  statusBadgeBg: string;
  onScanGateway: () => Promise<{ ok: boolean; message: string }>;
  onSendPing: (msg?: string) => Promise<boolean>;
  onOpenFarm: (farmId: string) => void;
  onRenameFarm: (
    farmId: string,
    updates: { name: string; location: string; crop: string }
  ) => { ok: true } | { ok: false; error: string };
  onDeleteFarm: (farmId: string) => { ok: true } | { ok: false; error: string };
}

export const FarmsHomeView: React.FC<FarmsHomeViewProps> = ({
  farms,
  attentionCount,
  connectionMode,
  routeMode,
  gatewayRuntime,
  statusBadgeText,
  statusBadgeColor,
  statusBadgeBg,
  onScanGateway,
  onSendPing,
  onOpenFarm,
  onRenameFarm,
  onDeleteFarm,
}) => {
  const [showSiteGuide, setShowSiteGuide] = useState(false);
  const [gatewayFeedback, setGatewayFeedback] = useState<string | null>(null);
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
  const [draftCrop, setDraftCrop] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const startEdit = (farm: FarmEstate) => {
    setEditError(null);
    if (editingFarmId === farm.id) {
      setEditingFarmId(null);
      return;
    }
    setEditingFarmId(farm.id);
    setDraftName(farm.name);
    setDraftLocation(farm.location);
    setDraftCrop(farm.crop);
  };

  const saveEdit = (farmId: string) => {
    const res = onRenameFarm(farmId, {
      name: draftName,
      location: draftLocation,
      crop: draftCrop,
    });
    if (!res.ok) {
      setEditError(res.error);
      return;
    }
    setEditError(null);
    setEditingFarmId(null);
  };

  const handleRemove = (farmId: string) => {
    const res = onDeleteFarm(farmId);
    if (!res.ok) {
      setEditError(res.error);
      return;
    }
    setEditError(null);
    setEditingFarmId(null);
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1, minWidth: 150 }}>
          <Text style={styles.pageTitle}>My farms</Text>
          <View style={styles.liveSubtitleRow}>
            <View style={[styles.dotIndicator, { backgroundColor: '#15803D' }]} />
            <Text style={styles.liveSubtitle}>
              {connectionMode === 'DEMO_SAFE'
                ? 'Safe Demo Telemetry Active'
                : 'IntelliLink Live Telemetry'}
            </Text>
          </View>
        </View>

        <View style={[styles.rowGap8, { flexWrap: 'wrap' }]}>
          <TouchableOpacity
            onPress={() => setShowSiteGuide((v) => !v)}
            style={styles.crumbChip}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <HelpCircle size={12} color="#15803D" />
              <Text style={[styles.crumbChipText, { color: '#15803D' }]}>
                {showSiteGuide ? 'Hide Guide' : 'Guide'}
              </Text>
            </View>
          </TouchableOpacity>
          <View style={[styles.pillBadge, { backgroundColor: statusBadgeBg }]}>
            <Text style={[styles.pillBadgeText, { color: statusBadgeColor }]}>
              {statusBadgeText}
            </Text>
          </View>
        </View>
      </View>

      {showSiteGuide && (
        <View style={[styles.whiteCard, { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4', gap: 5 }]}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#14532D' }}>
            On-Site Quick Guide (Zero Farming Knowledge Needed)
          </Text>
          <Text style={{ fontSize: 11.5, color: '#166534' }}>
            1. Tap your Farm → Facility (Room) you are walking into.
          </Text>
          <Text style={{ fontSize: 11.5, color: '#166534' }}>
            2. Green = healthy. Amber ALERT = check that room or controller.
          </Text>
          <Text style={{ fontSize: 11.5, color: '#166534' }}>
            3. Inside a Controller: EC = Plant Food, pH = Water Acid Balance, VPD = Leaf Drink Rate.
          </Text>
          <Text style={{ fontSize: 11.5, color: '#166534' }}>
            4. Tap Controller Card for Raspberry Pi logs & tasks; tap Controls & Probes to adjust pumps.
          </Text>
        </View>
      )}

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Farms</Text>
          <Text style={styles.kpiValue}>{farms.length}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text
            style={[
              styles.kpiLabel,
              attentionCount > 0 && { color: '#B45309' },
            ]}
          >
            Attention Needed
          </Text>
          <Text
            style={[
              styles.kpiValue,
              attentionCount > 0 && { color: '#B45309' },
            ]}
          >
            {attentionCount}
          </Text>
        </View>
      </View>

      {connectionMode !== 'DEMO_SAFE' && (
        <View style={{ backgroundColor: '#0F172A', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#334155', gap: 6 }}>
          <View style={styles.rowBetweenCenter}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: connectionMode === 'OFFLINE' ? '#FCA5A5' : '#34D399' }}>
              {connectionMode === 'OFFLINE'
                ? 'PI GATEWAY OFFLINE'
                : routeMode === 'CLOUD_RELAY'
                  ? 'CLOUD SERVER · CONNECTED'
                  : 'ON-SITE DIRECT · PI ONLINE'}
            </Text>
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#CBD5E1' }}>
              {gatewayRuntime ? `SCADA (${gatewayRuntime.scadaClients}) · Mobile (${gatewayRuntime.mobileClients})` : 'Connecting...'}
            </Text>
          </View>
          {gatewayRuntime && (
            <>
              <Text style={{ fontSize: 11, color: '#E2E8F0' }}>
                {gatewayRuntime.gatewayId} · CPU {gatewayRuntime.cpuTempC ?? '--'}°C · RAM {gatewayRuntime.memFreeMb ?? '--'} MB
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: gatewayRuntime.controllerAttached ? '#34D399' : '#FBBF24' }}>
                {gatewayRuntime.controllerAttached
                  ? `USB Detected: ${gatewayRuntime.usbDevices.map((d) => d.port).join(', ')}`
                  : '0 USB Controllers Attached (-- Wait USB)'}
              </Text>
              {gatewayRuntime.lastCommand && (
                <Text style={{ fontSize: 10.5, color: '#34D399' }}>
                  Last Cmd: {gatewayRuntime.lastCommand.actuator_id} ({gatewayRuntime.lastCommand.duration_sec}s) by {gatewayRuntime.lastCommand.issued_by}
                </Text>
              )}
              {gatewayRuntime.lastPing && (
                <Text style={{ fontSize: 10.5, color: '#38BDF8' }}>
                  Last Ping: #{gatewayRuntime.lastPing.id}: {gatewayRuntime.lastPing.message} ({gatewayRuntime.lastPing.source})
                </Text>
              )}
            </>
          )}
          <View style={styles.actionPairRow}>
            <TouchableOpacity
              style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
              onPress={async () => {
                const res = await onScanGateway();
                setGatewayFeedback(res.message);
                setTimeout(() => setGatewayFeedback(null), 3000);
              }}
            >
              <Text style={[styles.crumbChipText, { color: '#15803D' }]}>Scan USB</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
              onPress={async () => {
                const ok = await onSendPing('Ping from Mobile Farms');
                setGatewayFeedback(ok ? 'Ping sent to Pi & SCADA.' : 'Pi unreachable.');
                setTimeout(() => setGatewayFeedback(null), 3000);
              }}
            >
              <Text style={[styles.crumbChipText, { color: '#0369A1' }]}>Ping Pi</Text>
            </TouchableOpacity>
          </View>
          {gatewayFeedback && (
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#34D399' }}>{gatewayFeedback}</Text>
          )}
        </View>
      )}

      {farms.map((farm) => {
        const isEditing = editingFarmId === farm.id;
        const ctrlCount = farm.facilities.reduce(
          (sum, fac) => sum + fac.controllers.length,
          0
        );
        const attnCtrlCount = farm.facilities.reduce(
          (sum, fac) =>
            sum +
            fac.controllers.filter((c) => c.status === 'ATTENTION' || c.alarmConfigured === false)
              .length,
          0
        );
        const hasAttention = attnCtrlCount > 0;
        const growingFacs = farm.facilities.filter((f) => f.metrics.ec > 0);
        const avgEc =
          growingFacs.length > 0
            ? (
                growingFacs.reduce((sum, f) => sum + f.metrics.ec, 0) /
                growingFacs.length
              ).toFixed(2)
            : '0.00';

        const blueprintFacilities = farm.facilities.map((fac) => ({
          id: fac.id,
          type: fac.type,
          tileX: fac.tileX,
          tileY: fac.tileY,
          wTiles: fac.wTiles,
          hTiles: fac.hTiles,
          hasAttention: fac.controllers.some(
            (c) => c.status === 'ATTENTION' || c.alarmConfigured === false
          ),
        }));

        return (
          <View key={farm.id} style={styles.farmCard}>
            {/* Unclickable fixed-size 2.5D Console Web isometric farm snapshot */}
            <View pointerEvents="none" style={styles.farmArtWrap}>
              <FarmDesignSvg
                facilities={blueprintFacilities}
                gridCols={farm.gridCols}
                gridRows={farm.gridRows}
              />
            </View>

            <TouchableOpacity
              onPress={() => onOpenFarm(farm.id)}
              activeOpacity={0.88}
              style={{ gap: 6 }}
            >
              <View style={styles.rowBetweenCenter}>
                <View
                  style={[
                    styles.pillBadge,
                    { backgroundColor: hasAttention ? '#FEF3C7' : '#DCFCE7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillBadgeText,
                      { color: hasAttention ? '#B45309' : '#15803D' },
                    ]}
                  >
                    {hasAttention ? `${attnCtrlCount} ATTENTION` : 'ALL ONLINE'}
                  </Text>
                </View>
                <Text style={styles.mutedSmall}>{farm.location}</Text>
              </View>

              <View style={styles.rowBetweenCenter}>
                <Text style={[styles.farmTitle, { flex: 1, minWidth: 0 }]}>{farm.name}</Text>
                <TouchableOpacity
                  onPress={() => startEdit(farm)}
                  style={styles.crumbChip}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Pencil size={11} color="#4B5563" />
                    <Text style={styles.crumbChipText}>
                      {isEditing ? 'Close' : 'Edit'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              <Text style={styles.mutedSmall}>{farm.crop}</Text>

              <View style={styles.farmCardFooter}>
                <Text style={styles.farmMeta}>
                  {farm.facilities.length}{' '}
                  {farm.facilities.length === 1 ? 'Facility' : 'Facilities'} · {ctrlCount} Ctrl · Avg EC{' '}
                  <Text style={styles.farmEcStrong}>{avgEc} mS</Text>
                </Text>
                <View style={styles.drillBadge}>
                  <Text style={styles.drillBadgeText}>Facilities</Text>
                  <ChevronRight size={12} color="#34D399" />
                </View>
              </View>
            </TouchableOpacity>

            {isEditing && (
              <View
                style={{
                  marginTop: 8,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: '#E5E7EB',
                  gap: 6,
                }}
              >
                <Text style={styles.inputLabel}>Rename Farm / Edit Details</Text>
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Farm Estate Name"
                  style={styles.textInput}
                />
                <TextInput
                  value={draftLocation}
                  onChangeText={setDraftLocation}
                  placeholder="Location"
                  style={styles.textInput}
                />
                <TextInput
                  value={draftCrop}
                  onChangeText={setDraftCrop}
                  placeholder="Primary Crop"
                  style={styles.textInput}
                />
                {editError && <Text style={styles.errorText}>{editError}</Text>}
                <View style={[styles.actionPairRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => saveEdit(farm.id)}
                  >
                    <Text style={styles.primaryDarkBtnText}>Save Rename</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
                    ]}
                    onPress={() => handleRemove(farm.id)}
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

interface FacilitiesListViewProps {
  farm: FarmEstate;
  showNewFacForm: boolean;
  onCloseNewFacForm: () => void;
  onOpenFacility: (facilityId: string) => void;
  onAddFacility: (
    farmId: string,
    input: AddFacilityInput
  ) => { ok: true; facilityId: string } | { ok: false; error: string };
  onRenameFacility: (
    farmId: string,
    facilityId: string,
    updates: { name: string; crop: string; zone: string; type?: FacilityType }
  ) => { ok: true } | { ok: false; error: string };
  onDeleteFacility: (
    farmId: string,
    facilityId: string
  ) => { ok: true } | { ok: false; error: string };
}

export const FacilitiesListView: React.FC<FacilitiesListViewProps> = ({
  farm,
  showNewFacForm,
  onCloseNewFacForm,
  onOpenFacility,
  onAddFacility,
  onRenameFacility,
  onDeleteFacility,
}) => {
  const [facName, setFacName] = useState('');
  const [facCrop, setFacCrop] = useState(farm.crop);
  const [facType, setFacType] = useState<FacilityType>('greenhouse');
  const [facErr, setFacErr] = useState<string | null>(null);

  const [editingFacId, setEditingFacId] = useState<string | null>(null);
  const [draftFacName, setDraftFacName] = useState('');
  const [draftFacCrop, setDraftFacCrop] = useState('');
  const [draftFacZone, setDraftFacZone] = useState('');
  const [editFacErr, setEditFacErr] = useState<string | null>(null);

  const totalControllers = farm.facilities.reduce(
    (sum, fac) => sum + fac.controllers.length,
    0
  );

  const handleCreateFacility = () => {
    setFacErr(null);
    const res = onAddFacility(farm.id, {
      name: facName,
      crop: facCrop,
      type: facType,
    });
    if (!res.ok) {
      setFacErr(res.error);
      return;
    }
    setFacName('');
    onCloseNewFacForm();
  };

  const startEditFac = (fac: FacilityNode) => {
    setEditFacErr(null);
    if (editingFacId === fac.id) {
      setEditingFacId(null);
      return;
    }
    setEditingFacId(fac.id);
    setDraftFacName(fac.name);
    setDraftFacCrop(
      fac.crops && fac.crops.length > 0 ? fac.crops.join(', ') : fac.crop
    );
    setDraftFacZone(fac.zone);
  };

  const saveEditFac = (facId: string) => {
    const res = onRenameFacility(farm.id, facId, {
      name: draftFacName,
      crop: draftFacCrop,
      zone: draftFacZone,
    });
    if (!res.ok) {
      setEditFacErr(res.error);
      return;
    }
    setEditFacErr(null);
    setEditingFacId(null);
  };

  const removeFac = (facId: string) => {
    const res = onDeleteFacility(farm.id, facId);
    if (!res.ok) {
      setEditFacErr(res.error);
      return;
    }
    setEditFacErr(null);
    setEditingFacId(null);
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <View style={styles.rowBetweenStart}>
          <Text style={[styles.sectionHeading, { flex: 1, minWidth: 150 }]}>{farm.name}</Text>
          <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
              FACILITIES
            </Text>
          </View>
        </View>
        <Text style={styles.mutedSmall}>
          {farm.location} · {farm.facilities.length}{' '}
          {farm.facilities.length === 1 ? 'Facility' : 'Facilities'} · {totalControllers}{' '}
          Controllers
        </Text>
      </View>

      {showNewFacForm && (
        <View style={styles.whiteCard}>
          <Text style={[styles.cardSubTitle, { color: '#111827' }]}>
            New Facility in {farm.name}
          </Text>
          <Text style={styles.inputLabel}>Facility Name *</Text>
          <TextInput
            value={facName}
            onChangeText={setFacName}
            placeholder="e.g. Venlo Bay 03 · Nursery Expansion"
            placeholderTextColor="#9CA3AF"
            style={styles.textInput}
          />
          <Text style={[styles.inputLabel, { marginTop: 8 }]}>Facility Type</Text>
          <View style={styles.presetRow}>
            {(['greenhouse', 'polyhouse', 'beds', 'silos'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.presetBtn, facType === t && styles.presetBtnActive]}
                onPress={() => setFacType(t)}
              >
                <Text
                  style={[
                    styles.presetText,
                    facType === t && styles.presetTextActive,
                  ]}
                >
                  {FACILITY_TYPE_LABELS[t].split(' ')[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={[styles.inputLabel, { marginTop: 8 }]}>
            Crop(s) / Usage (Comma-separated for multiple crops)
          </Text>
          <TextInput
            value={facCrop}
            onChangeText={setFacCrop}
            placeholder="e.g. Sweet Basil, Butter Lettuce"
            placeholderTextColor="#9CA3AF"
            style={styles.textInput}
          />
          {facErr && <Text style={styles.errorText}>{facErr}</Text>}
          <TouchableOpacity
            style={[styles.primaryDarkBtn, { marginTop: 10 }]}
            onPress={handleCreateFacility}
          >
            <Text style={styles.primaryDarkBtnText}>Save Facility</Text>
          </TouchableOpacity>
        </View>
      )}

      {farm.facilities.map((fac) => {
        const attnCountFac = fac.controllers.filter(
          (c) => c.status === 'ATTENTION' || c.alarmConfigured === false
        ).length;
        const gwCountFac = new Set(
          fac.controllers.map((c) => c.intelliLinkId).filter(Boolean)
        ).size;
        const facCropsLabel =
          fac.crops && fac.crops.length > 0 ? fac.crops.join(', ') : fac.crop;
        const hasAttention = attnCountFac > 0;
        const isEditing = editingFacId === fac.id;
        return (
          <View key={fac.id} style={styles.listCard}>
            <TouchableOpacity
              onPress={() => onOpenFacility(fac.id)}
              activeOpacity={0.85}
              style={{ gap: 6 }}
            >
              <View style={styles.rowBetweenCenter}>
                <View style={[styles.rowGap8, { flex: 1, minWidth: 130 }]}>
                  <View
                    style={[
                      styles.dotIndicator,
                      { backgroundColor: hasAttention ? '#D97706' : '#15803D' },
                    ]}
                  />
                  <Text style={[styles.farmTitle, { fontSize: 14.5, flex: 1, minWidth: 0 }]}>
                    {fac.name}
                  </Text>
                </View>
                <View style={styles.rowGap8}>
                  {hasAttention && (
                    <View style={[styles.pillBadge, { backgroundColor: '#FEF3C7' }]}>
                      <Text style={[styles.pillBadgeText, { color: '#B45309' }]}>
                        {attnCountFac} ATTENTION
                      </Text>
                    </View>
                  )}
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: hasAttention ? '#D97706' : '#15803D',
                    }}
                  >
                    {fac.metrics.ec.toFixed(2)} mS
                  </Text>
                </View>
              </View>

              <Text style={styles.mutedSmall}>
                {FACILITY_TYPE_LABELS[fac.type]} · {fac.zone} · {facCropsLabel}
              </Text>

              <View style={styles.farmCardFooter}>
                <TouchableOpacity
                  onPress={() => startEditFac(fac)}
                  style={styles.crumbChip}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Pencil size={10} color="#4B5563" />
                    <Text style={styles.crumbChipText}>
                      {isEditing ? 'Close' : 'Edit'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.drillBadge}>
                  <Text style={styles.drillBadgeText}>
                    {gwCountFac} IntelliLink · {fac.controllers.length} Ctrl
                  </Text>
                  <ChevronRight size={12} color="#34D399" />
                </View>
              </View>
            </TouchableOpacity>

            {isEditing && (
              <View
                style={{
                  marginTop: 8,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: '#E5E7EB',
                  gap: 6,
                }}
              >
                <Text style={styles.inputLabel}>Rename Facility / Edit Zone & Crops</Text>
                <TextInput
                  value={draftFacName}
                  onChangeText={setDraftFacName}
                  placeholder="Facility Name"
                  style={styles.textInput}
                />
                <TextInput
                  value={draftFacZone}
                  onChangeText={setDraftFacZone}
                  placeholder="Zone"
                  style={styles.textInput}
                />
                <TextInput
                  value={draftFacCrop}
                  onChangeText={setDraftFacCrop}
                  placeholder="Crop(s) (comma-separated for multiple)"
                  style={styles.textInput}
                />
                {editFacErr && <Text style={styles.errorText}>{editFacErr}</Text>}
                <View style={[styles.actionPairRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => saveEditFac(fac.id)}
                  >
                    <Text style={styles.primaryDarkBtnText}>Save Facility</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
                    ]}
                    onPress={() => removeFac(fac.id)}
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

interface ControllersListViewProps {
  farm: FarmEstate;
  facility: FacilityNode;
  initialExpandedControllerId?: string | null;
  gateways: IntelliLinkGateway[];
  gatewayLogs: GatewayLogEntry[];
  siteTasks: SiteTask[];
  onSelectController: (controllerId: string) => void;
  onOpenLinkController: () => void;
  onToggleTask: (taskId: string) => void;
  onAddTask: (
    farmId: string,
    facilityId: string,
    title: string,
    category: SiteTask['category'],
    controllerSerial?: string
  ) => { ok: true } | { ok: false; error: string };
  onRescanGateway: (intelliLinkId: string) => void;
  onRenameController: (
    farmId: string,
    facilityId: string,
    controllerId: string,
    updates: { label: string; crop?: string }
  ) => { ok: true } | { ok: false; error: string };
  onDeleteController: (
    farmId: string,
    facilityId: string,
    controllerId: string
  ) => { ok: true } | { ok: false; error: string };
  onSelectGateway?: (url: string, cloudUrl?: string) => void;
  onAddFacilityCrop?: (
    farmId: string,
    facilityId: string,
    cropName: string
  ) => { ok: true; crops: string[] } | { ok: false; error: string };
  onClaimGateway?: (input: {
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
  }) => { ok: true; gatewayId: string; resolvedLanUrl?: string } | { ok: false; error: string };
  onDiscoverGateways?: () => Promise<{
    ok: boolean;
    gateways: Array<{ gatewayId: string; lanUrl?: string; wifiSsid?: string }>;
    updatedCount: number;
    error?: string;
  }>;
  cloudEndpointUrl?: string;
}

export const ControllersListView: React.FC<ControllersListViewProps> = ({
  farm,
  facility,
  initialExpandedControllerId = null,
  gateways,
  gatewayLogs,
  siteTasks,
  onSelectController,
  onOpenLinkController,
  onToggleTask,
  onAddTask,
  onRescanGateway,
  onRenameController,
  onDeleteController,
  onSelectGateway,
  onAddFacilityCrop,
  onClaimGateway,
  onDiscoverGateways,
  cloudEndpointUrl,
}) => {
  const [expandedCtrlId, setExpandedCtrlId] = useState<string | null>(
    initialExpandedControllerId
  );
  const [editingCtrlId, setEditingCtrlId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftCrop, setDraftCrop] = useState('');
  const [ctrlErr, setCtrlErr] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskErr, setTaskErr] = useState<string | null>(null);
  const [addingFacilityCrop, setAddingFacilityCrop] = useState(false);
  const [newFacCropName, setNewFacCropName] = useState('');
  const [showGwScanner, setShowGwScanner] = useState(false);
  const [gwNotice, setGwNotice] = useState<string | null>(null);

  const facilityCrops =
    facility.crops && facility.crops.length > 0
      ? facility.crops
      : facility.crop
        ? [facility.crop]
        : [];

  const facilityGw =
    gateways.find((g) => g.facilityIds?.includes(facility.id)) ||
    gateways.find((g) =>
      facility.controllers.some((c) => c.intelliLinkId.toLowerCase() === g.id.toLowerCase())
    ) ||
    gateways.find((g) => g.farmId === farm.id) ||
    gateways[0];

  const handleRegisterFacilityCrop = () => {
    if (!onAddFacilityCrop) return;
    const res = onAddFacilityCrop(farm.id, facility.id, newFacCropName);
    if (res.ok) {
      setNewFacCropName('');
      setAddingFacilityCrop(false);
      setGwNotice('Registered crop onto facility.');
    } else {
      setCtrlErr(res.error);
    }
  };

  const handleScannedGatewayQr = (raw: string) => {
    const parsed = parseGatewayQrPayload(raw);
    if (!parsed.ok || !parsed.gatewayId) {
      return { ok: false, error: parsed.error || 'Unrecognized AG-GW QR label.' };
    }
    if (!onClaimGateway) {
      return { ok: false, error: 'Gateway claiming is not wired yet.' };
    }
    const res = onClaimGateway({
      gatewayId: parsed.gatewayId,
      name: parsed.name,
      farmId: farm.id,
      facilityId: facility.id,
      hardwareUid: parsed.hardwareUid,
      mdnsHost: parsed.mdnsHost,
      lanUrl: parsed.lanUrl,
      cloudUrl: parsed.cloudUrl,
      setupApSsid: parsed.setupApSsid,
      bindFacilityControllers: true,
    });
    if (!res.ok) return res;
    if (res.resolvedLanUrl && onSelectGateway) {
      onSelectGateway(res.resolvedLanUrl, parsed.cloudUrl);
    }
    setGwNotice(
      `Paired IntelliLink ${res.gatewayId}${res.resolvedLanUrl ? ` (${res.resolvedLanUrl})` : ''}`
    );
    return { ok: true };
  };

  const handleDiscoverCloud = async () => {
    if (!onDiscoverGateways) return;
    setGwNotice('Querying Cloud Relay (/api/gateways)...');
    const res = await onDiscoverGateways();
    if (res.ok) {
      setGwNotice(
        `Cloud Discovery: ${res.gateways.length} gateway(s) online · ${res.updatedCount} farm record(s) synced`
      );
      if (facilityGw && onSelectGateway) {
        const match = res.gateways.find(
          (g) => g.gatewayId.toLowerCase() === facilityGw.id.toLowerCase()
        );
        if (match?.lanUrl) onSelectGateway(match.lanUrl);
      }
    } else {
      setGwNotice(res.error || 'Cloud Discovery failed.');
    }
  };

  const handleBusScan = (gwId: string) => {
    onRescanGateway(gwId);
    setGwNotice(`Requested USB / RS-485 bus scan on ${gwId}`);
  };

  useEffect(() => {
    setExpandedCtrlId(initialExpandedControllerId ?? null);
  }, [facility.id, initialExpandedControllerId]);

  const startEdit = (id: string, currentName: string, currentCrop?: string) => {
    setCtrlErr(null);
    if (editingCtrlId === id) {
      setEditingCtrlId(null);
      return;
    }
    setEditingCtrlId(id);
    setDraftLabel(currentName);
    setDraftCrop(currentCrop || '');
  };

  const saveEdit = (ctrlId: string) => {
    const res = onRenameController(farm.id, facility.id, ctrlId, {
      label: draftLabel,
      crop: isGrowFacilityType(facility.type) ? draftCrop : undefined,
    });
    if (!res.ok) {
      setCtrlErr(res.error);
      return;
    }
    setCtrlErr(null);
    setEditingCtrlId(null);
  };

  const removeCtrl = (ctrlId: string) => {
    const res = onDeleteController(farm.id, facility.id, ctrlId);
    if (!res.ok) {
      setCtrlErr(res.error);
      return;
    }
    setCtrlErr(null);
    setEditingCtrlId(null);
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.sectionHeading, { flex: 1, minWidth: 130 }]}>Controllers</Text>
          <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
              CONTROLLERS
            </Text>
          </View>
        </View>
        <Text style={styles.mutedSmall}>
          {farm.name} › {facility.name}
        </Text>
      </View>

      {/* Facility Crops Registry Bar */}
      {isGrowFacilityType(facility.type) && (
        <View style={[styles.listCard, { gap: 8, borderColor: '#CBD5E1' }]}>
          <View style={styles.rowBetweenCenter}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
              Registered Facility Crops ({facilityCrops.length})
            </Text>
            <TouchableOpacity
              onPress={() => setAddingFacilityCrop((v) => !v)}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 6,
                backgroundColor: '#F1F5F9',
                borderWidth: 1,
                borderColor: '#CBD5E1',
              }}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#0F172A' }}>
                {addingFacilityCrop ? 'Done' : '+ Register Crop'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.presetRow}>
            {facilityCrops.map((fcName) => (
              <View
                key={fcName}
                style={[styles.pillBadge, { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' }]}
              >
                <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
                  {fcName}
                </Text>
              </View>
            ))}
          </View>
          {addingFacilityCrop && (
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <TextInput
                value={newFacCropName}
                onChangeText={setNewFacCropName}
                placeholder="e.g. Pak Choy or Romanesco"
                placeholderTextColor="#9CA3AF"
                style={[styles.textInput, { flex: 1 }]}
              />
              <TouchableOpacity
                onPress={handleRegisterFacilityCrop}
                style={[styles.primaryEmeraldBtn, { paddingVertical: 9, paddingHorizontal: 12 }]}
              >
                <Text style={styles.primaryDarkBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* IntelliLink Edge Gateway Pairing & Auto-Discovery Card */}
      <View
        style={{
          backgroundColor: '#0F172A',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#334155',
          padding: 12,
          gap: 8,
        }}
      >
        <View style={styles.rowBetweenCenter}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, fontWeight: '800', color: '#94A3B8', letterSpacing: 0.6 }}>
              INTELLILINK GATEWAY EDGE BRIDGE
            </Text>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#F8FAFC', marginTop: 2 }}>
              {facilityGw ? `${facilityGw.id} · ${facilityGw.name}` : 'No IntelliLink Paired Yet'}
            </Text>
            <Text style={{ fontSize: 10.5, color: '#94A3B8', fontFamily: 'monospace', marginTop: 2 }}>
              {facilityGw
                ? `${facilityGw.lanUrl || `http://${facilityGw.ipAddress}:8080`}${facilityGw.wifiSsid ? ` · Wi-Fi ${facilityGw.wifiSsid}` : ''}`
                : 'Pair sticker QR or run Cloud Discovery'}
            </Text>
          </View>
          <View
            style={[
              styles.pillBadge,
              { backgroundColor: facilityGw?.status === 'ONLINE' ? '#064E3B' : '#334155' },
            ]}
          >
            <Text
              style={[
                styles.pillBadgeText,
                { color: facilityGw?.status === 'ONLINE' ? '#34D399' : '#CBD5E1' },
              ]}
            >
              {facilityGw?.status || 'UNPAIRED'}
            </Text>
          </View>
        </View>

        <View style={styles.actionPairRow}>
          <TouchableOpacity
            onPress={() => setShowGwScanner(true)}
            style={{
              flex: 1,
              minWidth: 110,
              backgroundColor: '#15803D',
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
              Pair Box QR
            </Text>
          </TouchableOpacity>
          {onDiscoverGateways && (
            <TouchableOpacity
              onPress={handleDiscoverCloud}
              style={{
                flex: 1,
                minWidth: 110,
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#475569',
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#E2E8F0', fontSize: 11, fontWeight: '800' }}>
                Auto-Discover IP
              </Text>
            </TouchableOpacity>
          )}
          {facilityGw && (
            <TouchableOpacity
              onPress={() => handleBusScan(facilityGw.id)}
              style={{
                flex: 1,
                minWidth: 110,
                backgroundColor: '#1E293B',
                borderWidth: 1,
                borderColor: '#475569',
                paddingVertical: 8,
                paddingHorizontal: 10,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#E2E8F0', fontSize: 11, fontWeight: '800' }}>
                Scan Bus USB
              </Text>
            </TouchableOpacity>
          )}
        </View>
        {gwNotice ? (
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#34D399' }}>
            {gwNotice}
          </Text>
        ) : null}
      </View>

      <QrScannerModal
        visible={showGwScanner}
        title="Pair IntelliLink Gateway"
        subtitle={`Scan the AG-GW box QR label on your Raspberry Pi to bind it to ${facility.name}.`}
        placeholder="AG-GW|id=intellilink-qcil0321061|uid=...|mdns=intellilink-qcil0321061.local|lan=http://10.60.23.236:8080"
        sampleLabel="Load Demo Pi QR"
        samplePayload={buildGatewayQrPayload({
          gatewayId: 'intellilink-qcil0321061',
          hardwareUid: '258b62dce9fdef989d52817c9d29ad3d',
          mdnsHost: 'intellilink-qcil0321061.local',
          lanUrl: 'http://10.60.23.236:8080',
          cloudUrl: cloudEndpointUrl || 'http://192.168.1.50:8090',
          setupApSsid: 'IntelliLink-Setup-061',
          setupApPassword: 'raspberry',
        })}
        onScanned={handleScannedGatewayQr}
        onClose={() => setShowGwScanner(false)}
      />

      {facility.controllers.length === 0 && (
        <View style={[styles.whiteCard, { alignItems: 'center', paddingVertical: 20 }]}>
          <QrCode size={22} color="#15803D" />
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#111827', marginTop: 6 }}>
            No Controllers Linked Yet
          </Text>
          <Text style={[styles.mutedSmall, { textAlign: 'center', marginTop: 2 }]}>
            Tap + at the bottom-right to scan a hardware QR sticker or link an IntelliLink box.
          </Text>
        </View>
      )}

      {facility.controllers.map((ctrl) => {
        const isUnconfigured = ctrl.alarmConfigured === false;
        const isAttn = ctrl.status === 'ATTENTION' || isUnconfigured;
        const isExpanded = expandedCtrlId === ctrl.id;
        const isEditing = editingCtrlId === ctrl.id;
        const displayName = ctrl.label || ctrl.model;
        const ctrlGw = gateways.find((g) => g.id === ctrl.intelliLinkId) || gateways[0];
        const ctrlLogs = gatewayLogs
          .filter((l) => l.intelliLinkId === ctrl.intelliLinkId)
          .slice(0, 3);
        const ctrlTasks = siteTasks.filter(
          (t) =>
            t.controllerSerial === ctrl.serial ||
            (!t.controllerSerial && t.facilityId === facility.id)
        );
        return (
          <View
            key={ctrl.id}
            style={[styles.listCard, isExpanded && styles.listCardSelected]}
          >
            <TouchableOpacity
              onPress={() => setExpandedCtrlId(isExpanded ? null : ctrl.id)}
              activeOpacity={0.85}
              style={{ gap: 6 }}
            >
              <View style={styles.rowBetweenCenter}>
                <View style={[styles.rowGap8, { flex: 1, minWidth: 130 }]}>
                  <View
                    style={[
                      styles.dotIndicator,
                      { backgroundColor: isAttn ? '#D97706' : '#15803D' },
                    ]}
                  />
                  <Text style={[styles.farmTitle, { fontSize: 15, flex: 1, minWidth: 0 }]}>
                    {displayName}
                  </Text>
                </View>
                <View style={styles.rowGap8}>
                  <View
                    style={[
                      styles.pillBadge,
                      { backgroundColor: isAttn ? '#FEF3C7' : '#DCFCE7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: isAttn ? '#B45309' : '#15803D' },
                      ]}
                    >
                      {isAttn ? 'ATTENTION' : ctrl.status}
                    </Text>
                  </View>
                  <ChevronDown
                    size={15}
                    color="#4B5563"
                    style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }}
                  />
                </View>
              </View>

              <Text style={styles.monoSmall}>
                {ctrl.model} · {ctrl.serial} · {ctrl.intelliLinkId} ({ctrl.usbPort})
              </Text>
              {isGrowFacilityType(facility.type) && (() => {
                const ctrlCropList =
                  ctrl.crops && ctrl.crops.length > 0
                    ? ctrl.crops
                    : [ctrl.crop || facility.crop].filter(Boolean);
                if (ctrlCropList.length === 0) return null;
                return (
                  <Text style={[styles.mutedSmall, { color: '#15803D', fontWeight: '700' }]}>
                    {ctrlCropList.length > 1 ? 'Crops' : 'Crop'}: {ctrlCropList.join(', ')} · EC{' '}
                    {facility.metrics.ec.toFixed(2)} · pH {facility.metrics.ph.toFixed(2)}
                  </Text>
                );
              })()}
              {isUnconfigured && (
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                  Alarm not set · Open Controls to set alarm thresholds
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.farmCardFooter}>
              <TouchableOpacity
                onPress={() =>
                  startEdit(
                    ctrl.id,
                    displayName,
                    ctrl.crops && ctrl.crops.length > 0
                      ? ctrl.crops.join(', ')
                      : ctrl.crop || facility.crop
                  )
                }
                style={styles.crumbChip}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Pencil size={10} color="#4B5563" />
                  <Text style={styles.crumbChipText}>
                    {isEditing ? 'Close' : 'Rename / Remove'}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onSelectController(ctrl.id)}
                activeOpacity={0.85}
                style={styles.drillBadge}
              >
                <Text style={styles.drillBadgeText}>
                  Controls & {ctrl.sensors.length} Probes
                </Text>
                <ChevronRight size={12} color="#34D399" />
              </TouchableOpacity>
            </View>

            {/* Uncollapsed Dropdown: IntelliLink Connection Log, Re-scan/Scan Pi, & Controller Tasks */}
            {isExpanded && (
              <View
                style={{
                  marginTop: 8,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: '#E5E7EB',
                  gap: 10,
                }}
              >
                <View
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#E2E8F0',
                    padding: 10,
                    gap: 6,
                  }}
                >
                  <View style={styles.rowBetweenCenter}>
                    <View style={[styles.rowGap8, { flex: 1 }]}>
                      <Wifi size={14} color="#15803D" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                          IntelliLink: {ctrl.intelliLinkId} ({ctrl.usbPort})
                        </Text>
                        {ctrlGw && (
                          <Text style={styles.mutedSmall}>
                            {ctrlGw.name} · Port {ctrl.usbPort} · {ctrlGw.firmware}
                          </Text>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.actionPairRow}>
                    <TouchableOpacity
                      onPress={() => onRescanGateway(ctrl.intelliLinkId)}
                      style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <RefreshCw size={10} color="#15803D" />
                        <Text style={[styles.crumbChipText, { color: '#15803D' }]}>
                          Re-scan Pi
                        </Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={onOpenLinkController}
                      style={[styles.crumbChip, { flex: 1, alignItems: 'center' }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <QrCode size={10} color="#111827" />
                        <Text style={[styles.crumbChipText, { color: '#111827' }]}>
                          Scan Pi / QR
                        </Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.inputLabel, { marginTop: 2, marginBottom: 0 }]}>
                    Connection Log ({ctrl.intelliLinkId})
                  </Text>
                  {ctrlLogs.map((log) => (
                    <View
                      key={`${ctrl.id}-${log.id}`}
                      style={{
                        borderLeftWidth: 2,
                        borderLeftColor:
                          log.level === 'ERROR'
                            ? '#DC2626'
                            : log.level === 'WARN'
                              ? '#D97706'
                              : '#15803D',
                        paddingLeft: 8,
                        paddingVertical: 1,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#475569' }}>
                        {log.timestamp} · {log.level}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: '#111827' }}>{log.message}</Text>
                    </View>
                  ))}
                </View>

                {/* Controller-Specific Tasks */}
                <View style={{ gap: 6 }}>
                  <Text style={styles.inputLabel}>
                    Tasks for {ctrl.serial} ({ctrlTasks.length})
                  </Text>
                  {ctrlTasks.length === 0 ? (
                    <Text style={styles.mutedSmall}>No open tasks for {ctrl.serial}.</Text>
                  ) : (
                    ctrlTasks.map((t) => (
                      <TouchableOpacity
                        key={t.id}
                        onPress={() => onToggleTask(t.id)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          paddingVertical: 4,
                        }}
                      >
                        {t.completed ? (
                          <CheckSquare size={15} color="#15803D" />
                        ) : (
                          <Square size={15} color="#6B7280" />
                        )}
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: '700',
                              color: t.completed ? '#9CA3AF' : '#111827',
                              textDecorationLine: t.completed ? 'line-through' : 'none',
                            }}
                          >
                            {t.title}
                          </Text>
                          <Text style={styles.mutedSmall}>
                            {t.category} · {t.dueLabel}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))
                  )}
                  <View style={styles.actionPairRow}>
                    <TextInput
                      value={newTaskTitle}
                      onChangeText={setNewTaskTitle}
                      placeholder={`Add task for ${ctrl.serial}...`}
                      placeholderTextColor="#9CA3AF"
                      style={[styles.textInput, { flex: 1, minWidth: 140 }]}
                    />
                    <TouchableOpacity
                      style={styles.smallPulseBtn}
                      onPress={() => {
                        const res = onAddTask(
                          farm.id,
                          facility.id,
                          newTaskTitle,
                          'Inspection',
                          ctrl.serial
                        );
                        if (!res.ok) {
                          setTaskErr(res.error);
                        } else {
                          setTaskErr(null);
                          setNewTaskTitle('');
                        }
                      }}
                    >
                      <Text style={styles.smallPulseBtnText}>+ Task</Text>
                    </TouchableOpacity>
                  </View>
                  {taskErr && <Text style={styles.errorText}>{taskErr}</Text>}
                </View>
              </View>
            )}

            {isEditing && (
              <View
                style={{
                  marginTop: 8,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: '#E5E7EB',
                  gap: 6,
                }}
              >
                <Text style={styles.inputLabel}>Controller Nickname / Zone Label</Text>
                <TextInput
                  value={draftLabel}
                  onChangeText={setDraftLabel}
                  placeholder="e.g. Bay 1 Main Doser"
                  style={styles.textInput}
                />
                {isGrowFacilityType(facility.type) && (
                  <View style={{ gap: 6 }}>
                    <Text style={styles.inputLabel}>
                      Assigned Crop(s) from {facility.name} *
                    </Text>
                    {facilityCrops.length > 0 ? (
                      <View style={styles.presetRow}>
                        {facilityCrops.map((cName) => {
                          const selected = draftCrop
                            .split(',')
                            .map((s) => s.trim().toLowerCase())
                            .includes(cName.toLowerCase());
                          return (
                            <TouchableOpacity
                              key={cName}
                              style={[
                                styles.presetBtn,
                                selected && styles.presetBtnActive,
                                { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
                              ]}
                              onPress={() => {
                                const parts = draftCrop
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                const exists = parts.some(
                                  (p) => p.toLowerCase() === cName.toLowerCase()
                                );
                                const next = exists
                                  ? parts.filter((p) => p.toLowerCase() !== cName.toLowerCase())
                                  : [...parts, cName];
                                setDraftCrop(next.join(', '));
                              }}
                            >
                              <CheckSquare
                                size={12}
                                color={selected ? '#15803D' : '#9CA3AF'}
                              />
                              <Text style={[styles.presetText, selected && styles.presetTextActive]}>
                                {cName}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : (
                      <Text style={styles.mutedSmall}>
                        Register at least one crop on this facility header first.
                      </Text>
                    )}
                  </View>
                )}
                {ctrlErr && <Text style={styles.errorText}>{ctrlErr}</Text>}
                <View style={[styles.actionPairRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => saveEdit(ctrl.id)}
                  >
                    <Text style={styles.primaryDarkBtnText}>Save Name</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
                    ]}
                    onPress={() => removeCtrl(ctrl.id)}
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>
                      Remove
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

interface AddFarmViewProps {
  onCreateFarm: (
    input: AddFarmInput
  ) => { ok: true; farmId: string } | { ok: false; error: string };
}

export const AddFarmView: React.FC<AddFarmViewProps> = ({
  onCreateFarm,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [crop, setCrop] = useState('');
  const [starterFacilityName, setStarterFacilityName] = useState(
    'Venlo Bay 01 · Starter Glasshouse'
  );
  const [template, setTemplate] = useState<'starter' | 'minimal'>('starter');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = () => {
    setErrorMsg(null);
    const res = onCreateFarm({
      name,
      location,
      crop,
      template,
      starterFacilityName,
    });
    if (!res.ok) setErrorMsg(res.error);
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.sectionHeading, { flex: 1, minWidth: 140 }]}>Add Farm or Place</Text>
          <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
              NEW FARM / PLACE
            </Text>
          </View>
        </View>
        <Text style={styles.mutedSmall}>
          Register a new farm estate or growing location first, then manage its
          facilities and scan controllers inside.
        </Text>
      </View>

      <View style={styles.whiteCard}>
        <Text style={styles.inputLabel}>Farm / Place Name *</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Johor Commercial Hydro"
          placeholderTextColor="#9CA3AF"
          style={styles.textInput}
        />

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>Location / Region *</Text>
        <TextInput
          value={location}
          onChangeText={setLocation}
          placeholder="e.g. Kluang, Johor"
          placeholderTextColor="#9CA3AF"
          style={styles.textInput}
        />

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>Primary Crop *</Text>
        <TextInput
          value={crop}
          onChangeText={setCrop}
          placeholder="e.g. Sweet Basil & Butterhead Lettuce"
          placeholderTextColor="#9CA3AF"
          style={styles.textInput}
        />

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>First Facility Name</Text>
        <TextInput
          value={starterFacilityName}
          onChangeText={setStarterFacilityName}
          placeholder="e.g. Venlo Bay 01"
          placeholderTextColor="#9CA3AF"
          style={styles.textInput}
        />

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>Initial Facility Preset</Text>
        <View style={styles.presetRow}>
          <TouchableOpacity
            style={[styles.presetBtn, template === 'starter' && styles.presetBtnActive]}
            onPress={() => setTemplate('starter')}
          >
            <Text style={[styles.presetText, template === 'starter' && styles.presetTextActive]}>
              Starter Glasshouse
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.presetBtn, template === 'minimal' && styles.presetBtnActive]}
            onPress={() => setTemplate('minimal')}
          >
            <Text style={[styles.presetText, template === 'minimal' && styles.presetTextActive]}>
              Minimal Hub
            </Text>
          </TouchableOpacity>
        </View>

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        <TouchableOpacity
          style={[styles.primaryEmeraldBtn, { marginTop: 14 }]}
          onPress={handleSubmit}
        >
          <Plus size={15} color="#FFFFFF" />
          <Text style={styles.primaryDarkBtnText}>Create Farm Estate</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

interface LinkControllerViewProps {
  farm: FarmEstate;
  facility: FacilityNode;
  gateways: IntelliLinkGateway[];
  onLink: (
    input: LinkControllerInput
  ) => { ok: true; controllerId: string } | { ok: false; error: string };
  onAddFacilityCrop?: (
    farmId: string,
    facilityId: string,
    cropName: string
  ) => { ok: true; crops: string[] } | { ok: false; error: string };
}

export const LinkControllerView: React.FC<LinkControllerViewProps> = ({
  farm,
  facility,
  gateways,
  onLink,
  onAddFacilityCrop,
}) => {
  const defaultGw =
    gateways.find((g) => g.facilityIds?.includes(facility.id)) ||
    gateways.find((g) => g.farmId === farm.id) ||
    gateways[0];
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [crop, setCrop] = useState('');
  const [showCtrlScanner, setShowCtrlScanner] = useState(false);
  const [showRegisterFacCrop, setShowRegisterFacCrop] = useState(false);
  const [newFacCropText, setNewFacCropText] = useState('');
  const [model, setModel] = useState<ControllerModel>('IntelliDose Controller');
  const [serial, setSerial] = useState('ID-7104-NZ');
  const [intelliLinkId, setIntelliLinkId] = useState(defaultGw.id);
  const [usbPort, setUsbPort] = useState('USB-1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const facilityCrops =
    facility.crops && facility.crops.length > 0
      ? facility.crops
      : facility.crop
        ? [facility.crop]
        : [];

  useEffect(() => {
    setCrop('');
  }, [facility.id]);

  const applyQrString = (raw: string): { ok: boolean; error?: string } => {
    setErrorMsg(null);
    const parsed = parseControllerQrPayload(raw);
    if (!parsed.ok || !parsed.serial) {
      const err = parsed.error || 'Invalid QR code.';
      setQrFeedback(err);
      return { ok: false, error: err };
    }
    setSerial(parsed.serial);
    if (parsed.model) setModel(parsed.model);
    if (parsed.intelliLinkId) setIntelliLinkId(parsed.intelliLinkId);
    if (parsed.usbPort) setUsbPort(parsed.usbPort);
    setQrFeedback(`QR decoded: ${parsed.serial} (${parsed.model || model})`);
    return { ok: true };
  };

  const handleConfirm = () => {
    setErrorMsg(null);
    const res = onLink({
      farmId: farm.id,
      facilityId: facility.id,
      label: label.trim() || undefined,
      crop: isGrowFacilityType(facility.type) ? crop.trim() || undefined : undefined,
      model,
      serial,
      intelliLinkId,
      usbPort,
    });
    if (!res.ok) setErrorMsg(res.error);
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.sectionHeading, { flex: 1, minWidth: 140 }]}>Pair IntelliLink or Scan QR</Text>
          <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
              INTELLILINK QR
            </Text>
          </View>
        </View>
        <Text style={styles.mutedSmall}>
          Target Facility: {farm.name} › {facility.name}
        </Text>
      </View>

      {/* QR Code Sticker Parser / Sample Scanner */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 6 }]}>
          <QrCode size={16} color="#15803D" />
          <Text style={{ fontSize: 13, fontWeight: '800', color: '#111827' }}>
            Scan Hardware QR Sticker
          </Text>
        </View>
        <Text style={[styles.mutedSmall, { marginBottom: 8 }]}>
          Paste or scan the QR label printed on your IntelliDose / IntelliLink box to auto-fill serial, model & USB port.
        </Text>
        <TextInput
          value={qrInput}
          onChangeText={setQrInput}
          placeholder="AG-QR|serial=ID-8820-NZ|model=IntelliDose|pi=IL-PI-01|port=USB-2"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="none"
          style={styles.textInput}
        />
        <View style={[styles.actionPairRow, { marginTop: 8 }]}>
          <TouchableOpacity
            style={[styles.primaryEmeraldBtn, { flex: 1 }]}
            onPress={() => setShowCtrlScanner(true)}
          >
            <QrCode size={14} color="#FFFFFF" />
            <Text style={styles.primaryDarkBtnText}>Open Camera QR</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryDarkBtn, { flex: 1 }]}
            onPress={() => applyQrString(qrInput)}
          >
            <Text style={styles.primaryDarkBtnText}>Decode Input</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.secondaryOutlineBtn, { flex: 1, marginTop: 0 }]}
            onPress={() => {
              const sample = `AG-QR|serial=ID-8820-NZ|model=IntelliDose Controller|pi=${defaultGw.id}|port=USB-2`;
              setQrInput(sample);
              applyQrString(sample);
            }}
          >
            <Text style={styles.secondaryOutlineText}>Sample Sticker</Text>
          </TouchableOpacity>
        </View>
        {qrFeedback && <Text style={styles.successText}>{qrFeedback}</Text>}
      </View>

      <QrScannerModal
        visible={showCtrlScanner}
        title="Scan Controller QR"
        subtitle="Point your camera at an IntelliDose or IntelliClimate QR sticker (AG-QR|...)."
        placeholder="AG-QR|serial=ID-8820-NZ|model=IntelliDose Controller|pi=IL-PI-01|port=USB-2"
        sampleLabel="Sample Controller QR"
        samplePayload={`AG-QR|serial=ID-8820-NZ|model=IntelliDose Controller|pi=${defaultGw.id}|port=USB-2`}
        onScanned={(raw) => {
          setQrInput(raw);
          return applyQrString(raw);
        }}
        onClose={() => setShowCtrlScanner(false)}
      />

      {/* Manual / Decoded Controller Assignment */}
      <View style={styles.whiteCard}>
        <Text style={styles.inputLabel}>Controller Nickname (Optional)</Text>
        <TextInput
          value={label}
          onChangeText={setLabel}
          placeholder="e.g. Bay 1 Main Doser"
          placeholderTextColor="#9CA3AF"
          style={[styles.textInput, { marginBottom: 10 }]}
        />

        <Text style={styles.inputLabel}>1. Select IntelliLink Gateway</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {gateways.map((gw) => {
            const active = gw.id === intelliLinkId;
            return (
              <TouchableOpacity
                key={gw.id}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
                onPress={() => setIntelliLinkId(gw.id)}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {gw.id}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>2. Physical Port on IntelliLink</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {(['USB-1', 'USB-2', 'USB-3', 'Inline-1'] as const).map((port) => {
            const active = port === usbPort;
            return (
              <TouchableOpacity
                key={port}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
                onPress={() => setUsbPort(port)}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {port}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>3. Controller Hardware Model</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {CONTROLLER_MODELS.map((m) => {
            const active = m === model;
            return (
              <TouchableOpacity
                key={m}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
                onPress={() => setModel(m)}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>
                  {m.replace(' Controller', '').replace(' 16-Ch', '')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>4. Controller Serial / ID *</Text>
        <TextInput
          value={serial}
          onChangeText={setSerial}
          placeholder="e.g. ID-7104-NZ"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.textInput}
        />

        {isGrowFacilityType(facility.type) && (
          <View style={{ marginTop: 10, gap: 8 }}>
            <Text style={styles.inputLabel}>
              5. Assigned Crop(s) from {facility.name} * (Pick 1 or more)
            </Text>
            {facilityCrops.length > 0 ? (
              <View style={styles.presetRow}>
                {facilityCrops.map((cName) => {
                  const selected = crop
                    .split(',')
                    .map((s) => s.trim().toLowerCase())
                    .includes(cName.toLowerCase());
                  return (
                    <TouchableOpacity
                      key={cName}
                      style={[
                        styles.presetBtn,
                        selected && styles.presetBtnActive,
                        { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
                      ]}
                      onPress={() => {
                        const parts = crop
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const exists = parts.some(
                          (p) => p.toLowerCase() === cName.toLowerCase()
                        );
                        const next = exists
                          ? parts.filter((p) => p.toLowerCase() !== cName.toLowerCase())
                          : [...parts, cName];
                        setCrop(next.join(', '));
                      }}
                    >
                      <CheckSquare
                        size={13}
                        color={selected ? '#15803D' : '#9CA3AF'}
                      />
                      <Text style={[styles.presetText, selected && styles.presetTextActive]}>
                        {cName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.mutedSmall}>
                No crops registered on this facility yet. Register one below first.
              </Text>
            )}

            {onAddFacilityCrop && (
              <View style={{ gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setShowRegisterFacCrop((v) => !v)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
                    {showRegisterFacCrop ? '− Hide Facility Crop Registration' : '+ Register New Crop under Facility First'}
                  </Text>
                </TouchableOpacity>
                {showRegisterFacCrop && (
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <TextInput
                      value={newFacCropText}
                      onChangeText={setNewFacCropText}
                      placeholder="New crop name for this facility"
                      placeholderTextColor="#9CA3AF"
                      style={[styles.textInput, { flex: 1 }]}
                    />
                    <TouchableOpacity
                      onPress={() => {
                        const res = onAddFacilityCrop(farm.id, facility.id, newFacCropText);
                        if (res.ok) {
                          const trimmed = newFacCropText.trim();
                          const parts = crop.split(',').map((s) => s.trim()).filter(Boolean);
                          if (trimmed && !parts.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
                            setCrop([...parts, trimmed].join(', '));
                          }
                          setNewFacCropText('');
                          setShowRegisterFacCrop(false);
                        } else {
                          setErrorMsg(res.error);
                        }
                      }}
                      style={[styles.primaryEmeraldBtn, { paddingVertical: 9, paddingHorizontal: 12 }]}
                    >
                      <Text style={styles.primaryDarkBtnText}>Register</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        <TouchableOpacity
          style={[styles.primaryEmeraldBtn, { marginTop: 12 }]}
          onPress={handleConfirm}
        >
          <Cpu size={15} color="#FFFFFF" />
          <Text style={styles.primaryDarkBtnText}>
            Link Controller & Auto-Read Sensors
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};
