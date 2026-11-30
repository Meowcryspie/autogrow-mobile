import React, { useState } from 'react';
import { Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  ArrowLeft,
  ChevronRight,
  Cpu,
  Plus,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Wifi,
} from 'lucide-react-native';
import * as Updates from 'expo-updates';
import type {
  ConnectionMode,
  ControllerModel,
  FacilityNode,
  FacilityType,
  FarmEstate,
  IntelliLinkGateway,
  YieldBatchRecord,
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
import { FarmOneSvg, FarmTwoSvg } from './graphics/NativeGraphics';
import { mobileStyles as styles } from '../styles/mobileStyles';

interface FarmsHomeViewProps {
  farms: FarmEstate[];
  attentionCount: number;
  connectionMode: ConnectionMode;
  statusBadgeText: string;
  statusBadgeColor: string;
  statusBadgeBg: string;
  onOpenFarm: (farmId: string) => void;
  onOpenAddFarm: () => void;
}

export const FarmsHomeView: React.FC<FarmsHomeViewProps> = ({
  farms,
  attentionCount,
  connectionMode,
  statusBadgeText,
  statusBadgeColor,
  statusBadgeBg,
  onOpenFarm,
  onOpenAddFarm,
}) => {
  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenStart}>
        <View style={{ flex: 1 }}>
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

        <View style={[styles.pillBadge, { backgroundColor: statusBadgeBg }]}>
          <Text style={[styles.pillBadgeText, { color: statusBadgeColor }]}>
            {statusBadgeText}
          </Text>
        </View>
      </View>

      {/* First Page Action: Only Add Farm / Place */}
      <TouchableOpacity
        style={styles.primaryEmeraldBtn}
        onPress={onOpenAddFarm}
        activeOpacity={0.85}
      >
        <Plus size={16} color="#FFFFFF" />
        <Text style={styles.primaryDarkBtnText}>Add Farm / Place</Text>
      </TouchableOpacity>

      {/* 2 Stat Cards Only: Farms count & Total Attention Needed */}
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

      {/* Farm Container Cards */}
      {farms.map((farm) => {
        const ctrlCount = farm.facilities.reduce(
          (sum, fac) => sum + fac.controllers.length,
          0
        );
        const hasAttention = farm.facilities.some((fac) =>
          fac.controllers.some((c) => c.status === 'ATTENTION')
        );
        const growingFacs = farm.facilities.filter((f) => f.metrics.ec > 0);
        const avgEc =
          growingFacs.length > 0
            ? (
                growingFacs.reduce((sum, f) => sum + f.metrics.ec, 0) /
                growingFacs.length
              ).toFixed(2)
            : '0.00';

        return (
          <TouchableOpacity
            key={farm.id}
            style={styles.farmCard}
            onPress={() => onOpenFarm(farm.id)}
            activeOpacity={0.88}
          >
            <View style={styles.farmArtWrap}>
              {farm.visualKind === 'polybay' ? <FarmTwoSvg /> : <FarmOneSvg />}
            </View>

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
                  {hasAttention ? '1 ATTENTION' : 'ALL ONLINE'}
                </Text>
              </View>
              <Text style={styles.mutedSmall}>{farm.location}</Text>
            </View>

            <Text style={styles.farmTitle}>{farm.name}</Text>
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
        );
      })}
    </View>
  );
};

interface FacilitiesListViewProps {
  farm: FarmEstate;
  onBackToFarms: () => void;
  onOpenFacility: (facilityId: string) => void;
  onAddFacility: (
    farmId: string,
    input: AddFacilityInput
  ) => { ok: true; facilityId: string } | { ok: false; error: string };
}

