import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Cpu,
  Folder,
  FolderOpen,
  HelpCircle,
  Info,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from 'lucide-react-native';
import { isGrowFacilityType } from '../types/telemetry';
import type {
  ConnectionMode,
  ControllerModel,
  CropCycleRecord,
  FacilityNode,
  FacilityType,
  FarmEstate,
  GatewayLogEntry,
  GatewayRouteMode,
  GatewayRuntimeStatus,
  IntelliLinkGateway,
  SiteTask,
} from '../types/telemetry';
import type { MobileAppRole } from '../utils/authSession';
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
import {
  getControllerCropList,
  getControllerSensorSummary,
  normalizeCropKey,
  resolveControllerHardwareContext,
  STANDARD_CROP_OPTIONS,
} from '../utils/cropCatalog';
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
    updates: { name: string; location: string; crop?: string }
  ) => { ok: true } | { ok: false; error: string };
  onDeleteFarm: (farmId: string) => { ok: true } | { ok: false; error: string };
}

export const FarmsHomeView: React.FC<FarmsHomeViewProps> = ({
  farms,
  attentionCount,
  onOpenFarm,
  onRenameFarm,
  onDeleteFarm,
}) => {
  const [showSiteGuide, setShowSiteGuide] = useState(false);
  const [editingFarmId, setEditingFarmId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftLocation, setDraftLocation] = useState('');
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
  };

  const saveEdit = (farmId: string) => {
    const res = onRenameFarm(farmId, {
      name: draftName,
      location: draftLocation,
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

              <View style={styles.farmCardFooter}>
                <Text style={styles.farmMeta}>
                  {farm.facilities.length}{' '}
                  {farm.facilities.length === 1 ? 'Facility' : 'Facilities'} · {ctrlCount} Ctrl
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
                <Text style={styles.inputLabel}>Rename Farm / Place</Text>
                <Text style={styles.mutedSmall}>Name:</Text>
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Farm Estate Name"
                  style={styles.textInput}
                />
                <Text style={styles.mutedSmall}>Place:</Text>
                <TextInput
                  value={draftLocation}
                  onChangeText={setDraftLocation}
                  placeholder="Place / Location"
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
    updates: { name: string; zone: string; crop?: string; type?: FacilityType }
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
  const [facZone, setFacZone] = useState('');
  const [facType, setFacType] = useState<FacilityType>('greenhouse');
  const [facErr, setFacErr] = useState<string | null>(null);

  const [editingFacId, setEditingFacId] = useState<string | null>(null);
  const [draftFacName, setDraftFacName] = useState('');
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
      type: facType,
      zone: facZone,
    });
    if (!res.ok) {
      setFacErr(res.error);
      return;
    }
    setFacName('');
    setFacZone('');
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
    setDraftFacZone(fac.zone);
  };

  const saveEditFac = (facId: string) => {
    const res = onRenameFacility(farm.id, facId, {
      name: draftFacName,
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
        <Text style={styles.sectionHeading}>Facilities</Text>
        <Text style={styles.mutedSmall}>
          {farm.name} · {farm.facilities.length}{' '}
          {farm.facilities.length === 1 ? 'Facility' : 'Facilities'} · {totalControllers}{' '}
          Controllers
        </Text>
      </View>

      <Modal
        transparent
        visible={showNewFacForm}
        animationType="none"
        onRequestClose={onCloseNewFacForm}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={onCloseNewFacForm}
        >
          <Pressable
            style={[styles.modalBox, { gap: 8 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <Text style={[styles.modalTitle, { flex: 1, minWidth: 0 }]}>
                New Facility in {farm.name}
              </Text>
              <TouchableOpacity onPress={onCloseNewFacForm} style={{ paddingTop: 2 }}>
                <X size={18} color="#4B5563" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Facility Name *</Text>
            <TextInput
              value={facName}
              onChangeText={setFacName}
              placeholder="e.g. Venlo Bay 03 · Nursery Expansion"
              placeholderTextColor="#9CA3AF"
              style={styles.textInput}
            />

            <Text style={[styles.inputLabel, { marginTop: 4 }]}>Facility Type</Text>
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

            <Text style={[styles.inputLabel, { marginTop: 4 }]}>Zone</Text>
            <TextInput
              value={facZone}
              onChangeText={setFacZone}
              placeholder="e.g. Zone 03 · North Wing"
              placeholderTextColor="#9CA3AF"
              style={styles.textInput}
            />

            {facErr && <Text style={styles.errorText}>{facErr}</Text>}

            <View style={[styles.actionPairRow, { marginTop: 6 }]}>
              <TouchableOpacity
                style={[styles.secondaryOutlineBtn, { flex: 1, marginTop: 0 }]}
                onPress={onCloseNewFacForm}
              >
                <Text style={styles.secondaryOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                onPress={handleCreateFacility}
              >
                <Text style={styles.primaryDarkBtnText}>Save Facility</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {farm.facilities.map((fac) => {
        const attnCountFac = fac.controllers.filter(
          (c) => c.status === 'ATTENTION' || c.alarmConfigured === false
        ).length;
        const ctrlCropList = Array.from(
          new Set(
            fac.controllers.flatMap((c) =>
              c.crops && c.crops.length > 0 ? c.crops : c.crop ? [c.crop] : []
            )
          )
        );
        const facCropsLabel =
          ctrlCropList.length > 0
            ? ctrlCropList.join(', ')
            : fac.crops && fac.crops.length > 0
              ? fac.crops.join(', ')
              : fac.crop;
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
                {hasAttention && (
                  <View style={[styles.pillBadge, { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.pillBadgeText, { color: '#B45309' }]}>
                      {attnCountFac} ATTENTION
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.mutedSmall}>
                {FACILITY_TYPE_LABELS[fac.type]} · {fac.zone}
                {facCropsLabel ? ` · ${facCropsLabel}` : ''}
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
                  <Text style={styles.drillBadgeText}>Device Link</Text>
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
                <Text style={styles.inputLabel}>Rename Facility / Edit Zone</Text>
                <Text style={styles.mutedSmall}>Name:</Text>
                <TextInput
                  value={draftFacName}
                  onChangeText={setDraftFacName}
                  placeholder="Facility Name"
                  style={styles.textInput}
                />
                <Text style={styles.mutedSmall}>Zone:</Text>
                <TextInput
                  value={draftFacZone}
                  onChangeText={setDraftFacZone}
                  placeholder="Zone"
                  style={styles.textInput}
                />
                <Text style={styles.mutedSmall}>Crop:</Text>
                <TextInput
                  value={facCropsLabel || 'Assigned via Device Link'}
                  editable={false}
                  style={[
                    styles.textInput,
                    { backgroundColor: '#F3F4F6', color: '#6B7280' },
                  ]}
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
  gatewayRuntime?: GatewayRuntimeStatus | null;
  siteTasks?: SiteTask[];
  onSelectController: (controllerId: string) => void;
  onOpenLinkController: () => void;
  onToggleTask?: (taskId: string) => void;
  onAddTask?: (
    farmId: string,
    facilityId: string,
    title: string,
    category: SiteTask['category'],
    controllerSerial?: string
  ) => { ok: true } | { ok: false; error: string };
  onRescanGateway: (
    intelliLinkId: string
  ) => Promise<{ ok: boolean; message: string; devices?: string[] }> | void;
  onRenameController: (
    farmId: string,
    facilityId: string,
    controllerId: string,
    updates: { label?: string; crop?: string; areaSqM?: number }
  ) => { ok: true; canonicalCrops?: string[] } | { ok: false; error: string };
  cropCycles?: CropCycleRecord[];
  knownFarmCrops?: string[];
  onQuickLogYield?: (cropName: string) => void;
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
  userRole?: MobileAppRole;
}

export const ControllersListView: React.FC<ControllersListViewProps> = ({
  farm,
  facility,
  initialExpandedControllerId = null,
  gateways,
  gatewayLogs,
  gatewayRuntime = null,
  onSelectController,
  onOpenLinkController,
  onRescanGateway,
  onRenameController,
  onDeleteController,
  cropCycles = [],
  knownFarmCrops = [],
  onQuickLogYield,
  userRole = 'superadmin',
}) => {
  const isSuperAdmin = userRole === 'superadmin';
  const standardCropChips = (() => {
    const rawPool = [
      ...(facility.crops || []),
      ...(facility.crop ? [facility.crop] : []),
      ...STANDARD_CROP_OPTIONS,
      ...knownFarmCrops,
    ].filter(Boolean);
    const seenKeys = new Set<string>();
    const out: string[] = [];
    for (const item of rawPool) {
      const k = normalizeCropKey(item);
      if (k && !seenKeys.has(k)) {
        seenKeys.add(k);
        out.push(item);
      }
    }
    return out;
  })();
  const bayClimateCtrl =
    facility.controllers.find((c) => c.model === 'IntelliClimate Pro') ||
    farm.facilities
      .filter((f) => f.zone === facility.zone)
      .flatMap((f) => f.controllers)
      .find((c) => c.model === 'IntelliClimate Pro');
  const bayIsZoneSharedClimate = Boolean(
    bayClimateCtrl && !facility.controllers.some((c) => c.id === bayClimateCtrl.id)
  );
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
  const [areaDrafts, setAreaDrafts] = useState<Record<string, string>>({});
  const [cropSavedIds, setCropSavedIds] = useState<Record<string, boolean>>({});
  const [cropErrors, setCropErrors] = useState<Record<string, string>>({});
  const [editingCtrlId, setEditingCtrlId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [ctrlErr, setCtrlErr] = useState<string | null>(null);
  const [gwNotices, setGwNotices] = useState<Record<string, string>>({});
  const [busFoldersOpen, setBusFoldersOpen] = useState<Record<string, boolean>>({});
  const [busScannedAt, setBusScannedAt] = useState<Record<string, string>>({});
  const [scannedUsbEntries, setScannedUsbEntries] = useState<Record<string, string[]>>({});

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

  const getAreaValue = (ctrl: FacilityNode['controllers'][number]) => {
    if (areaDrafts[ctrl.id] !== undefined) return areaDrafts[ctrl.id];
    const cy = cropCycles.find((c) => c.controller_serial === ctrl.serial && c.status === 'ACTIVE');
    return String(ctrl.areaSqM || cy?.area_sqm || facility.areaSqM || 200);
  };

  const saveControllerCrop = (ctrl: FacilityNode['controllers'][number]) => {
    const raw = getCropValue(ctrl);
    const parsedArea = parseFloat(getAreaValue(ctrl));
    const res = onRenameController(farm.id, facility.id, ctrl.id, {
      crop: raw,
      areaSqM: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : undefined,
    });
    if (!res.ok) {
      setCropErrors((prev) => ({ ...prev, [ctrl.id]: res.error }));
      return;
    }
    if (res.canonicalCrops && res.canonicalCrops.length > 0) {
      setCropDrafts((prev) => ({ ...prev, [ctrl.id]: res.canonicalCrops!.join(', ') }));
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

  const handleBusScan = async (gwId: string) => {
    setGwNotices((prev) => ({ ...prev, [gwId]: `Scanning USB / RS-485 bus on ${gwId}...` }));
    const res = await onRescanGateway(gwId);
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    setBusScannedAt((prev) => ({ ...prev, [gwId]: ts }));
    setBusFoldersOpen((prev) => ({ ...prev, [gwId]: true }));
    if (res && Array.isArray(res.devices)) {
      setScannedUsbEntries((prev) => ({ ...prev, [gwId]: res.devices || [] }));
    }
    setGwNotices((prev) => ({
      ...prev,
      [gwId]: res?.message || `USB / RS-485 bus scan completed on ${gwId} at ${ts}`,
    }));
  };

  return (
    <View style={styles.screenGap}>
      <View>
        <Text style={styles.sectionHeading}>Device Link</Text>
        <Text style={styles.mutedSmall}>
          {farm.name} › {facility.name}
        </Text>
        {isGrowFacilityType(facility.type) && bayClimateCtrl && (
          <View
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 8,
              backgroundColor: '#EFF6FF',
              borderWidth: 1,
              borderColor: '#BFDBFE',
            }}
          >
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#1D4ED8' }}>
              Shared Bay Climate: {bayClimateCtrl.model} ({bayClimateCtrl.serial})
            </Text>
            <Text style={{ fontSize: 10.5, color: '#1E40AF', marginTop: 1 }}>
              {bayIsZoneSharedClimate
                ? `Air Temp, VPD & CO2 shared across ${facility.zone} crops — each crop tracks its own weight & m² in Yield.`
                : 'Air Temp, Humidity, VPD & PAR shared across all crops inside this bay; dosing & yield stay tracked per crop.'}
            </Text>
          </View>
        )}
      </View>

      {facilityGateways.map((gw, gwIdx) => {
        const mode = cardModes[gw.id] ?? null;
        const isDevicesOpen = mode === 'devices';
        const isInfoOpen = mode === 'info';
        const isBusFolderOpen = busFoldersOpen[gw.id] ?? true;
        const gwDevices = facility.controllers.filter((c) => {
          const cid = (c.intelliLinkId || '').trim().toLowerCase();
          if (cid === gw.id.toLowerCase()) return true;
          return (
            gwIdx === 0 &&
            !facilityGateways.some((other) => other.id.toLowerCase() === cid)
          );
        });
        const hasAttn = gwDevices.some(
          (c) => c.status === 'ATTENTION' || c.alarmConfigured === false
        );
        const gwLogs = gatewayLogs
          .filter((l) => l.intelliLinkId.toLowerCase() === gw.id.toLowerCase())
          .slice(0, 4);
        const runtimeUsb: string[] =
          gatewayRuntime &&
            gatewayRuntime.gatewayId.toLowerCase() === gw.id.toLowerCase()
            ? gatewayRuntime.usbDevices.map((d) =>
              typeof d === 'string'
                ? d
                : `${d.port} · ${d.model} (${d.serial})`
            )
            : [];
        const rawScannedList = Array.from(
          new Set([...(scannedUsbEntries[gw.id] || []), ...runtimeUsb])
        );
        const newScannedDevices = rawScannedList.filter(
          (entry) =>
            !gwDevices.some(
              (c) =>
                entry.toLowerCase().includes(c.serial.toLowerCase()) ||
                entry.toLowerCase().includes((c.usbPort || '').toLowerCase())
            )
        );
        const gwNotice = gwNotices[gw.id];
        const scannedStamp = busScannedAt[gw.id];

        return (
          <View
            key={gw.id}
            style={[styles.listCard, (isDevicesOpen || isInfoOpen) && styles.listCardSelected]}
          >
            {/* Card Header Row: Clicking Card Toggles Connected Devices; Dedicated (i) Button Toggles Link Information */}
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
                  <Text numberOfLines={1} style={styles.mutedSmall}>
                    {gwDevices.length}{' '}
                    {gwDevices.length === 1 ? 'Connected Device' : 'Connected Devices'}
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
                accessibilityLabel={`Link information for ${gw.id}`}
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

                        {isGrowFacilityType(facility.type) && (() => {
                          const sensorInfo = getControllerSensorSummary(ctrl);
                          const hwCtx = resolveControllerHardwareContext(farm, facility, ctrl);
                          const assignedCrops = getControllerCropList(ctrl);
                          const ctrlCycle = cropCycles.find(
                            (cy) => cy.controller_serial === ctrl.serial && cy.status === 'ACTIVE'
                          );
                          return (
                            <View style={{ gap: 6 }}>
                              <View
                                style={{
                                  backgroundColor: sensorInfo.isClimateOnly ? '#EFF6FF' : '#F8FAFC',
                                  borderRadius: 7,
                                  paddingVertical: 5,
                                  paddingHorizontal: 8,
                                  borderWidth: 1,
                                  borderColor: sensorInfo.isClimateOnly ? '#BFDBFE' : '#E2E8F0',
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: '700',
                                    color: sensorInfo.isClimateOnly ? '#1D4ED8' : '#334155',
                                  }}
                                >
                                  {sensorInfo.sensorRoleLabel}
                                </Text>
                              </View>

                              <Text style={[styles.inputLabel, { marginBottom: 0 }]}>
                                Crop(s) + Area (m²) Monitored Here · Syncs Cycle & Yield
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <TextInput
                                  value={getCropValue(ctrl)}
                                  onChangeText={(txt) => {
                                    setCropDrafts((prev) => ({ ...prev, [ctrl.id]: txt }));
                                    setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: false }));
                                  }}
                                  placeholder="Type crop(s), e.g. Cherry Tomatoes, Basil"
                                  placeholderTextColor="#9CA3AF"
                                  style={[styles.textInput, { flex: 1 }]}
                                />
                                <TextInput
                                  value={getAreaValue(ctrl)}
                                  onChangeText={(txt) => {
                                    setAreaDrafts((prev) => ({ ...prev, [ctrl.id]: txt }));
                                    setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: false }));
                                  }}
                                  keyboardType="numeric"
                                  placeholder="m²"
                                  style={[styles.textInput, { width: 64, textAlign: 'center' }]}
                                />
                                <TouchableOpacity
                                  onPress={() => saveControllerCrop(ctrl)}
                                  style={{
                                    backgroundColor: '#15803D',
                                    paddingVertical: 9,
                                    paddingHorizontal: 12,
                                    borderRadius: 8,
                                  }}
                                >
                                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                                    Save
                                  </Text>
                                </TouchableOpacity>
                              </View>
                              <View style={styles.presetRow}>
                                {standardCropChips.slice(0, 8).map((cOption) => {
                                  const draftTokens = getCropValue(ctrl)
                                    .split(',')
                                    .map((s) => normalizeCropKey(s))
                                    .filter(Boolean);
                                  const isSelected = draftTokens.includes(normalizeCropKey(cOption));
                                  return (
                                    <TouchableOpacity
                                      key={`${ctrl.id}-${cOption}`}
                                      style={[styles.presetBtn, isSelected && styles.presetBtnActive]}
                                      onPress={() => {
                                        const parts = getCropValue(ctrl)
                                          .split(',')
                                          .map((s) => s.trim())
                                          .filter(Boolean);
                                        const exists = parts.some(
                                          (p) => normalizeCropKey(p) === normalizeCropKey(cOption)
                                        );
                                        const next = exists
                                          ? parts.filter((p) => normalizeCropKey(p) !== normalizeCropKey(cOption))
                                          : [...parts, cOption];
                                        setCropDrafts((prev) => ({ ...prev, [ctrl.id]: next.join(', ') }));
                                        setCropSavedIds((prev) => ({ ...prev, [ctrl.id]: false }));
                                      }}
                                    >
                                      <Text style={[styles.presetText, isSelected && styles.presetTextActive]}>
                                        {cOption}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                              {assignedCrops.length > 1 && (
                                <Text style={{ fontSize: 10.5, color: '#0369A1', fontWeight: '700' }}>
                                  Shared Controller ({assignedCrops.length} crops on {ctrl.serial}): shared{' '}
                                  {sensorInfo.isClimateOnly ? 'climate readings (VPD/Temp/RH/CO2)' : 'dosing & EC/pH sensors'}; Yield tracks area & kg per crop separately.
                                </Text>
                              )}
                              {ctrlCycle && (
                                <View
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    backgroundColor: '#F0FDF4',
                                    borderWidth: 1,
                                    borderColor: '#BBF7D0',
                                    borderRadius: 8,
                                    padding: 7,
                                    gap: 6,
                                  }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#14532D' }}>
                                      Active Cycle Day {ctrlCycle.summary?.days_elapsed ?? 1} · {ctrlCycle.area_sqm} m²
                                    </Text>
                                    <Text style={{ fontSize: 10, color: '#15803D' }}>
                                      {sensorInfo.isClimateOnly
                                        ? `Avg VPD ${ctrlCycle.summary?.avg_vpd?.toFixed(2) ?? facility.metrics.vpd.toFixed(2)} kPa · Temp ${ctrlCycle.summary?.avg_temp_air?.toFixed(1) ?? '24.0'}°C`
                                        : `Avg EC ${ctrlCycle.summary?.avg_ec?.toFixed(2) ?? facility.metrics.ec.toFixed(2)} · ${ctrlCycle.summary?.total_doses ?? 0} doses${hwCtx.climateCtrl ? ` · VPD ${hwCtx.climateCtrl.serial}` : ''}`}
                                    </Text>
                                  </View>
                                  {onQuickLogYield && (
                                    <TouchableOpacity
                                      onPress={() => onQuickLogYield(assignedCrops[0] || ctrlCycle.crop_name)}
                                      style={{
                                        backgroundColor: '#0F172A',
                                        paddingVertical: 5,
                                        paddingHorizontal: 9,
                                        borderRadius: 6,
                                      }}
                                    >
                                      <Text style={{ color: '#34D399', fontSize: 10.5, fontWeight: '800' }}>
                                        Log Yield ›
                                      </Text>
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}
                              {cropSaved && (
                                <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                                  Saved crop(s) & area ({getAreaValue(ctrl)} m²) → synced to Yield.
                                </Text>
                              )}
                              {cropErr && <Text style={styles.errorText}>{cropErr}</Text>}
                            </View>
                          );
                        })()}

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <TouchableOpacity
                            onPress={() => startEditLabel(ctrl.id, displayName)}
                            style={styles.crumbChip}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Pencil size={10} color="#4B5563" />
                              <Text style={styles.crumbChipText}>
                                {isEditingName
                                  ? 'Close'
                                  : isSuperAdmin
                                    ? 'Rename / Remove Device'
                                    : 'Rename Device'}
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
                              {isSuperAdmin && (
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
                              )}
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}

            {/* Dropdown 2: Separate (i) Button -> Structured Link Information, USB Bus Folder & Connection Log */}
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
                    gap: 8,
                  }}
                >
                  <View style={styles.rowGap8}>
                    <Wifi size={14} color="#34D399" />
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#F8FAFC' }}>
                      Link Information
                    </Text>
                  </View>

                  <View
                    style={{
                      backgroundColor: '#1E293B',
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: '#334155',
                      padding: 9,
                      gap: 5,
                    }}
                  >
                    <View style={styles.rowBetweenCenter}>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#94A3B8' }}>
                        Device Name
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: '#F8FAFC',
                          fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                        }}
                      >
                        {gw.id}
                      </Text>
                    </View>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#94A3B8' }}>
                        Endpoint IP
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: '#34D399',
                          fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                        }}
                      >
                        {gw.lanUrl || `http://${gw.ipAddress}:8080`}
                      </Text>
                    </View>
                    <View style={styles.rowBetweenCenter}>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#94A3B8' }}>
                        Model
                      </Text>
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#CBD5E1', flexShrink: 1, textAlign: 'right' }}>
                        {gw.hardware} · {gw.firmware}
                      </Text>
                    </View>
                    {gw.mdnsHost ? (
                      <View style={styles.rowBetweenCenter}>
                        <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#94A3B8' }}>
                          mDNS Host
                        </Text>
                        <Text
                          style={{
                            fontSize: 10.5,
                            color: '#CBD5E1',
                            fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                          }}
                        >
                          {gw.mdnsHost}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {isSuperAdmin && (
                    <TouchableOpacity
                      onPress={() => {
                        void handleBusScan(gw.id);
                      }}
                      style={{
                        backgroundColor: '#15803D',
                        paddingVertical: 9,
                        borderRadius: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'row',
                        gap: 6,
                      }}
                    >
                      <RefreshCw size={13} color="#FFFFFF" />
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                        Scan USB Bus
                      </Text>
                    </TouchableOpacity>
                  )}

                  {gwNotice ? (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#34D399' }}>
                      {gwNotice}
                    </Text>
                  ) : null}
                </View>

                {/* Folder-style Connected Devices Bus Tree inside (i) */}
                <View
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#CBD5E1',
                    padding: 10,
                    gap: 8,
                  }}
                >
                  <TouchableOpacity
                    onPress={() =>
                      setBusFoldersOpen((prev) => ({ ...prev, [gw.id]: !isBusFolderOpen }))
                    }
                    style={styles.rowBetweenCenter}
                  >
                    <View style={[styles.rowGap8, { flex: 1, minWidth: 0 }]}>
                      {isBusFolderOpen ? (
                        <FolderOpen size={16} color="#15803D" />
                      ) : (
                        <Folder size={16} color="#475569" />
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                          Connected Devices ({gwDevices.length + newScannedDevices.length})
                        </Text>
                        <Text style={{ fontSize: 10, color: '#64748B' }}>
                          {scannedStamp ? `USB Bus Scanned @ ${scannedStamp}` : 'USB / RS-485 Bus Folder'}
                        </Text>
                      </View>
                    </View>
                    <ChevronDown
                      size={14}
                      color="#475569"
                      style={{ transform: [{ rotate: isBusFolderOpen ? '180deg' : '0deg' }] }}
                    />
                  </TouchableOpacity>

                  {isBusFolderOpen && (
                    <View
                      style={{
                        marginLeft: 8,
                        paddingLeft: 10,
                        borderLeftWidth: 2,
                        borderLeftColor: '#CBD5E1',
                        gap: 6,
                      }}
                    >
                      {gwDevices.length === 0 && newScannedDevices.length === 0 ? (
                        <Text style={styles.mutedSmall}>
                          Folder empty — plug a controller into {gw.id} and tap Scan USB Bus.
                        </Text>
                      ) : (
                        <>
                          {gwDevices.map((dev) => {
                            const devAttn = dev.status === 'ATTENTION' || dev.alarmConfigured === false;
                            return (
                              <TouchableOpacity
                                key={`folder-${dev.id}`}
                                onPress={() => onSelectController(dev.id)}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  backgroundColor: '#F8FAFC',
                                  borderRadius: 8,
                                  borderWidth: 1,
                                  borderColor: '#E2E8F0',
                                  paddingHorizontal: 9,
                                  paddingVertical: 7,
                                }}
                              >
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>
                                    └ {dev.usbPort} · {dev.label || dev.model}
                                  </Text>
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      color: '#64748B',
                                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                                    }}
                                  >
                                    {dev.model} · {dev.serial}
                                  </Text>
                                </View>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                  {scannedStamp && (
                                    <View style={[styles.pillBadge, { backgroundColor: '#EFF6FF' }]}>
                                      <Text style={[styles.pillBadgeText, { color: '#1D4ED8' }]}>
                                        VERIFIED
                                      </Text>
                                    </View>
                                  )}
                                  <View
                                    style={[
                                      styles.pillBadge,
                                      { backgroundColor: devAttn ? '#FEF3C7' : '#DCFCE7' },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.pillBadgeText,
                                        { color: devAttn ? '#B45309' : '#15803D' },
                                      ]}
                                    >
                                      {devAttn ? 'ATTENTION' : 'ONLINE'}
                                    </Text>
                                  </View>
                                </View>
                              </TouchableOpacity>
                            );
                          })}

                          {newScannedDevices.map((usbName) => (
                            <View
                              key={`new-usb-${usbName}`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                backgroundColor: '#ECFDF5',
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: '#6EE7B7',
                                paddingHorizontal: 9,
                                paddingVertical: 7,
                              }}
                            >
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#065F46' }}>
                                  └ {usbName}
                                </Text>
                                <Text style={{ fontSize: 10, color: '#047857' }}>
                                  Detected on USB scan · Ready to link
                                </Text>
                              </View>
                              <TouchableOpacity
                                onPress={onOpenLinkController}
                                style={{
                                  backgroundColor: '#15803D',
                                  borderRadius: 6,
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                }}
                              >
                                <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>
                                  NEW · Link ›
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </>
                      )}
                    </View>
                  )}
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
  userRole?: MobileAppRole;
  knownFarmCrops?: string[];
}

export const LinkControllerView: React.FC<LinkControllerViewProps> = ({
  farm,
  facility,
  gateways,
  onLink,
  knownFarmCrops = [],
  userRole = 'superadmin',
}) => {
  const isSuperAdmin = userRole === 'superadmin';
  const defaultGw =
    gateways.find((g) => g.facilityIds?.includes(facility.id)) ||
    gateways.find((g) => g.farmId === farm.id) ||
    gateways[0];
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [crop, setCrop] = useState('');
  const [areaSqMInput, setAreaSqMInput] = useState(String(facility.areaSqM || 200));
  const [showCtrlScanner, setShowCtrlScanner] = useState(false);
  const [model, setModel] = useState<ControllerModel>('IntelliDose Controller');
  const [serial, setSerial] = useState('ID-7104-NZ');
  const [intelliLinkId, setIntelliLinkId] = useState(defaultGw.id);
  const [usbPort, setUsbPort] = useState('USB-1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const facilityCrops = Array.from(
    new Set([
      ...(facility.crops || []),
      ...(facility.crop ? [facility.crop] : []),
      ...knownFarmCrops,
      ...STANDARD_CROP_OPTIONS,
    ].filter(Boolean))
  );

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
    const parsedArea = parseFloat(areaSqMInput);
    const res = onLink({
      farmId: farm.id,
      facilityId: facility.id,
      label: label.trim() || undefined,
      crop: isGrowFacilityType(facility.type) ? crop.trim() || undefined : undefined,
      areaSqM: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : undefined,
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
          {isSuperAdmin && (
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
          )}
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
              5. Crop(s) & Area (m²) Monitored * (comma-separated for multiple)
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                value={crop}
                onChangeText={setCrop}
                placeholder="Tap chip below or type crop..."
                placeholderTextColor="#9CA3AF"
                style={[styles.textInput, { flex: 1 }]}
              />
              <TextInput
                value={areaSqMInput}
                onChangeText={setAreaSqMInput}
                keyboardType="numeric"
                placeholder="m²"
                style={[styles.textInput, { width: 70, textAlign: 'center' }]}
              />
            </View>
            {facilityCrops.length > 0 && (
              <View style={styles.presetRow}>
                {facilityCrops.slice(0, 6).map((cName) => {
                  const selected = crop
                    .split(',')
                    .map((s) => normalizeCropKey(s))
                    .includes(normalizeCropKey(cName));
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
                          (p) => normalizeCropKey(p) === normalizeCropKey(cName)
                        );
                        const next = exists
                          ? parts.filter((p) => normalizeCropKey(p) !== normalizeCropKey(cName))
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
