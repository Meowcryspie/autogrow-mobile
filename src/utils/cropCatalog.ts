import type {
  AttachedController,
  FacilityNode,
  FarmEstate,
  YieldBatchRecord,
} from '../types/telemetry';

export const STANDARD_CROP_OPTIONS: readonly string[] = [
  'Vine Tomatoes (Campari F1)',
  'Snack Peppers & Cucumbers',
  'Crisphead Butter Lettuce',
  'Albion Everbearing Strawberries',
  'Sweet Basil (Genovese)',
  'Japanese Honeydew Melons',
];

export function normalizeCropKey(rawName: unknown): string {
  const txt = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]+/g, ' ');
  return txt
    .split(/\s+/)
    .filter((w) => w && w !== 'f1' && w !== 'hydroponic' && w !== 'greenhouse')
    .map((w) => {
      if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
      if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
      if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
      return w;
    })
    .join('-');
}

export function getControllerCropList(ctrl?: AttachedController | null): string[] {
  if (!ctrl) return [];
  const raw = ctrl.crops && ctrl.crops.length > 0 ? ctrl.crops : ctrl.crop ? [ctrl.crop] : [];
  return Array.from(new Set(raw.map((c) => c.trim()).filter(Boolean)));
}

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

  // 1. Exact or normalized slug match
  for (const candidate of combined) {
    if (candidate.toLowerCase() === trimmed.toLowerCase() || normalizeCropKey(candidate) === key) {
      return { cropName: candidate, cropKey: normalizeCropKey(candidate), matchedExisting: true };
    }
  }

  // 2. Partial primary-word match when user types shorthand like "Tomato" or "Lettuce"
  const shortTokens = key.split('-').filter((t) => t.length >= 4);
  if (shortTokens.length === 1) {
    const tok = shortTokens[0];
    const soft = combined.find((c) => normalizeCropKey(c).split('-').includes(tok));
    if (soft) {
      return { cropName: soft, cropKey: normalizeCropKey(soft), matchedExisting: true };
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

export interface ControllerHardwareContext {
  climateCtrl?: AttachedController;
  isZoneSharedClimate: boolean;
  sharedClimateWith: string[];
  sharedDosingWith: string[];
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

  const dosingCrops = getControllerCropList(ctrl);
  const sharedDosingWith = dosingCrops.filter(
    (c) => !targetKey || normalizeCropKey(c) !== targetKey
  );

  // All crops sharing the resolved IntelliClimate Pro unit (in the facility, or across the shared zone)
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
    sharedDosingWith,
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
  const firstTok = cropName.toLowerCase().split(' ')[0];

  const matched = allBatches.filter((b) => {
    if (b.farmId !== farmId) return false;
    const bKey = b.cropKey || normalizeCropKey(b.crop);
    const sameCrop =
      bKey === targetKey ||
      b.crop.toLowerCase() === cropName.toLowerCase() ||
      (firstTok.length >= 4 && b.crop.toLowerCase().includes(firstTok));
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
