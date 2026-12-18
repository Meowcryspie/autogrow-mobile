import React, { useEffect, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { BarcodeScanningResult } from 'expo-camera';
import { AlertTriangle, Camera, Download, QrCode, RefreshCw, X } from 'lucide-react-native';
import { mobileStyles as styles } from '../styles/mobileStyles';

export const LATEST_CAMERA_APK_URL =
  'https://expo.dev/artifacts/eas/rAsJr2ccTNOsUI2z6lOAwBjHUns2SKQiFZkVyI7cfRc.apk';

export interface QrScannerModalProps {
  visible: boolean;
  title: string;
  subtitle: string;
  placeholder: string;
  sampleLabel?: string;
  samplePayload?: string;
  sampleFillOnly?: boolean;
  onScanned: (rawPayload: string) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

interface CameraErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class CameraViewErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (msg: string) => void },
  CameraErrorBoundaryState
> {
  state: CameraErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): CameraErrorBoundaryState {
    return { hasError: true, message: err?.message || 'Camera module failed to render.' };
  }

  componentDidCatch(err: Error) {
    this.props.onError(err?.message || 'Camera module failed to render.');
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export function hasNativeCameraDriver(): boolean {
  if (Platform.OS === 'web') return true;
  try {
    return Boolean(requireOptionalNativeModule('ExpoCamera'));
  } catch {
    return false;
  }
}

function loadExpoCameraSafe(): {
  CameraView: React.ComponentType<any>;
  Camera: {
    getCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
    requestCameraPermissionsAsync: () => Promise<{ granted: boolean }>;
  };
} | null {
  try {
    if (!hasNativeCameraDriver()) {
      return null;
    }
    // Lazy require avoids crashing older OTA APKs compiled without ExpoCamera native code.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-camera');
    if (mod && mod.CameraView && mod.Camera) {
      return mod;
    }
    return null;
  } catch {
    return null;
  }
}

export function QrScannerModal({
  visible,
  title,
  subtitle,
  placeholder,
  sampleLabel,
  samplePayload,
  sampleFillOnly = false,
  onScanned,
  onClose,
}: QrScannerModalProps) {
  const [cameraModule, setCameraModule] = useState<ReturnType<typeof loadExpoCameraSafe>>(null);
  const [nativeMissing, setNativeMissing] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [manualText, setManualText] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const processingRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setFeedbackError(null);
    setCameraError(null);
    setIsConnecting(false);
    setScanLocked(false);
    processingRef.current = false;

    const nativeAvailable = hasNativeCameraDriver();
    const mod = nativeAvailable ? loadExpoCameraSafe() : null;
    setNativeMissing(Platform.OS !== 'web' && !nativeAvailable);
    setCameraModule(mod);

    if (!mod) {
      setHasPermission(false);
      return;
    }

    mod.Camera.getCameraPermissionsAsync()
      .then((res) => {
        if (active) setHasPermission(Boolean(res?.granted));
      })
      .catch(() => {
        if (active) setHasPermission(false);
      });

    return () => {
      active = false;
    };
  }, [visible]);

  const requestCameraAccess = async () => {
    if (!cameraModule) return;
    try {
      const res = await cameraModule.Camera.requestCameraPermissionsAsync();
      setHasPermission(Boolean(res?.granted));
    } catch {
      setCameraError('Could not request camera permission on this device.');
    }
  };

  const submitPayload = async (raw: string) => {
    if (isConnecting) return;
    const clean = raw.trim();
    if (!clean) {
      setFeedbackError('Enter a Pi IP, Hostname, or QR code first.');
      return;
    }
    setFeedbackError(null);
    setIsConnecting(true);
    try {
      const res = await onScanned(clean);
      if (res.ok) {
        setManualText('');
        onClose();
      } else {
        setFeedbackError(res.error || 'Connection failed.');
        setScanLocked(true);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleBarcodeScanned = async (result: BarcodeScanningResult) => {
    if (processingRef.current || scanLocked || !result?.data) return;
    processingRef.current = true;
    setScanLocked(true);
    setManualText(result.data);
    try {
      await submitPayload(result.data);
    } finally {
      processingRef.current = false;
    }
  };

  const handleUnlockScan = () => {
    setFeedbackError(null);
    setScanLocked(false);
    processingRef.current = false;
  };

  const CameraViewComp = cameraModule?.CameraView;
  const canRenderCamera = Boolean(CameraViewComp && hasPermission && !cameraError);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalBox, { padding: 16, maxHeight: '90%' }]}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <View style={styles.rowBetweenStart}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.rowGap8}>
                  <QrCode size={18} color="#15803D" />
                  <Text style={styles.modalTitle}>{title}</Text>
                </View>
                <Text style={[styles.mutedSmall, { marginTop: 4 }]}>{subtitle}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close QR Scanner"
                style={{ padding: 4 }}
              >
                <X size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {/* Camera Viewfinder OR Compact APK Camera Notice */}
            {nativeMissing ? (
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
                <Text style={{ color: '#F8FAFC', fontSize: 12, fontWeight: '800' }}>
                  Manual Pairing Active (Camera needs updated APK)
                </Text>
                <Text style={{ color: '#CBD5E1', fontSize: 11, lineHeight: 16 }}>
                  Expo OTA updates UI/logic only and cannot add new native Android camera drivers to your older APK. Enter your Pi IP or paste the QR below right now, or download the new APK:
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    void Linking.openURL(LATEST_CAMERA_APK_URL);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    backgroundColor: '#1E293B',
                    borderWidth: 1,
                    borderColor: '#34D399',
                    paddingVertical: 8,
                    borderRadius: 8,
                  }}
                >
                  <Download size={14} color="#34D399" />
                  <Text style={{ color: '#34D399', fontSize: 11.5, fontWeight: '800' }}>
                    Download New Camera APK
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View
                style={{
                  height: 200,
                  borderRadius: 12,
                  overflow: 'hidden',
                  backgroundColor: '#0F172A',
                  borderWidth: 1,
                  borderColor: '#334155',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {canRenderCamera && CameraViewComp ? (
                  <CameraViewErrorBoundary onError={(msg) => setCameraError(msg)}>
                    <View style={{ width: '100%', height: '100%', position: 'relative' }}>
                      <CameraViewComp
                        style={{ width: '100%', height: '100%' }}
                        facing="back"
                        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                        onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
                        onMountError={(ev: { message?: string }) => {
                          setCameraError(
                            ev?.message || 'Camera preview unavailable — enter IP or QR below.'
                          );
                        }}
                      />
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          top: 26,
                          left: '22%',
                          right: '22%',
                          bottom: 26,
                          borderWidth: 2,
                          borderColor: scanLocked ? '#F59E0B' : '#22C55E',
                          borderRadius: 10,
                        }}
                      />
                    </View>
                  </CameraViewErrorBoundary>
                ) : (
                  <View style={{ padding: 16, alignItems: 'center', gap: 10 }}>
                    <Camera size={26} color="#94A3B8" />
                    <Text
                      style={{
                        color: '#E2E8F0',
                        fontSize: 12,
                        fontWeight: '700',
                        textAlign: 'center',
                      }}
                    >
                      {cameraError
                        ? 'Camera Unavailable — Enter IP or Paste QR Below'
                        : cameraModule && hasPermission === false
                          ? 'Camera permission is needed to scan physical QR labels.'
                          : Platform.OS === 'web'
                            ? 'Allow browser camera or enter IP / paste QR below.'
                            : 'Preparing optical QR scanner...'}
                    </Text>
                    {cameraModule && hasPermission === false && !cameraError ? (
                      <TouchableOpacity
                        onPress={() => {
                          void requestCameraAccess();
                        }}
                        style={{
                          backgroundColor: '#15803D',
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 8,
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                          Grant Camera Access
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}
              </View>
            )}

            {scanLocked ? (
              <TouchableOpacity
                onPress={handleUnlockScan}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: '#FEF3C7',
                  borderWidth: 1,
                  borderColor: '#F59E0B',
                  borderRadius: 8,
                  paddingVertical: 8,
                }}
              >
                <RefreshCw size={13} color="#B45309" />
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#B45309' }}>
                  Unlock Camera to Scan Again
                </Text>
              </TouchableOpacity>
            ) : null}

            {feedbackError ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#FEF2F2',
                  borderWidth: 1,
                  borderColor: '#FCA5A5',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <AlertTriangle size={15} color="#DC2626" />
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#B91C1C', flex: 1 }}>
                  {feedbackError}
                </Text>
              </View>
            ) : null}

            {/* Direct IP / Paste Payload Form */}
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: '#E2E8F0',
                paddingTop: 10,
                gap: 8,
              }}
            >
              <Text style={styles.inputLabel}>ENTER PI IP, HOSTNAME OR PASTE QR PAYLOAD</Text>
              <TextInput
                value={manualText}
                onChangeText={setManualText}
                placeholder={placeholder}
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                multiline
                numberOfLines={2}
                style={[
                  styles.textInput,
                  {
                    minHeight: 50,
                    textAlignVertical: 'top',
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    fontSize: 11.5,
                  },
                ]}
              />
              <View style={{ gap: 8 }}>
                <TouchableOpacity
                  disabled={isConnecting}
                  onPress={() => {
                    void submitPayload(manualText);
                  }}
                  style={[styles.primaryDarkBtn, { width: '100%' }, isConnecting && { backgroundColor: '#475569' }]}
                >
                  <QrCode size={14} color="#FFFFFF" />
                  <Text style={styles.primaryDarkBtnText}>
                    {isConnecting ? 'Connecting to Pi IP...' : 'Apply QR / Connect'}
                  </Text>
                </TouchableOpacity>
                {samplePayload ? (
                  <TouchableOpacity
                    disabled={isConnecting}
                    onPress={() => {
                      setManualText(samplePayload);
                      setFeedbackError(null);
                      if (!sampleFillOnly) {
                        void submitPayload(samplePayload);
                      }
                    }}
                    style={[
                      styles.secondaryOutlineBtn,
                      {
                        marginTop: 0,
                        borderColor: '#15803D',
                        backgroundColor: '#F0FDF4',
                      },
                      isConnecting && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={[styles.secondaryOutlineText, { color: '#15803D' }]}>
                      {isConnecting ? 'Checking Pi Connection...' : sampleLabel || 'Load Sample'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
