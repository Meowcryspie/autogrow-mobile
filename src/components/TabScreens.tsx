import React, { useState } from 'react';
import { Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  Bell,
  ChevronRight,
  CircleCheck,
  Cpu,
  Pencil,
  Plus,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingUp,
  UserCheck,
  Wifi,
} from 'lucide-react-native';
import * as Updates from 'expo-updates';
import type {
  AlarmEvent,
  ConnectionMode,
  ControllerSettings,
  FacilityNode,
  FarmEstate,
  IntelliLinkGateway,
  OperatorProfile,
  YieldBatchRecord,
} from '../types/telemetry';
import type {
  AddGatewayInput,
  DerivedThresholdBreach,
  RecordHarvestInput,
} from '../hooks/useMobileTelemetry';
import { calculateHarvestMetrics } from '../utils/qrParser';
import { mobileStyles as styles } from '../styles/mobileStyles';

/* ==================== TAB 1: DEVICE (INTELLILINK GATEWAY CRUD + RENAME) ==================== */
interface DeviceHubViewProps {
  farms: FarmEstate[];
  gateways: IntelliLinkGateway[];
  onInspectController: (
    farmId: string,
    facilityId: string,
    controllerId: string
  ) => void;
  onAddGateway: (input: AddGatewayInput) => { ok: true } | { ok: false; error: string };
  onRenameGateway: (
    gatewayId: string,
    updates: { name: string; ipAddress: string; farmId: string }
  ) => { ok: true } | { ok: false; error: string };
  onDeleteGateway: (gatewayId: string) => { ok: true } | { ok: false; error: string };
}

