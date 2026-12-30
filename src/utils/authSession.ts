import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type MobileAppRole = 'customer' | 'superadmin';

export interface MobileAuthSession {
  email: string;
  fullName: string;
  organization: string;
  role: MobileAppRole;
  authMode: 'supabase' | 'local';
  signedInAt: string;
}

const SESSION_KEY = 'autogrow_mobile_auth_session_v1';
export const SUPERADMIN_EMAIL = 'admin@autogrow.com';

export const ENABLE_DEV_QUICK_LOGIN =
  process.env.EXPO_PUBLIC_DISABLE_DEV_LOGIN !== 'true';

export async function loadMobileAuthSession(): Promise<MobileAuthSession | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(SESSION_KEY)
          : null
        : await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MobileAuthSession;
    if (!parsed?.email || (parsed.role !== 'customer' && parsed.role !== 'superadmin')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveMobileAuthSession(session: MobileAuthSession | null): Promise<void> {
  try {
    if (!session) {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.removeItem(SESSION_KEY);
      } else {
        await SecureStore.deleteItemAsync(SESSION_KEY);
      }
      return;
    }
    const serialized = JSON.stringify(session);
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(SESSION_KEY, serialized);
    } else {
      await SecureStore.setItemAsync(SESSION_KEY, serialized, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
  } catch {
    // ignore storage limits cleanly
  }
}

export async function authenticateMobileUser(
  rawEmail: string,
  password: string
): Promise<{ ok: true; session: MobileAuthSession } | { ok: false; error: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !password) {
    return { ok: false, error: 'Enter both email and password.' };
  }

  const sbUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (sbUrl && sbKey && !sbUrl.includes('placeholder')) {
    try {
      const res = await fetch(`${sbUrl.replace(/\/+$/, '')}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        user?: { email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> };
        error_description?: string;
        msg?: string;
      };
      if (!res.ok || !json.user) {
        return { ok: false, error: json.error_description || json.msg || 'Invalid email or password.' };
      }
      const metaRole = String(
        json.user.app_metadata?.role || json.user.user_metadata?.role || ''
      ).toLowerCase();
      const role: MobileAppRole =
        email === SUPERADMIN_EMAIL || metaRole === 'superadmin' || metaRole === 'admin'
          ? 'superadmin'
          : 'customer';
      const session: MobileAuthSession = {
        email,
        fullName: String(json.user.user_metadata?.full_name || (role === 'superadmin' ? 'Superadmin' : 'Farm Operator')),
        organization: String(json.user.user_metadata?.organization || 'Autogrow Commercial Farms'),
        role,
        authMode: 'supabase',
        signedInAt: new Date().toISOString(),
      };
      await saveMobileAuthSession(session);
      return { ok: true, session };
    } catch {
      return { ok: false, error: 'Unable to reach Cloud Auth server.' };
    }
  }

  if (email === 'admin@autogrow.com' && password === 'AdminPassword2026!') {
    const session: MobileAuthSession = {
      email,
      fullName: 'Autogrow Superadmin',
      organization: 'Autogrow Global Engineering',
      role: 'superadmin',
      authMode: 'local',
      signedInAt: new Date().toISOString(),
    };
    await saveMobileAuthSession(session);
    return { ok: true, session };
  }
  if (email === 'grower@greenhouse.com' && password === 'GrowerPassword2026!') {
    const session: MobileAuthSession = {
      email,
      fullName: 'Highlands Operations Manager',
      organization: 'Highlands Commercial Glasshouses',
      role: 'customer',
      authMode: 'local',
      signedInAt: new Date().toISOString(),
    };
    await saveMobileAuthSession(session);
    return { ok: true, session };
  }

  return {
    ok: false,
    error: 'Invalid credentials. In dev testing use Quick Enter below or AdminPassword2026! / GrowerPassword2026!.',
  };
}

export async function quickEnterMobileDevSession(role: MobileAppRole): Promise<MobileAuthSession> {
  const session: MobileAuthSession =
    role === 'superadmin'
      ? {
          email: 'admin@autogrow.com',
          fullName: 'Autogrow Superadmin (Dev)',
          organization: 'Autogrow Global Engineering',
          role: 'superadmin',
          authMode: 'local',
          signedInAt: new Date().toISOString(),
        }
      : {
          email: 'grower@greenhouse.com',
          fullName: 'Highlands Grower (Dev)',
          organization: 'Highlands Commercial Glasshouses',
          role: 'customer',
          authMode: 'local',
          signedInAt: new Date().toISOString(),
        };
  await saveMobileAuthSession(session);
  return session;
}