export const FacilitiesListView: React.FC<FacilitiesListViewProps> = ({
  farm,
  onBackToFarms,
  onOpenFacility,
  onAddFacility,
}) => {
  const [showNewFacForm, setShowNewFacForm] = useState(false);
  const [facName, setFacName] = useState('');
  const [facCrop, setFacCrop] = useState(farm.crop);
  const [facType, setFacType] = useState<FacilityType>('greenhouse');
  const [facErr, setFacErr] = useState<string | null>(null);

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
    setShowNewFacForm(false);
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <TouchableOpacity onPress={onBackToFarms} style={styles.backLinkRow}>
          <ArrowLeft size={14} color="#15803D" />
          <Text style={styles.backLinkText}>All Farms</Text>
        </TouchableOpacity>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            FACILITIES
          </Text>
        </View>
      </View>

      <View>
        <Text style={styles.sectionHeading}>{farm.name}</Text>
        <Text style={styles.mutedSmall}>
          {farm.location} · {farm.facilities.length}{' '}
          {farm.facilities.length === 1 ? 'Facility' : 'Facilities'} · {totalControllers}{' '}
          Controllers
        </Text>
      </View>

      {/* Inside Farm: Only Add Facility (controllers attach inside each facility) */}
      <TouchableOpacity
        style={styles.primaryEmeraldBtn}
        onPress={() => setShowNewFacForm((v) => !v)}
        activeOpacity={0.85}
      >
        <Plus size={15} color="#FFFFFF" />
        <Text style={styles.primaryDarkBtnText}>Add Facility</Text>
      </TouchableOpacity>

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
          <Text style={[styles.inputLabel, { marginTop: 8 }]}>Crop / Usage</Text>
          <TextInput
            value={facCrop}
            onChangeText={setFacCrop}
            placeholder="e.g. Sweet Basil"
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
        const hasAttention = fac.controllers.some((c) => c.status === 'ATTENTION');
        return (
          <TouchableOpacity
            key={fac.id}
            style={styles.listCard}
            onPress={() => onOpenFacility(fac.id)}
            activeOpacity={0.85}
          >
            <View style={styles.rowBetweenCenter}>
              <View style={[styles.rowGap8, { flex: 1 }]}>
                <View
                  style={[
                    styles.dotIndicator,
                    { backgroundColor: hasAttention ? '#D97706' : '#15803D' },
                  ]}
                />
                <Text style={[styles.farmTitle, { fontSize: 14.5, flex: 1 }]}>
                  {fac.name}
                </Text>
              </View>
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

            <Text style={styles.mutedSmall}>
              {FACILITY_TYPE_LABELS[fac.type]} · {fac.zone} · {fac.crop}
            </Text>

            <View style={styles.farmCardFooter}>
              <Text style={styles.farmMeta}>
                Target EC: {fac.metrics.targetEc.toFixed(1)} mS · pH{' '}
                {fac.metrics.ph.toFixed(2)}
              </Text>
              <View style={styles.drillBadge}>
                <Text style={styles.drillBadgeText}>
                  {fac.controllers.length} Ctrl
                </Text>
                <ChevronRight size={12} color="#34D399" />
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

interface ControllersListViewProps {
  farm: FarmEstate;
  facility: FacilityNode;
  selectedControllerId: string;
  onBackToFacilities: () => void;
  onJumpToFarms: () => void;
  onSelectController: (controllerId: string) => void;
  onOpenLinkController: () => void;
}

export const ControllersListView: React.FC<ControllersListViewProps> = ({
  farm,
  facility,
  selectedControllerId,
  onBackToFacilities,
  onJumpToFarms,
  onSelectController,
  onOpenLinkController,
}) => {
  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <TouchableOpacity onPress={onBackToFacilities} style={styles.backLinkRow}>
          <ArrowLeft size={14} color="#15803D" />
          <Text style={styles.backLinkText}>Back to Facilities</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onJumpToFarms} style={styles.crumbChip}>
          <Text style={styles.crumbChipText}>All Farms</Text>
        </TouchableOpacity>
      </View>

      <View>
        <Text style={styles.sectionHeading}>Controllers</Text>
        <Text style={styles.mutedSmall}>
          {farm.name} › {facility.name}
        </Text>
      </View>

      {/* Link / Scan Controller via IntelliLink Raspberry Pi belongs strictly inside Facilities -> Controllers */}
      <TouchableOpacity
        style={styles.primaryDarkBtn}
        onPress={onOpenLinkController}
        activeOpacity={0.85}
      >
        <Cpu size={15} color="#34D399" />
        <Text style={styles.primaryDarkBtnText}>
          Link / Scan Controller (IntelliLink)
        </Text>
      </TouchableOpacity>

      <Text style={styles.mutedSmall}>
        Select a controller managed by IntelliLink to open dosing controls & live sensor readings:
      </Text>

      {facility.controllers.map((ctrl) => {
        const isAttn = ctrl.status === 'ATTENTION';
        const isSel = ctrl.id === selectedControllerId;
        return (
          <TouchableOpacity
            key={ctrl.id}
            style={[styles.listCard, isSel && styles.listCardSelected]}
            onPress={() => onSelectController(ctrl.id)}
            activeOpacity={0.85}
          >
            <View style={styles.rowBetweenCenter}>
              <View style={[styles.rowGap8, { flex: 1 }]}>
                <View
                  style={[
                    styles.dotIndicator,
                    { backgroundColor: isAttn ? '#D97706' : '#15803D' },
                  ]}
                />
                <Text style={[styles.farmTitle, { fontSize: 15, flex: 1 }]}>
                  {ctrl.model}
                </Text>
              </View>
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
                  {ctrl.status}
                </Text>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.monoSmall}>
                {ctrl.serial} · {ctrl.intelliLinkId} ({ctrl.usbPort})
              </Text>
            </View>

            <View style={styles.farmCardFooter}>
              <Text style={styles.mutedSmall}>
                {ctrl.ipAddress} · {ctrl.rssi} dBm · {ctrl.doseCountHour} DC/h
              </Text>
              <View style={styles.drillBadge}>
                <Text style={styles.drillBadgeText}>
                  Controls & {ctrl.sensors.length} Probes
                </Text>
                <ChevronRight size={12} color="#34D399" />
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

interface AddFarmViewProps {
  onBack: () => void;
  onCreateFarm: (
    input: AddFarmInput
  ) => { ok: true; farmId: string } | { ok: false; error: string };
}

export const AddFarmView: React.FC<AddFarmViewProps> = ({
  onBack,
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
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <TouchableOpacity onPress={onBack} style={styles.backLinkRow}>
          <ArrowLeft size={14} color="#15803D" />
          <Text style={styles.backLinkText}>Back to Farms</Text>
        </TouchableOpacity>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            NEW FARM / PLACE
          </Text>
        </View>
      </View>

      <View>
        <Text style={styles.sectionHeading}>Add Farm or Place</Text>
        <Text style={styles.mutedSmall}>
          Create your growing site first, then inspect its facilities and scan
          your IntelliLink controllers inside.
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

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>
          Location / Region *
        </Text>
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

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>
          First Facility Name
        </Text>
        <TextInput
          value={starterFacilityName}
          onChangeText={setStarterFacilityName}
          placeholder="e.g. Venlo Bay 01"
          placeholderTextColor="#9CA3AF"
          style={styles.textInput}
        />

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>
          Initial Facility Preset
        </Text>
        <View style={styles.presetRow}>
          <TouchableOpacity
            style={[
              styles.presetBtn,
              template === 'starter' && styles.presetBtnActive,
            ]}
            onPress={() => setTemplate('starter')}
          >
            <Text
              style={[
                styles.presetText,
                template === 'starter' && styles.presetTextActive,
              ]}
            >
              Starter Glasshouse
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.presetBtn,
              template === 'minimal' && styles.presetBtnActive,
            ]}
            onPress={() => setTemplate('minimal')}
          >
            <Text
              style={[
                styles.presetText,
                template === 'minimal' && styles.presetTextActive,
              ]}
            >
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
  onBack: () => void;
  onLink: (
    input: LinkControllerInput
  ) => { ok: true; controllerId: string } | { ok: false; error: string };
}

export const LinkControllerView: React.FC<LinkControllerViewProps> = ({
  farm,
  facility,
  gateways,
  onBack,
  onLink,
}) => {
  const defaultGw = gateways.find((g) => g.farmId === farm.id) || gateways[0];
  const [model, setModel] = useState<ControllerModel>('IntelliDose Controller');
  const [serial, setSerial] = useState('ID-7104-NZ');
  const [intelliLinkId, setIntelliLinkId] = useState(defaultGw.id);
  const [usbPort, setUsbPort] = useState('USB-1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = () => {
    setErrorMsg(null);
    const res = onLink({
      farmId: farm.id,
      facilityId: facility.id,
      model,
      serial,
      intelliLinkId,
      usbPort,
    });
    if (!res.ok) {
      setErrorMsg(res.error);
    }
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <TouchableOpacity onPress={onBack} style={styles.backLinkRow}>
          <ArrowLeft size={14} color="#15803D" />
          <Text style={styles.backLinkText}>Back to Controllers</Text>
        </TouchableOpacity>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            INTELLILINK BRIDGE
          </Text>
        </View>
      </View>

      <View>
        <Text style={styles.sectionHeading}>Scan & Link Controller</Text>
        <Text style={styles.mutedSmall}>
          Target Facility: {farm.name} › {facility.name}
        </Text>
      </View>

      <View style={styles.whiteCard}>
        <Text style={styles.inputLabel}>1. Select IntelliLink Raspberry Pi Gateway</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {gateways.map((gw) => {
            const active = gw.id === intelliLinkId;
            return (
              <TouchableOpacity
                key={gw.id}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
                onPress={() => setIntelliLinkId(gw.id)}
              >
                <Text
                  style={[styles.presetText, active && styles.presetTextActive]}
                >
                  {gw.id}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>2. Physical Connection Port on IntelliLink</Text>
        <View style={[styles.presetRow, { marginBottom: 10 }]}>
          {(['USB-1', 'USB-2', 'USB-3', 'Inline-1'] as const).map((port) => {
            const active = port === usbPort;
            return (
              <TouchableOpacity
                key={port}
                style={[styles.presetBtn, active && styles.presetBtnActive]}
                onPress={() => setUsbPort(port)}
              >
                <Text
                  style={[styles.presetText, active && styles.presetTextActive]}
                >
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
                <Text
                  style={[styles.presetText, active && styles.presetTextActive]}
                >
                  {m.replace(' Controller', '').replace(' 16-Ch', '')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.inputLabel}>4. Controller Serial / QR Code *</Text>
        <TextInput
          value={serial}
          onChangeText={setSerial}
          placeholder="e.g. ID-7104-NZ"
          placeholderTextColor="#9CA3AF"
          autoCapitalize="characters"
          autoCorrect={false}
          style={styles.textInput}
        />

        <Text style={{ fontSize: 11, color: '#4B5563', marginTop: 10, lineHeight: 16 }}>
          Once paired, IntelliLink automatically discovers the wired EC, pH,
          Water Temp, VPD, and dosing channels from the hardware controller.
        </Text>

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

interface DeviceHubViewProps {
  farms: FarmEstate[];
  gateways: IntelliLinkGateway[];
  onInspectController: (
    farmId: string,
    facilityId: string,
    controllerId: string
  ) => void;
}

export const DeviceHubView: React.FC<DeviceHubViewProps> = ({
  farms,
  gateways,
  onInspectController,
}) => {
  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View>
          <Text style={styles.sectionHeading}>IntelliLink Gateways</Text>
          <Text style={styles.mutedSmall}>
            Raspberry Pi Bridges & USB/Inline Site Controllers
          </Text>
        </View>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            {gateways.length} GATEWAYS
          </Text>
        </View>
      </View>

      {gateways.map((gw) => {
        const farmObj = farms.find((f) => f.id === gw.farmId);
        const childControllers: {
          farmId: string;
          facilityId: string;
          facilityName: string;
          ctrl: FacilityNode['controllers'][number];
        }[] = [];

        farms.forEach((f) =>
          f.facilities.forEach((fac) =>
            fac.controllers.forEach((c) => {
              if (c.intelliLinkId === gw.id) {
                childControllers.push({
                  farmId: f.id,
                  facilityId: fac.id,
                  facilityName: fac.name,
                  ctrl: c,
                });
              }
            })
          )
        );

        return (
          <View key={gw.id} style={styles.whiteCard}>
            <View style={styles.rowBetweenCenter}>
              <View style={[styles.rowGap8, { flex: 1 }]}>
                <Cpu size={16} color="#15803D" />
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', flex: 1 }}>
                  {gw.id}
                </Text>
              </View>
              <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
                <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
                  {gw.status}
                </Text>
              </View>
            </View>
            <Text style={[styles.mutedSmall, { marginTop: 3 }]}>
              {gw.hardware} · {gw.uplink} · {gw.ipAddress}
            </Text>
            <Text style={[styles.monoSmall, { marginTop: 2, marginBottom: 8 }]}>
              Site: {farmObj?.name || 'Assigned Estate'} · {gw.firmware}
            </Text>

            <View style={{ gap: 6 }}>
              {childControllers.map((entry) => {
                const isAttn = entry.ctrl.status === 'ATTENTION';
                return (
                  <TouchableOpacity
                    key={entry.ctrl.id}
                    style={{
                      borderWidth: 1,
                      borderColor: isAttn ? '#FCD34D' : '#E5E7EB',
                      backgroundColor: isAttn ? '#FFFBEB' : '#F9FAFB',
                      borderRadius: 10,
                      padding: 10,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                    onPress={() =>
                      onInspectController(
                        entry.farmId,
                        entry.facilityId,
                        entry.ctrl.id
                      )
                    }
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                        {entry.ctrl.usbPort} · {entry.ctrl.model} ({entry.ctrl.serial})
                      </Text>
                      <Text style={styles.mutedSmall}>
                        {entry.facilityName} · {entry.ctrl.sensors.length} Probes
                      </Text>
                    </View>
                    <ChevronRight size={14} color="#4B5563" />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
};

interface YieldTabViewProps {
  farms: FarmEstate[];
  batches: YieldBatchRecord[];
}

export const YieldTabView: React.FC<YieldTabViewProps> = ({ farms, batches }) => {
  const totalKg = batches.reduce((sum, b) => sum + b.totalKg, 0);
  const avgGradeA = (
    batches.reduce((sum, b) => sum + b.gradeAPercent, 0) / Math.max(1, batches.length)
  ).toFixed(1);

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View>
          <Text style={styles.sectionHeading}>Farm Yield Output</Text>
          <Text style={styles.mutedSmall}>
            SCADA Harvest Analytics Across {farms.length} Estates
          </Text>
        </View>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            HARVEST LIVE
          </Text>
        </View>
      </View>

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Total Harvest</Text>
          <Text style={styles.kpiValue}>{(totalKg / 1000).toFixed(1)}t</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Grade A Quality</Text>
          <Text style={[styles.kpiValue, { color: '#15803D' }]}>{avgGradeA}%</Text>
        </View>
      </View>

      {batches.map((b) => {
        const farmName = farms.find((f) => f.id === b.farmId)?.name || 'Commercial Estate';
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
              {farmName} · {b.facilityName}
            </Text>
            <View style={styles.farmCardFooter}>
              <Text style={styles.farmMeta}>
                <Text style={{ fontWeight: '800', color: '#111827' }}>
                  {b.totalKg.toLocaleString()} kg
                </Text>{' '}
                · {b.yieldDensity} kg/m²
              </Text>
              <Text style={styles.farmEcStrong}>
                Grade A {b.gradeAPercent}% · {b.avgBrix}°Bx
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
};

interface ProfileViewProps {
  endpointUrl: string;
  hasToken: boolean;
  connectionMode: ConnectionMode;
  onConfigureConnection: (
    rawEndpoint: string,
    token: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onResetCredentials: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  endpointUrl,
  hasToken,
  connectionMode,
  onConfigureConnection,
  onResetCredentials,
}) => {
  const [urlInput, setUrlInput] = useState(endpointUrl);
  const [tokenInput, setTokenInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [otaStatusMsg, setOtaStatusMsg] = useState<string | null>(null);
  const [isCheckingOta, setIsCheckingOta] = useState(false);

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
        ? 'IntelliLink Edge TLS connection saved securely.'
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
      <View style={styles.whiteCard}>
        <View style={styles.rowGap8}>
          <UserCheck size={20} color="#15803D" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>
              Autogrow SCADA Operator
            </Text>
            <Text style={styles.mutedSmall}>
              Account: meowcryspie · Mode: {connectionMode}
            </Text>
          </View>
        </View>
      </View>

      {/* IntelliLink Gateway Edge Security */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 8 }]}>
          <ShieldCheck size={17} color="#15803D" />
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827' }}>
            IntelliLink Edge Gateway & TLS Security
          </Text>
        </View>
        <Text
          style={{
            fontSize: 11,
            color: '#4B5563',
            lineHeight: 16,
            marginBottom: 10,
          }}
        >
          Public access enforces HTTPS/WSS encryption. Private LAN HTTP is permitted
          strictly on local farm subnets. Bearer tokens use Keychain/Keystore
          (never Web localStorage).
        </Text>

        <Text style={styles.inputLabel}>
          IntelliLink Edge Server URL (HTTPS or Private LAN)
        </Text>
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
          Operator API Bearer Token {hasToken ? '(Saved in Vault)' : '(Optional)'}
        </Text>
        <TextInput
          value={tokenInput}
          onChangeText={setTokenInput}
          placeholder="Paste operator bearer token"
          placeholderTextColor="#9CA3AF"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.textInput}
        />

        {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
        {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}

        <TouchableOpacity
          style={[styles.primaryEmeraldBtn, { marginTop: 12 }]}
          onPress={handleSaveEdge}
        >
          <Wifi size={15} color="#FFFFFF" />
          <Text style={styles.primaryDarkBtnText}>Save & Connect Safely</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryOutlineBtn}
          onPress={handleWipe}
        >
          <Text style={styles.secondaryOutlineText}>
            Wipe Credentials & Use Safe Demo
          </Text>
        </TouchableOpacity>
      </View>

      {/* Expo Cloud CDN OTA Updater */}
      <View style={styles.whiteCard}>
        <Text
          style={{
            fontSize: 13.5,
            fontWeight: '800',
            color: '#111827',
            marginBottom: 4,
          }}
        >
          App Version & Cloud OTA Updates
        </Text>
        <Text style={{ fontSize: 11.5, color: '#6B7280', marginBottom: 8 }}>
          Version 1.0.0 · Channel:{' '}
          {Updates.channel || (Platform.OS === 'web' ? 'web' : 'expo-go / local')}
        </Text>
        {otaStatusMsg && (
          <Text
            style={{
              fontSize: 11.5,
              fontWeight: '700',
              color: '#15803D',
              marginBottom: 8,
            }}
          >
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
    </View>
  );
};
