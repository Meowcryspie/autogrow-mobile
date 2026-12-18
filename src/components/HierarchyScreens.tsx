import React, { useEffect, useState } from 'react';
import { Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cpu,
  HelpCircle,
  Info,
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
                    {gwCountFac} IntelliLink · {fac.controllers.length} Devices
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
    updates: { label?: string; crop?: string }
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
  onDiscoverGateways,
}) => {
  const facilityGateways = (() => {
    const matched: IntelliLinkGateway[] = [];
    const seen = new Set<string>();
    const addUnique = (gw: IntelliLinkGateway) => {
      const k = gw.id.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        matched.push(gw);
      }
    };

    for (const gw of gateways) {
      if (gw.facilityIds?.includes(facility.id)) addUnique(gw);
    }
    for (const ctrl of facility.controllers) {
      const gwId = (ctrl.intelliLinkId || '').trim();
      if (!gwId) continue;
      const found = gateways.find((g) => g.id.toLowerCase() === gwId.toLowerCase());
      if (found) {
        addUnique(found);
      } else {
        addUnique({
          id: gwId,
          name: `IntelliLink ${gwId}`,
          farmId: farm.id,
          hardware: 'Raspberry Pi Edge Bridge',
          firmware: 'Proto-Py',
          uplink: 'Wi-Fi 2.4 GHz',
          ipAddress: '192.168.10.2',
          status: 'ONLINE',
          facilityIds: [facility.id],
        });
      }
    }
    if (matched.length === 0) {
      const fallback = gateways.find((g) => g.farmId === farm.id) || gateways[0];
      if (fallback) addUnique(fallback);
    }
    return matched;
  })();

  const [cardModes, setCardModes] = useState<Record<string, 'devices' | 'info' | null>>(() =>
    facilityGateways[0] ? { [facilityGateways[0].id]: 'devices' } : {}
  );
  const [cropDrafts, setCropDrafts] = useState<Record<string, string>>({});
  const [cropSavedIds, setCropSavedIds] = useState<Record<string, boolean>>({});
  const [cropErrors, setCropErrors] = useState<Record<string, string>>({});
  const [editingCtrlId, setEditingCtrlId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [ctrlErr, setCtrlErr] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskErr, setTaskErr] = useState<string | null>(null);
  const [gwNotices, setGwNotices] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialExpandedControllerId) {
      const targetCtrl = facility.controllers.find((c) => c.id === initialExpandedControllerId);
      const targetGwId = targetCtrl?.intelliLinkId || facilityGateways[0]?.id;
      setCardModes(targetGwId ? { [targetGwId]: 'devices' } : {});
    } else {
      setCardModes(facilityGateways[0] ? { [facilityGateways[0].id]: 'devices' } : {});
    }
    setEditingCtrlId(null);
  }, [facility.id, initialExpandedControllerId]);

  const toggleDevicesDropdown = (gwId: string) => {
    setCardModes((prev) => ({
      ...prev,
      [gwId]: prev[gwId] === 'devices' ? null : 'devices',
    }));
  };

  const toggleLinkInfo = (gwId: string) => {
    setCardModes((prev) => ({
      ...prev,
      [gwId]: prev[gwId] === 'info' ? null : 'info',
    }));
  };

  const getCropValue = (ctrl: FacilityNode['controllers'][number]) => {
    if (cropDrafts[ctrl.id] !== undefined) return cropDrafts[ctrl.id];
    if (ctrl.crops && ctrl.crops.length > 0) return ctrl.crops.join(', ');
    return ctrl.crop || '';
  };

  const saveControllerCrop = (ctrl: FacilityNode['controllers'][number]) => {
    const raw = getCropValue(ctrl);
    const res = onRenameController(farm.id, facility.id, ctrl.id, { crop: raw });
    if (!res.ok) {
      setCropErrors((prev) => ({ ...prev, [ctrl.id]: res.error }));
      return;
    }
    setCropErrors((prev) => {
      const next = { ...prev };
      delete next[ctrl.id];
      return next;
    });
    setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: true }));
    setTimeout(() => {
      setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: false }));
    }, 2200);
  };

  const startEditLabel = (id: string, currentName: string) => {
    setCtrlErr(null);
    if (editingCtrlId === id) {
      setEditingCtrlId(null);
      return;
    }
    setEditingCtrlId(id);
    setDraftLabel(currentName);
  };

  const saveLabelEdit = (ctrlId: string) => {
    const res = onRenameController(farm.id, facility.id, ctrlId, { label: draftLabel });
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

  const handleDiscoverCloud = async (gwId: string) => {
    if (!onDiscoverGateways) return;
    setGwNotices((prev) => ({ ...prev, [gwId]: 'Querying Cloud Relay (/api/gateways)...' }));
    const res = await onDiscoverGateways();
    if (res.ok) {
      setGwNotices((prev) => ({
        ...prev,
        [gwId]: `Cloud Discovery: ${res.gateways.length} gateway(s) online · ${res.updatedCount} synced`,
      }));
    } else {
      setGwNotices((prev) => ({ ...prev, [gwId]: res.error || 'Cloud Discovery failed.' }));
    }
  };

  const handleBusScan = (gwId: string) => {
    onRescanGateway(gwId);
    setGwNotices((prev) => ({ ...prev, [gwId]: `Requested USB / RS-485 bus scan on ${gwId}` }));
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.sectionHeading, { flex: 1, minWidth: 130 }]}>Device Link</Text>
          <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
            <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
              DEVICE LINK
            </Text>
          </View>
        </View>
        <Text style={styles.mutedSmall}>
          {farm.name} › {facility.name} · {facilityGateways.length}{' '}
          {facilityGateways.length === 1 ? 'IntelliLink' : 'IntelliLinks'}
        </Text>
      </View>

      {facilityGateways.map((gw, gwIdx) => {
        const mode = cardModes[gw.id] ?? null;
        const isDevicesOpen = mode === 'devices';
        const isInfoOpen = mode === 'info';
        const gwDevices = facility.controllers.filter((c) => {
          const cid = (c.intelliLinkId || '').trim().toLowerCase();
          if (cid === gw.id.toLowerCase()) return true;
          return (
            gwIdx === 0 &&
            !facilityGateways.some((other) => other.id.toLowerCase() === cid)
          );
        });
        const gwSerials = new Set(gwDevices.map((d) => d.serial));
        const hasAttn = gwDevices.some(
          (c) => c.status === 'ATTENTION' || c.alarmConfigured === false
        );
        const gwLogs = gatewayLogs
          .filter((l) => l.intelliLinkId.toLowerCase() === gw.id.toLowerCase())
          .slice(0, 4);
        const gwTasks = siteTasks.filter(
          (t) =>
            (t.controllerSerial && gwSerials.has(t.controllerSerial)) ||
            (!t.controllerSerial && t.facilityId === facility.id)
        );
        const gwNotice = gwNotices[gw.id];

        return (
          <View
            key={gw.id}
            style={[styles.listCard, (isDevicesOpen || isInfoOpen) && styles.listCardSelected]}
          >
            {/* Card Header Row: Clicking Card Toggles Connected Devices; Dedicated (i) Button Toggles Info & Tasks */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <TouchableOpacity
                onPress={() => toggleDevicesDropdown(gw.id)}
                activeOpacity={0.82}
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={styles.rowGap8}>
                    <View
                      style={[
                        styles.dotIndicator,
                        {
                          backgroundColor:
                            gw.status === 'OFFLINE'
                              ? '#DC2626'
                              : hasAttn
                                ? '#D97706'
                                : '#15803D',
                        },
                      ]}
                    />
                    <Text style={[styles.farmTitle, { fontSize: 15, flex: 1, minWidth: 0 }]}>
                      {gw.name}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.monoSmall,
                      { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
                    ]}
                  >
                    {gw.id} · {gw.lanUrl || gw.ipAddress} · {gwDevices.length}{' '}
                    {gwDevices.length === 1 ? 'Device' : 'Devices'}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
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
                  <ChevronDown
                    size={16}
                    color="#374151"
                    style={{ transform: [{ rotate: isDevicesOpen ? '180deg' : '0deg' }] }}
                  />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                testID={`gw-info-btn-${gw.id}`}
                accessibilityLabel={`Link information and tasks for ${gw.id}`}
                onPress={() => toggleLinkInfo(gw.id)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: isInfoOpen ? '#0F172A' : '#CBD5E1',
                  backgroundColor: isInfoOpen ? '#0F172A' : '#F8FAFC',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Info size={16} color={isInfoOpen ? '#34D399' : '#334155'} />
              </TouchableOpacity>
            </View>

            {/* Dropdown 1: Connected Devices under this IntelliLink */}
            {isDevicesOpen && (
              <View
                style={{
                  marginTop: 8,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: '#E5E7EB',
                  gap: 10,
                }}
              >
                {gwDevices.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: '#F8FAFC',
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      padding: 12,
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', textAlign: 'center' }}>
                      No connected controllers on {gw.id} yet.
                    </Text>
                    <TouchableOpacity
                      onPress={onOpenLinkController}
                      style={[styles.primaryEmeraldBtn, { paddingVertical: 8, paddingHorizontal: 14 }]}
                    >
                      <QrCode size={14} color="#FFFFFF" />
                      <Text style={styles.primaryDarkBtnText}>Link Controller Device</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  gwDevices.map((ctrl) => {
                    const isUnconfigured = ctrl.alarmConfigured === false;
                    const isCtrlAttn = ctrl.status === 'ATTENTION' || isUnconfigured;
                    const displayName = ctrl.label || ctrl.model;
                    const isEditingName = editingCtrlId === ctrl.id;
                    const cropErr = cropErrors[ctrl.id];
                    const cropSaved = Boolean(cropSavedIds[ctrl.id]);

                    return (
                      <View
                        key={ctrl.id}
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: isCtrlAttn ? '#FCD34D' : '#CBD5E1',
                          padding: 10,
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <View style={styles.rowGap8}>
                              <View
                                style={[
                                  styles.dotIndicator,
                                  { backgroundColor: isCtrlAttn ? '#D97706' : '#15803D' },
                                ]}
                              />
                              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A', flexShrink: 1 }}>
                                {displayName}
                              </Text>
                            </View>
                            <Text style={styles.monoSmall}>
                              {ctrl.model} · {ctrl.serial} · {ctrl.usbPort}
                            </Text>
                            {isUnconfigured && (
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#B45309' }}>
                                Alarm thresholds not configured yet
                              </Text>
                            )}
                          </View>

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

                        {isGrowFacilityType(facility.type) && (
                          <View style={{ gap: 4 }}>
                            <Text style={[styles.inputLabel, { marginBottom: 0 }]}>
                              Crop(s) for This Controller (auto-syncs to Yield)
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <TextInput
                                value={getCropValue(ctrl)}
                                onChangeText={(txt) => {
                                  setCropDrafts((prev) => ({ ...prev, [ctrl.id]: txt }));
                                  setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: false }));
                                }}
                                placeholder="Type crop(s), e.g. Vine Tomatoes, Basil"
                                placeholderTextColor="#9CA3AF"
                                style={[styles.textInput, { flex: 1 }]}
                              />
                              <TouchableOpacity
                                onPress={() => saveControllerCrop(ctrl)}
                                style={{
                                  backgroundColor: '#15803D',
                                  paddingVertical: 9,
                                  paddingHorizontal: 14,
                                  borderRadius: 8,
                                }}
                              >
                                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                                  Save
                                </Text>
                              </TouchableOpacity>
                            </View>
                            {cropSaved && (
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                                Saved crop assignment to controller & Yield.
                              </Text>
                            )}
                            {cropErr && <Text style={styles.errorText}>{cropErr}</Text>}
                          </View>
                        )}

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <TouchableOpacity
                            onPress={() => startEditLabel(ctrl.id, displayName)}
                            style={styles.crumbChip}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Pencil size={10} color="#4B5563" />
                              <Text style={styles.crumbChipText}>
                                {isEditingName ? 'Close' : 'Rename / Remove Device'}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        </View>

                        {isEditingName && (
                          <View style={{ paddingTop: 6, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 6 }}>
                            <TextInput
                              value={draftLabel}
                              onChangeText={setDraftLabel}
                              placeholder="Device nickname"
                              style={styles.textInput}
                            />
                            {ctrlErr && <Text style={styles.errorText}>{ctrlErr}</Text>}
                            <View style={styles.actionPairRow}>
                              <TouchableOpacity
                                style={[styles.primaryEmeraldBtn, { flex: 1, paddingVertical: 8 }]}
                                onPress={() => saveLabelEdit(ctrl.id)}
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
                                <Trash2 size={13} color="#DC2626" />
                                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626' }}>
                                  Remove
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* Dropdown 2: Separate (i) Button -> Link Information & Tasks */}
            {isInfoOpen && (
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
                    backgroundColor: '#0F172A',
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#334155',
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <View style={styles.rowGap8}>
                    <Wifi size={14} color="#34D399" />
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#F8FAFC' }}>
                      Link Information · {gw.id}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 11,
                      color: '#CBD5E1',
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    }}
                  >
                    Endpoint: {gw.lanUrl || `http://${gw.ipAddress}:8080`}
                    {gw.mdnsHost ? ` (${gw.mdnsHost})` : ''}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#94A3B8' }}>
                    {gw.hardware} · {gw.firmware}
                    {gw.wifiSsid
                      ? ` · Wi-Fi ${gw.wifiSsid}${gw.wifiRssiDbm != null ? ` (${gw.wifiRssiDbm} dBm)` : ''}`
                      : ''}
                  </Text>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <TouchableOpacity
                      onPress={() => handleBusScan(gw.id)}
                      style={{
                        flex: 1,
                        backgroundColor: '#15803D',
                        paddingVertical: 8,
                        borderRadius: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 5,
                      }}
                    >
                      <RefreshCw size={12} color="#FFFFFF" />
                      <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>
                        Scan USB Bus
                      </Text>
                    </TouchableOpacity>
                    {onDiscoverGateways && (
                      <TouchableOpacity
                        onPress={() => {
                          void handleDiscoverCloud(gw.id);
                        }}
                        style={{
                          flex: 1,
                          backgroundColor: '#1E293B',
                          borderWidth: 1,
                          borderColor: '#475569',
                          paddingVertical: 8,
                          borderRadius: 8,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: '#E2E8F0', fontSize: 11.5, fontWeight: '800' }}>
                          Auto-Discover IP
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

                <View style={{ gap: 6 }}>
                  <Text style={styles.inputLabel}>Connection Log ({gw.id})</Text>
                  {gwLogs.length === 0 ? (
                    <Text style={styles.mutedSmall}>No recent log events for {gw.id}.</Text>
                  ) : (
                    gwLogs.map((log) => (
                      <View
                        key={`${gw.id}-${log.id}`}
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
                    ))
                  )}
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={styles.inputLabel}>
                    Link & Facility Tasks ({gwTasks.length})
                  </Text>
                  {gwTasks.length === 0 ? (
                    <Text style={styles.mutedSmall}>No open tasks for {gw.id}.</Text>
                  ) : (
                    gwTasks.map((t) => (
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
                      placeholder={`Add task for ${gw.id}...`}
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
                          gwDevices[0]?.serial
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
              5. Crop(s) Monitored by This Controller * (feeds Yield tab)
            </Text>
            <TextInput
              value={crop}
              onChangeText={setCrop}
              placeholder="Type crop(s), e.g. Vine Tomatoes (comma for multiple)"
              placeholderTextColor="#9CA3AF"
              style={styles.textInput}
            />
            {facilityCrops.length > 0 && (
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
