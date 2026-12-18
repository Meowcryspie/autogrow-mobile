import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { AlertTriangle, Camera, QrCode, RefreshCw, X } from 'lucide-react-native';
import { mobileStyles as styles } from '../styles/mobileStyles';

export interface QrScannerModalProps {
  visible: boolean;
  title: string;
  subtitle: string;
  placeholder: string;
  sampleLabel?: string;
  samplePayload?: string;
  onScanned: (rawPayload: string) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

export function QrScannerModal({
  visible,
  title,
  subtitle,
  placeholder,
  sampleLabel,
  samplePayload,
  onScanned,
  onClose,
}: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualText, setManualText] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const processingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setFeedbackError(null);
      setCameraError(null);
      setScanLocked(false);
      setCameraEnabled(true);
      processingRef.current = false;
    }
  }, [visible]);

  const submitPayload = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      setFeedbackError('Paste or scan a valid QR code first.');
      return;
    }
    setFeedbackError(null);
    const res = await onScanned(clean);
    if (res.ok) {
      setManualText('');
      onClose();
    } else {
      setFeedbackError(res.error || 'Unrecognized QR payload.');
      setScanLocked(true);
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

  const canRenderCamera = Boolean(permission?.granted && cameraEnabled && !cameraError);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalBox, { padding: 16, maxHeight: '90%' }]}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            <View style={styles.rowBetweenStart}>
              <View style={{ flex: 1 }}>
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

            {/* Camera Viewfinder */}
            <View
              style={{
                height: 220,
                borderRadius: 12,
                overflow: 'hidden',
                backgroundColor: '#0F172A',
                borderWidth: 1,
                borderColor: '#334155',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              {canRenderCamera ? (
                <View style={{ width: '100%', height: '100%', position: 'relative' }}>
                  <CameraView
                    style={{ width: '100%', height: '100%' }}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
                    onMountError={(ev) => {
                      setCameraError(
                        ev?.message || 'Hardware camera unavailable in this browser/simulator.'
                      );
                    }}
                  />
                  {/* Crisp mechanical viewfinder overlay */}
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 28,
                      left: '22%',
                      right: '22%',
                      bottom: 28,
                      borderWidth: 2,
                      borderColor: scanLocked ? '#F59E0B' : '#22C55E',
                      borderRadius: 10,
                    }}
                  />
                </View>
              ) : (
                <View style={{ padding: 16, alignItems: 'center', gap: 10 }}>
                  <Camera size={28} color="#94A3B8" />
                  <Text
                    style={{
                      color: '#E2E8F0',
                      fontSize: 12,
                      fontWeight: '700',
                      textAlign: 'center',
                    }}
                  >
                    {cameraError
                      ? 'Camera Unavailable — Paste Payload Below'
                      : permission && !permission.granted
                        ? 'Camera permission is needed to scan physical box labels.'
                        : Platform.OS === 'web'
                          ? 'Enable browser camera permission or paste sticker code below.'
                          : 'Preparing optical QR scanner...'}
                  </Text>
                  {cameraError ? (
                    <Text style={{ color: '#94A3B8', fontSize: 10.5, textAlign: 'center' }}>
                      {cameraError}
                    </Text>
                  ) : null}
                  {permission && !permission.granted ? (
                    <TouchableOpacity
                      onPress={() => {
                        void requestPermission();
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
                  ) : cameraError ? (
                    <TouchableOpacity
                      onPress={() => {
                        setCameraError(null);
                        setCameraEnabled(true);
                      }}
                      style={{
                        backgroundColor: '#1E293B',
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: '#475569',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <RefreshCw size={12} color="#E2E8F0" />
                      <Text style={{ color: '#E2E8F0', fontSize: 11, fontWeight: '700' }}>
                        Retry Camera
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              )}
            </View>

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

            {/* Paste / Sample Payload Fallback */}
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: '#E2E8F0',
                paddingTop: 10,
                gap: 8,
              }}
            >
              <Text style={styles.inputLabel}>OR PASTE / ENTER QR PAYLOAD</Text>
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
                  { minHeight: 54, textAlignVertical: 'top', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 11 },
                ]}
              />
              <View style={styles.actionPairRow}>
                <TouchableOpacity
                  onPress={() => {
                    void submitPayload(manualText);
                  }}
                  style={[styles.primaryDarkBtn, { flex: 1 }]}
                >
                  <QrCode size={14} color="#FFFFFF" />
                  <Text style={styles.primaryDarkBtnText}>Apply QR Payload</Text>
                </TouchableOpacity>
                {samplePayload ? (
                  <TouchableOpacity
                    onPress={() => {
                      setManualText(samplePayload);
                      void submitPayload(samplePayload);
                    }}
                    style={[
                      styles.secondaryOutlineBtn,
                      { marginTop: 0, paddingHorizontal: 12, borderColor: '#15803D', backgroundColor: '#F0FDF4' },
                    ]}
                  >
                    <Text style={[styles.secondaryOutlineText, { color: '#15803D' }]}>
                      {sampleLabel || 'Load Sample'}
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
