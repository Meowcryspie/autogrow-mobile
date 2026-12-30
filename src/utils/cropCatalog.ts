import type {
  AttachedController,
  FacilityNode,
  FarmEstate,
  YieldBatchRecord,
} from '../types/telemetry';

export const STANDARD_CROP_OPTIONS: readonly string[] = [
  'Vine Tomatoes (Campari F1)',
  'Cherry Tomatoes',
  'Snack Peppers & Cucumbers',
  'Crisphead Butter Lettuce',
  'Albion Everbearing Strawberries',
  'Sweet Basil (Genovese)',
];

export function normalizeCropKey(rawName: unknown): string {
  const txt = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return txt.split(/\s+/).filter(Boolean).join('-');
}

export function getControllerCropList(ctrl?: AttachedController | null): string[] {
  if (!ctrl) return [];
  const raw = ctrl.crops && ctrl.crops.length > 0 ? ctrl.crops : ctrl.crop ? [ctrl.crop] : [];
  return Array.from(new Set(raw.map((c) => c.trim()).filter(Boolean)));
}

/**
 * Only collapses exact case/punctuation/whitespace duplicates (never merges
 * different varieties like "Cherry Tomatoes" into "Vine Tomatoes (Campari F1)").
 */
export function canonicalizeCropName(
  rawName: string,
  knownPool: readonly string[] = []
): { cropName: string; cropKey: string; matchedExisting: boolean } {
  const trimmed = rawName.trim();
  const key = normalizeCropKey(trimmed);
  if (!trimmed || !key) {
    return { cropName: '', cropKey: '', matchedExisting: false };
  }

  const combined = Array.from(
    new Set([
      ...knownPool.map((c) => c.trim()).filter(Boolean),
      ...STANDARD_CROP_OPTIONS,
    ])
  );

  for (const candidate of combined) {
    if (candidate.toLowerCase() === trimmed.toLowerCase() || normalizeCropKey(candidate) === key) {
      return { cropName: candidate, cropKey: normalizeCropKey(candidate), matchedExisting: true };
    }
  }

  return { cropName: trimmed, cropKey: key, matchedExisting: false };
}

export function parseCleanCropList(
  rawInput: string | undefined,
  knownPool: readonly string[] = []
): string[] {
  if (!rawInput) return [];
  const seenKeys = new Set<string>();
  const out: string[] = [];
  for (const piece of rawInput.split(',')) {
    const { cropName, cropKey } = canonicalizeCropName(piece, knownPool);
    if (!cropName || seenKeys.has(cropKey)) continue;
    seenKeys.add(cropKey);
    out.push(cropName);
  }
  return out;
}

export function getControllerSensorSummary(ctrl: AttachedController): {
  isClimateOnly: boolean;
  sensorRoleLabel: string;
} {
  if (ctrl.model === 'IntelliClimate Pro') {
    return {
      isClimateOnly: true,
      sensorRoleLabel:
        'Climate Sensors & Relays (Air Temp · RH · VPD · CO2 · Misters/Fans — not nutrient dosing)',
    };
  }
  const sensorNames = ctrl.sensors.map((s) => s.type.toUpperCase()).slice(0, 4).join(' · ');
  return {
    isClimateOnly: false,
    sensorRoleLabel: sensorNames
      ? `Sensors & Pumps (${sensorNames} · Nutrient/pH Dosing)`
      : 'Nutrient & Irrigation Sensors (EC · pH · Peri Pumps & Valves)',
  };
}

export interface ControllerHardwareContext {
  climateCtrl?: AttachedController;
  isZoneSharedClimate: boolean;
  sharedClimateWith: string[];
  sharedControllerWith: string[];
}

export function resolveControllerHardwareContext(
  farm: FarmEstate,
  facility: FacilityNode,
  ctrl: AttachedController,
  targetCropName?: string
): ControllerHardwareContext {
  const localClimate = facility.controllers.find((c) => c.model === 'IntelliClimate Pro');
  const zoneFacs = farm.facilities.filter((f) => f.zone === facility.zone);
  const zoneClimate =
    localClimate ||
    zoneFacs
      .flatMap((f) => f.controllers)
      .find((c) => c.model === 'IntelliClimate Pro');

  const isZoneShared = Boolean(zoneClimate && !localClimate);
  const targetKey = targetCropName ? normalizeCropKey(targetCropName) : '';

  const ctrlCrops = getControllerCropList(ctrl);
  const sharedControllerWith = ctrlCrops.filter(
    (c) => !targetKey || normalizeCropKey(c) !== targetKey
  );

  const climateFacs = localClimate
    ? [facility]
    : zoneClimate
      ? zoneFacs
      : [];
  const climateCropsAll = Array.from(
    new Set(
      climateFacs.flatMap((fac) => [
        ...fac.controllers.flatMap((c) => getControllerCropList(c)),
        ...(fac.crops || []),
        ...(fac.crop ? [fac.crop] : []),
      ])
    )
  ).filter(Boolean);

  const sharedClimateWith = climateCropsAll.filter(
    (c) => !targetKey || normalizeCropKey(c) !== targetKey
  );

  return {
    climateCtrl: zoneClimate,
    isZoneSharedClimate: isZoneShared,
    sharedClimateWith,
    sharedControllerWith,
  };
}

export interface CropBatchComparison {
  batches: YieldBatchRecord[];
  bestBatch: YieldBatchRecord | null;
  runnerUpBatch: YieldBatchRecord | null;
  deltaPct: number;
}

export function buildCropBatchComparison(
  allBatches: YieldBatchRecord[],
  farmId: string,
  cropName: string,
  maxDays?: number
): CropBatchComparison {
  const targetKey = normalizeCropKey(cropName);

  const matched = allBatches.filter((b) => {
    if (b.farmId !== farmId) return false;
    const bKey = b.cropKey || normalizeCropKey(b.crop);
    const sameCrop = bKey === targetKey || b.crop.trim().toLowerCase() === cropName.trim().toLowerCase();
    if (!sameCrop) return false;
    if (typeof maxDays === 'number' && maxDays > 0) {
      const parsed = new Date(b.harvestDate);
      if (!Number.isNaN(parsed.getTime())) {
        const ageDays = Math.max(0, (Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
        return ageDays <= maxDays;
      }
    }
    return true;
  });

  if (matched.length === 0) {
    return { batches: [], bestBatch: null, runnerUpBatch: null, deltaPct: 0 };
  }

  const ranked = [...matched].sort((a, b) => b.yieldDensity - a.yieldDensity);
  const bestBatch = ranked[0];
  const runnerUpBatch = ranked.length > 1 ? ranked[1] : null;
  const deltaPct =
    runnerUpBatch && runnerUpBatch.yieldDensity > 0
      ? Number(
          (
            ((bestBatch.yieldDensity - runnerUpBatch.yieldDensity) /
              runnerUpBatch.yieldDensity) *
            100
          ).toFixed(1)
        )
      : 0;

  return {
    batches: matched,
    bestBatch,
    runnerUpBatch,
    deltaPct,
  };
}