export const DeviceHubView: React.FC<DeviceHubViewProps> = ({
  farms,
  gateways,
  onInspectController,
  onAddGateway,
  onRenameGateway,
  onDeleteGateway,
}) => {
  const [showAddGw, setShowAddGw] = useState(false);
  const [gwId, setGwId] = useState('');
  const [gwName, setGwName] = useState('');
  const [gwIp, setGwIp] = useState('192.168.10.2');
  const [gwFarmId, setGwFarmId] = useState(farms[0]?.id || '');
  const [gwUplink, setGwUplink] = useState<'Ethernet LAN' | 'Wi-Fi 2.4 GHz'>('Ethernet LAN');
  const [gwErr, setGwErr] = useState<string | null>(null);

  const [editingGwId, setEditingGwId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftIp, setDraftIp] = useState('');

  const handleCreate = () => {
    setGwErr(null);
    const res = onAddGateway({
      id: gwId,
      name: gwName,
      farmId: gwFarmId || farms[0].id,
      uplink: gwUplink,
      ipAddress: gwIp,
    });
    if (!res.ok) {
      setGwErr(res.error);
      return;
    }
    setGwId('');
    setGwName('');
    setShowAddGw(false);
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionHeading}>IntelliLink Gateways</Text>
          <Text style={styles.mutedSmall}>
            On-site Raspberry Pi Bridges & USB/Inline Site Controllers
          </Text>
        </View>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            {gateways.length} GATEWAYS
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.primaryEmeraldBtn}
        onPress={() => setShowAddGw((v) => !v)}
      >
        <Plus size={15} color="#FFFFFF" />
        <Text style={styles.primaryDarkBtnText}>Add IntelliLink Gateway</Text>
      </TouchableOpacity>

      {showAddGw && (
        <View style={styles.whiteCard}>
          <Text style={[styles.cardSubTitle, { color: '#111827' }]}>
            Register On-Site Raspberry Pi Bridge
          </Text>
          <TextInput
            value={gwId}
            onChangeText={setGwId}
            placeholder="Gateway ID (e.g. IL-PI-04)"
            autoCapitalize="characters"
            style={[styles.textInput, { marginBottom: 8 }]}
          />
          <TextInput
            value={gwName}
            onChangeText={setGwName}
            placeholder="Display Name (e.g. Bay 4 Pi Gateway)"
            style={[styles.textInput, { marginBottom: 8 }]}
          />
          <TextInput
            value={gwIp}
            onChangeText={setGwIp}
            placeholder="LAN IP (e.g. 192.168.40.2)"
            style={[styles.textInput, { marginBottom: 8 }]}
          />
          <Text style={styles.inputLabel}>Assign to Farm</Text>
          <View style={[styles.presetRow, { marginBottom: 8 }]}>
            {farms.map((f) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.presetBtn, gwFarmId === f.id && styles.presetBtnActive]}
                onPress={() => setGwFarmId(f.id)}
              >
                <Text style={[styles.presetText, gwFarmId === f.id && styles.presetTextActive]}>
                  {f.name.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[styles.presetRow, { marginBottom: 8 }]}>
            {(['Ethernet LAN', 'Wi-Fi 2.4 GHz'] as const).map((u) => (
              <TouchableOpacity
                key={u}
                style={[styles.presetBtn, gwUplink === u && styles.presetBtnActive]}
                onPress={() => setGwUplink(u)}
              >
                <Text style={[styles.presetText, gwUplink === u && styles.presetTextActive]}>
                  {u}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {gwErr && <Text style={styles.errorText}>{gwErr}</Text>}
          <TouchableOpacity style={styles.primaryDarkBtn} onPress={handleCreate}>
            <Text style={styles.primaryDarkBtnText}>Save Gateway</Text>
          </TouchableOpacity>
        </View>
      )}

      {gateways.map((gw) => {
        const farmObj = farms.find((f) => f.id === gw.farmId);
        const isEditing = editingGwId === gw.id;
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
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
                    {gw.name}
                  </Text>
                  <Text style={styles.monoSmall}>
                    ID: {gw.id} · {gw.ipAddress}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.crumbChip}
                onPress={() => {
                  if (isEditing) {
                    setEditingGwId(null);
                  } else {
                    setEditingGwId(gw.id);
                    setDraftName(gw.name);
                    setDraftIp(gw.ipAddress);
                  }
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Pencil size={10} color="#4B5563" />
                  <Text style={styles.crumbChipText}>{isEditing ? 'Close' : 'Edit'}</Text>
                </View>
              </TouchableOpacity>
            </View>

            <Text style={[styles.mutedSmall, { marginTop: 4, marginBottom: 8 }]}>
              Site: {farmObj?.name || 'Unassigned'} · {gw.uplink} · {gw.firmware}
            </Text>

            {isEditing && (
              <View
                style={{
                  marginBottom: 10,
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  gap: 6,
                }}
              >
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Gateway Display Name"
                  style={styles.textInput}
                />
                <TextInput
                  value={draftIp}
                  onChangeText={setDraftIp}
                  placeholder="LAN IP Address"
                  style={styles.textInput}
                />
                <View style={styles.actionPairRow}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => {
                      const res = onRenameGateway(gw.id, {
                        name: draftName,
                        ipAddress: draftIp,
                        farmId: gw.farmId,
                      });
                      if (!res.ok) setGwErr(res.error);
                      else setEditingGwId(null);
                    }}
                  >
                    <Text style={styles.primaryDarkBtnText}>Save</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
                    ]}
                    onPress={() => {
                      const res = onDeleteGateway(gw.id);
                      if (!res.ok) setGwErr(res.error);
                      else setEditingGwId(null);
                    }}
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>
                      Delete
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ gap: 6 }}>
              {childControllers.length === 0 ? (
                <Text style={styles.mutedSmall}>No controllers plugged into this gateway yet.</Text>
              ) : (
                childControllers.map((entry) => {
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
                        onInspectController(entry.farmId, entry.facilityId, entry.ctrl.id)
                      }
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#111827' }}>
                          {entry.ctrl.usbPort} · {entry.ctrl.label || entry.ctrl.model} (
                          {entry.ctrl.serial})
                        </Text>
                        <Text style={styles.mutedSmall}>
                          {entry.facilityName} · {entry.ctrl.sensors.length} Probes
                        </Text>
                      </View>
                      <ChevronRight size={14} color="#4B5563" />
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

/* ==================== TAB 2: YIELD CALCULATOR & HARVEST LOG CRUD ==================== */
interface YieldTabViewProps {
  farms: FarmEstate[];
  batches: YieldBatchRecord[];
  onAddBatch: (input: RecordHarvestInput) => { ok: true } | { ok: false; error: string };
  onUpdateBatch: (
    batchId: string,
    updates: { crop: string; totalKg: number; areaSqM: number; gradeAPercent: number }
  ) => void;
  onDeleteBatch: (batchId: string) => void;
}

export const YieldTabView: React.FC<YieldTabViewProps> = ({
  farms,
  batches,
  onAddBatch,
  onUpdateBatch,
  onDeleteBatch,
}) => {
  const [showRecorder, setShowRecorder] = useState(false);
  const [farmId, setFarmId] = useState(farms[0]?.id || '');
  const selectedFarm = farms.find((f) => f.id === farmId) || farms[0];
  const [facilityName, setFacilityName] = useState(
    selectedFarm?.facilities[0]?.name || 'Venlo Bay 01'
  );
  const [crop, setCrop] = useState('Vine Tomatoes');
  const [batchCode, setBatchCode] = useState('');
  const [totalKgInput, setTotalKgInput] = useState('1200');
  const [areaInput, setAreaInput] = useState('40');
  const [cycleInput, setCycleInput] = useState('45');
  const [gradeAKgInput, setGradeAKgInput] = useState('1140');
  const [brixInput, setBrixInput] = useState('8.2');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCrop, setEditCrop] = useState('');
  const [editKg, setEditKg] = useState('');
  const [editArea, setEditArea] = useState('');

  const previewCalc = calculateHarvestMetrics({
    totalKg: parseFloat(totalKgInput) || 0,
    areaSqM: parseFloat(areaInput) || 1,
    cycleDays: parseFloat(cycleInput) || 1,
    gradeAKg: parseFloat(gradeAKgInput) || 0,
  });

  const totalKgAll = batches.reduce((sum, b) => sum + b.totalKg, 0);
  const meanDensity = (
    batches.reduce((sum, b) => sum + b.yieldDensity, 0) / Math.max(1, batches.length)
  ).toFixed(1);
  const avgGradeA = (
    batches.reduce((sum, b) => sum + b.gradeAPercent, 0) / Math.max(1, batches.length)
  ).toFixed(1);

  const handleSaveBatch = () => {
    setErrMsg(null);
    const res = onAddBatch({
      batchCode,
      farmId: selectedFarm.id,
      facilityName,
      crop,
      totalKg: parseFloat(totalKgInput) || 0,
      areaSqM: parseFloat(areaInput) || 0,
      cycleDays: parseFloat(cycleInput) || 30,
      gradeAKg: parseFloat(gradeAKgInput) || 0,
      avgBrix: parseFloat(brixInput) || 7.5,
    });
    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    setBatchCode('');
    setShowRecorder(false);
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View>
          <Text style={styles.sectionHeading}>Farm Yield & Calculator</Text>
          <Text style={styles.mutedSmall}>
            Record Harvest Weight ÷ Grow Area (kg/m²) & Grade A %
          </Text>
        </View>
        <View style={[styles.pillBadge, { backgroundColor: '#DCFCE7' }]}>
          <Text style={[styles.pillBadgeText, { color: '#15803D' }]}>
            {batches.length} BATCHES
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.primaryEmeraldBtn}
        onPress={() => setShowRecorder((v) => !v)}
      >
        <Plus size={15} color="#FFFFFF" />
        <Text style={styles.primaryDarkBtnText}>
          {showRecorder ? 'Close Harvest Calculator' : 'Record Harvest Batch'}
        </Text>
      </TouchableOpacity>

      {showRecorder && (
        <View style={styles.whiteCard}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 8 }}>
            Harvest Calculator & Log Form
          </Text>
          <Text style={styles.inputLabel}>Select Farm</Text>
          <View style={[styles.presetRow, { marginBottom: 8 }]}>
            {farms.map((f) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.presetBtn, selectedFarm.id === f.id && styles.presetBtnActive]}
                onPress={() => {
                  setFarmId(f.id);
                  if (f.facilities[0]) setFacilityName(f.facilities[0].name);
                }}
              >
                <Text
                  style={[
                    styles.presetText,
                    selectedFarm.id === f.id && styles.presetTextActive,
                  ]}
                >
                  {f.name.split(' ')[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.inputLabel}>Crop Name *</Text>
          <TextInput
            value={crop}
            onChangeText={setCrop}
            placeholder="e.g. Vine Tomatoes"
            style={[styles.textInput, { marginBottom: 8 }]}
          />

          <View style={styles.grid2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Total Harvest (kg) *</Text>
              <TextInput
                value={totalKgInput}
                onChangeText={setTotalKgInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Grow Area (m²) *</Text>
              <TextInput
                value={areaInput}
                onChangeText={setAreaInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
          </View>

          <View style={[styles.grid2, { marginTop: 8 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Grade A Weight (kg)</Text>
              <TextInput
                value={gradeAKgInput}
                onChangeText={setGradeAKgInput}
                keyboardType="numeric"
                style={styles.textInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Cycle Days / BRIX</Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <TextInput
                  value={cycleInput}
                  onChangeText={setCycleInput}
                  keyboardType="numeric"
                  style={[styles.textInput, { flex: 1 }]}
                />
                <TextInput
                  value={brixInput}
                  onChangeText={setBrixInput}
                  keyboardType="numeric"
                  style={[styles.textInput, { flex: 1 }]}
                />
              </View>
            </View>
          </View>

          {/* Auto-Calculated Formula Box */}
          <View
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 10,
              backgroundColor: '#F0FDF4',
              borderWidth: 1,
              borderColor: '#BBF7D0',
              gap: 3,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
              Calculated Yield Preview:
            </Text>
            <Text style={styles.monoSmall}>
              Density = {previewCalc.totalKg} kg ÷ {previewCalc.areaSqM} m² ={' '}
              {previewCalc.yieldDensity} kg/m²
            </Text>
            <Text style={styles.monoSmall}>
              Grade A Packout = {previewCalc.gradeAPercent}% · Daily Rate ={' '}
              {previewCalc.dailyRateKg} kg/day
            </Text>
          </View>

          {errMsg && <Text style={styles.errorText}>{errMsg}</Text>}
          <TouchableOpacity
            style={[styles.primaryDarkBtn, { marginTop: 10 }]}
            onPress={handleSaveBatch}
          >
            <Text style={styles.primaryDarkBtnText}>Save Harvest Record</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.kpiRow3}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Cumulative</Text>
          <Text style={styles.kpiValue}>{(totalKgAll / 1000).toFixed(1)}t</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Mean Density</Text>
          <Text style={styles.kpiValue}>{meanDensity} kg/m²</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Grade A</Text>
          <Text style={[styles.kpiValue, { color: '#15803D' }]}>{avgGradeA}%</Text>
        </View>
      </View>

      {batches.map((b) => {
        const farmName = farms.find((f) => f.id === b.farmId)?.name || 'Farm Estate';
        const isEditing = editingId === b.id;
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
              {farmName} · {b.facilityName} · {b.harvestDate}
            </Text>
            <View style={styles.farmCardFooter}>
              <Text style={styles.farmMeta}>
                <Text style={{ fontWeight: '800', color: '#111827' }}>
                  {b.totalKg.toLocaleString()} kg
                </Text>{' '}
                ({b.areaSqM} m²) · {b.yieldDensity} kg/m²
              </Text>
              <TouchableOpacity
                style={styles.crumbChip}
                onPress={() => {
                  if (isEditing) setEditingId(null);
                  else {
                    setEditingId(b.id);
                    setEditCrop(b.crop);
                    setEditKg(String(b.totalKg));
                    setEditArea(String(b.areaSqM));
                  }
                }}
              >
                <Text style={styles.crumbChipText}>{isEditing ? 'Close' : 'Edit'}</Text>
              </TouchableOpacity>
            </View>

            {isEditing && (
              <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E5E7EB', gap: 6 }}>
                <TextInput value={editCrop} onChangeText={setEditCrop} style={styles.textInput} />
                <View style={styles.grid2}>
                  <TextInput value={editKg} onChangeText={setEditKg} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                  <TextInput value={editArea} onChangeText={setEditArea} keyboardType="numeric" style={[styles.textInput, { flex: 1 }]} />
                </View>
                <View style={styles.actionPairRow}>
                  <TouchableOpacity
                    style={[styles.primaryEmeraldBtn, { flex: 1 }]}
                    onPress={() => {
                      onUpdateBatch(b.id, {
                        crop: editCrop,
                        totalKg: parseFloat(editKg) || b.totalKg,
                        areaSqM: parseFloat(editArea) || b.areaSqM,
                        gradeAPercent: b.gradeAPercent,
                      });
                      setEditingId(null);
                    }}
                  >
                    <Text style={styles.primaryDarkBtnText}>Update Record</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondaryOutlineBtn, { marginTop: 0, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }]}
                    onPress={() => {
                      onDeleteBatch(b.id);
                      setEditingId(null);
                    }}
                  >
                    <Trash2 size={14} color="#DC2626" />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>Delete</Text>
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

/* ==================== TAB 4: ALARMS & INTERACTIVE THRESHOLD RULES ==================== */
interface AlarmsViewProps {
  farms: FarmEstate[];
  activeAlarms: AlarmEvent[];
  thresholdBreaches: DerivedThresholdBreach[];
  onAcknowledgeAlarm: (alarmId: string) => Promise<void>;
  onInspectController: (farmId: string, facilityId: string, controllerId: string) => void;
  onUpdateControllerSettings: (
    farmId: string,
    facilityId: string,
    controllerId: string,
    nextSettings: ControllerSettings
  ) => void;
}

export const AlarmsView: React.FC<AlarmsViewProps> = ({
  farms,
  activeAlarms,
  thresholdBreaches,
  onAcknowledgeAlarm,
  onInspectController,
  onUpdateControllerSettings,
}) => {
  const flatControllers: {
    farmId: string;
    facilityId: string;
    ctrl: FacilityNode['controllers'][number];
  }[] = [];

  farms.forEach((f) =>
    f.facilities.forEach((fac) =>
      fac.controllers.forEach((ctrl) =>
        flatControllers.push({ farmId: f.id, facilityId: fac.id, ctrl })
      )
    )
  );

  const [ruleTargetId, setRuleTargetId] = useState(flatControllers[0]?.ctrl.id || '');
  const selectedRuleEntry =
    flatControllers.find((item) => item.ctrl.id === ruleTargetId) || flatControllers[0];

  const adjust = (
    patch: Partial<ControllerSettings>
  ) => {
    if (!selectedRuleEntry) return;
    onUpdateControllerSettings(
      selectedRuleEntry.farmId,
      selectedRuleEntry.facilityId,
      selectedRuleEntry.ctrl.id,
      { ...selectedRuleEntry.ctrl.settings, ...patch }
    );
  };

  return (
    <View style={styles.screenGap}>
      <View style={styles.rowBetweenCenter}>
        <View>
          <Text style={styles.sectionHeading}>Alarms & Limit Setup</Text>
          <Text style={styles.mutedSmall}>Threshold Monitoring & Auto Dosing Lockouts</Text>
        </View>
        <View
          style={[
            styles.pillBadge,
            {
              backgroundColor:
                activeAlarms.length + thresholdBreaches.length > 0 ? '#FEE2E2' : '#DCFCE7',
            },
          ]}
        >
          <Text
            style={[
              styles.pillBadgeText,
              {
                color:
                  activeAlarms.length + thresholdBreaches.length > 0 ? '#DC2626' : '#15803D',
              },
            ]}
          >
            {activeAlarms.length + thresholdBreaches.length > 0
              ? `${activeAlarms.length + thresholdBreaches.length} ALERTS`
              : 'ALL CLEAR'}
          </Text>
        </View>
      </View>

      {/* Active Threshold Breaches */}
      {thresholdBreaches.map((breach) => (
        <TouchableOpacity
          key={`${breach.controllerId}-breach`}
          style={[styles.whiteCard, { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' }]}
          onPress={() =>
            onInspectController(breach.farmId, breach.facilityId, breach.controllerId)
          }
        >
          <View style={styles.rowBetweenCenter}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309' }}>
              THRESHOLD ALARM · DOSING PAUSED
            </Text>
            <ChevronRight size={14} color="#B45309" />
          </View>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginTop: 3 }}>
            {breach.controllerName} ({breach.controllerSerial})
          </Text>
          <Text style={{ fontSize: 11.5, color: '#78350F', marginTop: 2 }}>
            {breach.farmName} · {breach.facilityName}
          </Text>
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 }}>
            {breach.reason}
          </Text>
        </TouchableOpacity>
      ))}

      {activeAlarms.length === 0 && thresholdBreaches.length === 0 && (
        <View style={[styles.whiteCardCenter, { paddingVertical: 20 }]}>
          <CircleCheck size={32} color="#15803D" />
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 8 }}>
            All Controllers Within Safe Limits
          </Text>
        </View>
      )}

      {activeAlarms.map((alarm) => (
        <View key={alarm.alarm_id} style={[styles.whiteCard, { borderColor: '#FCA5A5' }]}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#DC2626' }}>{alarm.severity}</Text>
          <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827', marginVertical: 4 }}>{alarm.code}</Text>
          <Text style={{ fontSize: 12, color: '#4B5563', marginBottom: 10 }}>{alarm.message}</Text>
          <TouchableOpacity
            style={styles.smallPulseBtn}
            onPress={() => onAcknowledgeAlarm(alarm.alarm_id)}
          >
            <Text style={styles.smallPulseBtnText}>Acknowledge Alarm</Text>
          </TouchableOpacity>
        </View>
      ))}

      {/* Interactive High / Low Alarm Rules Setter */}
      {selectedRuleEntry && (
        <View style={styles.whiteCard}>
          <View style={[styles.rowGap8, { marginBottom: 6 }]}>
            <Sliders size={16} color="#15803D" />
            <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
              Configure Alarm Thresholds
            </Text>
          </View>
          <Text style={[styles.mutedSmall, { marginBottom: 8 }]}>
            Select a controller below to set EC / pH High-Low alarm limits and safety lockout:
          </Text>

          <View style={[styles.presetRow, { marginBottom: 12 }]}>
            {flatControllers.slice(0, 6).map(({ ctrl }) => {
              const active = ctrl.id === selectedRuleEntry.ctrl.id;
              return (
                <TouchableOpacity
                  key={ctrl.id}
                  style={[styles.presetBtn, active && styles.presetBtnActive]}
                  onPress={() => setRuleTargetId(ctrl.id)}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {ctrl.serial}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={{ gap: 10 }}>
            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>EC Low Limit (mS)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecLowLimit: Number(
                        Math.max(0.2, selectedRuleEntry.ctrl.settings.ecLowLimit - 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.ecLowLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecLowLimit: Number(
                        Math.min(
                          selectedRuleEntry.ctrl.settings.ecHighLimit - 0.2,
                          selectedRuleEntry.ctrl.settings.ecLowLimit + 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>EC High Limit (mS)</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecHighLimit: Number(
                        Math.max(
                          selectedRuleEntry.ctrl.settings.ecLowLimit + 0.2,
                          selectedRuleEntry.ctrl.settings.ecHighLimit - 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.ecHighLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      ecHighLimit: Number(
                        Math.min(5.0, selectedRuleEntry.ctrl.settings.ecHighLimit + 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>pH Low Limit</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phLowLimit: Number(
                        Math.max(4.0, selectedRuleEntry.ctrl.settings.phLowLimit - 0.1).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.phLowLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phLowLimit: Number(
                        Math.min(
                          selectedRuleEntry.ctrl.settings.phHighLimit - 0.2,
                          selectedRuleEntry.ctrl.settings.phLowLimit + 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.rowBetweenCenter}>
              <Text style={styles.inputLabel}>pH High Limit</Text>
              <View style={styles.stepperRow}>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phHighLimit: Number(
                        Math.max(
                          selectedRuleEntry.ctrl.settings.phLowLimit + 0.2,
                          selectedRuleEntry.ctrl.settings.phHighLimit - 0.1
                        ).toFixed(1)
                      ),
                    })
                  }
                >
                  <Text style={styles.stepCircleText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.targetLabel}>
                  {selectedRuleEntry.ctrl.settings.phHighLimit.toFixed(1)}
                </Text>
                <TouchableOpacity
                  style={styles.stepCircleBtn}
                  onPress={() =>
                    adjust({
                      phHighLimit: Number(
                        Math.min(8.5, selectedRuleEntry.ctrl.settings.phHighLimit + 0.1).toFixed(1)
                      ),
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
                selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm && styles.presetBtnActive,
              ]}
              onPress={() =>
                adjust({
                  autoLockoutOnAlarm: !selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm,
                })
              }
            >
              <Text
                style={[
                  styles.presetText,
                  selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm && styles.presetTextActive,
                ]}
              >
                Auto-Pause Dosing on Alarm Breach:{' '}
                {selectedRuleEntry.ctrl.settings.autoLockoutOnAlarm ? 'ON' : 'OFF'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

/* ==================== TAB 5: REAL GROWER PROFILE + COLLAPSED TECHNICIAN LINK ==================== */
interface ProfileViewProps {
  operatorProfile: OperatorProfile;
  endpointUrl: string;
  hasToken: boolean;
  connectionMode: ConnectionMode;
  onUpdateProfile: (
    nextProfile: OperatorProfile
  ) => { ok: true } | { ok: false; error: string };
  onConfigureConnection: (
    rawEndpoint: string,
    token: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onResetCredentials: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  operatorProfile,
  endpointUrl,
  hasToken,
  connectionMode,
  onUpdateProfile,
  onConfigureConnection,
  onResetCredentials,
}) => {
  const [fullName, setFullName] = useState(operatorProfile.fullName);
  const [email, setEmail] = useState(operatorProfile.email);
  const [organization, setOrganization] = useState(operatorProfile.organization);
  const [role, setRole] = useState(operatorProfile.role);
  const [tempUnit, setTempUnit] = useState<OperatorProfile['tempUnit']>(
    operatorProfile.tempUnit
  );
  const [ecUnit, setEcUnit] = useState<OperatorProfile['ecUnit']>(operatorProfile.ecUnit);
  const [pushNotifications, setPushNotifications] = useState(
    operatorProfile.pushNotifications
  );
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [showTechLink, setShowTechLink] = useState(false);
  const [urlInput, setUrlInput] = useState(endpointUrl);
  const [tokenInput, setTokenInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [otaStatusMsg, setOtaStatusMsg] = useState<string | null>(null);
  const [isCheckingOta, setIsCheckingOta] = useState(false);

  const handleSaveUserProfile = () => {
    setProfileErr(null);
    setProfileMsg(null);
    const res = onUpdateProfile({
      fullName,
      email,
      organization,
      role,
      tempUnit,
      ecUnit,
      pushNotifications,
    });
    if (!res.ok) {
      setProfileErr(res.error);
      return;
    }
    setProfileMsg('User profile and preferences saved.');
  };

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
        ? 'Site bridge TLS connection saved securely.'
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
      {/* User / Grower Account Header */}
      <View style={styles.whiteCard}>
        <View style={[styles.rowGap8, { marginBottom: 10 }]}>
          <UserCheck size={20} color="#15803D" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>
              My User Profile
            </Text>
            <Text style={styles.mutedSmall}>
              {operatorProfile.role} · Mode: {connectionMode}
            </Text>
          </View>
        </View>

        <Text style={styles.inputLabel}>Full Name *</Text>
        <TextInput
          value={fullName}
          onChangeText={setFullName}
          placeholder="Your Name"
          style={[styles.textInput, { marginBottom: 8 }]}
        />

        <Text style={styles.inputLabel}>Email Address</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="operator@company.com"
          autoCapitalize="none"
          style={[styles.textInput, { marginBottom: 8 }]}
        />

        <View style={styles.grid2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Farm Organization</Text>
            <TextInput
              value={organization}
              onChangeText={setOrganization}
              style={styles.textInput}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Role</Text>
            <TextInput value={role} onChangeText={setRole} style={styles.textInput} />
          </View>
        </View>

        <Text style={[styles.inputLabel, { marginTop: 10 }]}>Display Units</Text>
        <View style={styles.presetRow}>
          {(['°C', '°F'] as const).map((u) => (
            <TouchableOpacity
              key={u}
              style={[styles.presetBtn, tempUnit === u && styles.presetBtnActive]}
              onPress={() => setTempUnit(u)}
            >
              <Text style={[styles.presetText, tempUnit === u && styles.presetTextActive]}>
                Temp {u}
              </Text>
            </TouchableOpacity>
          ))}
          {(['mS/cm', 'ppm (500)'] as const).map((e) => (
            <TouchableOpacity
              key={e}
              style={[styles.presetBtn, ecUnit === e && styles.presetBtnActive]}
              onPress={() => setEcUnit(e)}
            >
              <Text style={[styles.presetText, ecUnit === e && styles.presetTextActive]}>
                {e}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[
            styles.presetBtn,
            { marginTop: 8 },
            pushNotifications && styles.presetBtnActive,
          ]}
          onPress={() => setPushNotifications((v) => !v)}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Bell size={13} color={pushNotifications ? '#15803D' : '#4B5563'} />
            <Text
              style={[
                styles.presetText,
                pushNotifications && styles.presetTextActive,
              ]}
            >
              Alarm Push Notifications: {pushNotifications ? 'Enabled' : 'Muted'}
            </Text>
          </View>
        </TouchableOpacity>

        {profileErr && <Text style={styles.errorText}>{profileErr}</Text>}
        {profileMsg && <Text style={styles.successText}>{profileMsg}</Text>}

        <TouchableOpacity
          style={[styles.primaryEmeraldBtn, { marginTop: 12 }]}
          onPress={handleSaveUserProfile}
        >
          <Text style={styles.primaryDarkBtnText}>Save Profile & Preferences</Text>
        </TouchableOpacity>
      </View>

      {/* Expo Cloud CDN OTA Updater */}
      <View style={styles.whiteCard}>
        <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#111827', marginBottom: 4 }}>
          App Version & Cloud OTA Updates
        </Text>
        <Text style={{ fontSize: 11.5, color: '#6B7280', marginBottom: 8 }}>
          Version 1.0.0 · Channel:{' '}
          {Updates.channel || (Platform.OS === 'web' ? 'web' : 'expo-go / local')}
        </Text>
        {otaStatusMsg && (
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#15803D', marginBottom: 8 }}>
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

      {/* Collapsed Technician / Server Link Settings */}
      <View style={styles.whiteCard}>
        <TouchableOpacity
          style={styles.rowBetweenCenter}
          onPress={() => setShowTechLink((v) => !v)}
        >
          <View style={styles.rowGap8}>
            <ShieldCheck size={16} color="#4B5563" />
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#374151' }}>
              Advanced · Site Technician Server Link
            </Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
            {showTechLink ? 'Hide' : 'Show'}
          </Text>
        </TouchableOpacity>

        {showTechLink && (
          <View style={{ marginTop: 10 }}>
            <Text style={{ fontSize: 11, color: '#4B5563', lineHeight: 16, marginBottom: 8 }}>
              Optional: connect directly to a custom on-site IntelliLink Raspberry Pi API
              using HTTPS encryption (cleartext public HTTP is blocked for safety).
            </Text>

            <Text style={styles.inputLabel}>Site Server URL (HTTPS or Private LAN)</Text>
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
              Technician API Bearer Token {hasToken ? '(Saved in Vault)' : '(Optional)'}
            </Text>
            <TextInput
              value={tokenInput}
              onChangeText={setTokenInput}
              placeholder="Paste bearer token"
              placeholderTextColor="#9CA3AF"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.textInput}
            />

            {errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}
            {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}

            <TouchableOpacity
              style={[styles.primaryDarkBtn, { marginTop: 12 }]}
              onPress={handleSaveEdge}
            >
              <Wifi size={15} color="#34D399" />
              <Text style={styles.primaryDarkBtnText}>Save & Connect Safely</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryOutlineBtn} onPress={handleWipe}>
              <Text style={styles.secondaryOutlineText}>
                Wipe Credentials & Use Safe Demo
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};
