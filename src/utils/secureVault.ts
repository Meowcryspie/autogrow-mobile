import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY_ENDPOINT = 'autogrow_secure_endpoint';
const KEY_CLOUD_ENDPOINT = 'autogrow_secure_cloud_endpoint';
const KEY_TOKEN = 'autogrow_secure_bearer_token';

// Ephemeral in-memory fallback on Web so secrets are never written to browser localStorage
let webMemoryEndpoint = '';
let webMemoryCloudEndpoint = '';
let webMemoryToken = '';

export async function saveSecureConfig(
  endpoint: string,
  bearerToken: string,
  cloudEndpoint = ''
): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryEndpoint = endpoint;
    webMemoryCloudEndpoint = cloudEndpoint;
    webMemoryToken = bearerToken;
    return;
  }
  await SecureStore.setItemAsync(KEY_ENDPOINT, endpoint, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
  });
  if (cloudEndpoint) {
    await SecureStore.setItemAsync(KEY_CLOUD_ENDPOINT, cloudEndpoint, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
    });
  } else {
    await SecureStore.deleteItemAsync(KEY_CLOUD_ENDPOINT);
  }
  if (bearerToken) {
    await SecureStore.setItemAsync(KEY_TOKEN, bearerToken, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
    });
  } else {
    await SecureStore.deleteItemAsync(KEY_TOKEN);
  }
}

export async function loadSecureConfig(): Promise<{
  endpoint: string;
  cloudEndpoint: string;
  token: string;
}> {
  if (Platform.OS === 'web') {
    return {
      endpoint: webMemoryEndpoint,
      cloudEndpoint: webMemoryCloudEndpoint,
      token: webMemoryToken,
    };
  }
  const endpoint = (await SecureStore.getItemAsync(KEY_ENDPOINT)) || '';
  const cloudEndpoint = (await SecureStore.getItemAsync(KEY_CLOUD_ENDPOINT)) || '';
  const token = (await SecureStore.getItemAsync(KEY_TOKEN)) || '';
  return { endpoint, cloudEndpoint, token };
}

export async function clearSecureConfig(): Promise<void> {
  if (Platform.OS === 'web') {
    webMemoryEndpoint = '';
    webMemoryCloudEndpoint = '';
    webMemoryToken = '';
    return;
  }
  await SecureStore.deleteItemAsync(KEY_ENDPOINT);
  await SecureStore.deleteItemAsync(KEY_CLOUD_ENDPOINT);
  await SecureStore.deleteItemAsync(KEY_TOKEN);
}
