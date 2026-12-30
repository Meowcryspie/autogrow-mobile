import React, { useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Lock, Mail, ShieldCheck, UserCheck, Zap } from 'lucide-react-native';
import {
  authenticateMobileUser,
  ENABLE_DEV_QUICK_LOGIN,
  quickEnterMobileDevSession,
  type MobileAuthSession,
} from '../utils/authSession';

interface MobileLoginScreenProps {
  onSignedIn: (session: MobileAuthSession) => void;
}

export const MobileLoginScreen: React.FC<MobileLoginScreenProps> = ({ onSignedIn }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    const res = await authenticateMobileUser(email, password);
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSignedIn(res.session);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#0F172A' }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 20,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={{
            backgroundColor: '#1E293B',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#334155',
            padding: 22,
            gap: 14,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: '#10B981',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: '900', color: '#0F172A' }}>A</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: '#F8FAFC' }}>
                Autogrow Mobile
              </Text>
              <Text style={{ fontSize: 11.5, color: '#94A3B8' }}>
                Greenhouse Control & IntelliLink Gateway
              </Text>
            </View>
          </View>

          {error ? (
            <View
              style={{
                backgroundColor: 'rgba(220, 38, 38, 0.16)',
                borderWidth: 1,
                borderColor: '#F87171',
                borderRadius: 8,
                padding: 10,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#FCA5A5' }}>{error}</Text>
            </View>
          ) : null}

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#CBD5E1' }}>
              Work Email
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: '#0F172A',
                borderWidth: 1,
                borderColor: '#334155',
                borderRadius: 8,
                paddingHorizontal: 10,
              }}
            >
              <Mail size={15} color="#64748B" />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="grower@greenhouse.com"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={{ flex: 1, color: '#F8FAFC', fontSize: 13, paddingVertical: 10 }}
              />
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#CBD5E1' }}>
              Password
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: '#0F172A',
                borderWidth: 1,
                borderColor: '#334155',
                borderRadius: 8,
                paddingHorizontal: 10,
              }}
            >
              <Lock size={15} color="#64748B" />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor="#64748B"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={{ flex: 1, color: '#F8FAFC', fontSize: 13, paddingVertical: 10 }}
              />
            </View>
          </View>

          <TouchableOpacity
            disabled={loading}
            onPress={() => {
              void handleSignIn();
            }}
            style={{
              backgroundColor: '#10B981',
              borderRadius: 8,
              paddingVertical: 11,
              alignItems: 'center',
              opacity: loading ? 0.6 : 1,
            }}
          >
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>
              {loading ? 'Verifying...' : 'Sign In'}
            </Text>
          </TouchableOpacity>

          {ENABLE_DEV_QUICK_LOGIN && (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: '#334155',
                paddingTop: 14,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Zap size={12} color="#FBBF24" />
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#FBBF24' }}>
                  DEV TESTING FAST LOGIN (STRIP IN PROD BUILD)
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={async () => {
                    const sess = await quickEnterMobileDevSession('customer');
                    onSignedIn(sess);
                  }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 9,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: '#334155',
                    backgroundColor: '#0F172A',
                  }}
                >
                  <UserCheck size={14} color="#34D399" />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#E2E8F0' }}>
                    Customer
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={async () => {
                    const sess = await quickEnterMobileDevSession('superadmin');
                    onSignedIn(sess);
                  }}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 9,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: '#10B981',
                    backgroundColor: '#064E3B',
                  }}
                >
                  <ShieldCheck size={14} color="#34D399" />
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#D1FAE5' }}>
                    Superadmin
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};
