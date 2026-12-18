import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AutogrowMobileApp } from './src/screens/AutogrowMobileApp';

interface RootBoundaryState {
  hasError: boolean;
  errorMsg: string;
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, RootBoundaryState> {
  state: RootBoundaryState = { hasError: false, errorMsg: '' };

  static getDerivedStateFromError(error: Error): RootBoundaryState {
    return {
      hasError: true,
      errorMsg: error?.message || String(error || 'Unknown runtime error'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0F172A', padding: 24, justifyContent: 'center' }}>
          <Text style={{ color: '#34D399', fontSize: 12, fontWeight: '800', marginBottom: 6 }}>
            AUTOGROW MOBILE DIAGNOSTICS
          </Text>
          <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginBottom: 10 }}>
            App Recovery Screen
          </Text>
          <ScrollView style={{ maxHeight: 200, backgroundColor: '#1E293B', padding: 12, borderRadius: 8, marginBottom: 16 }}>
            <Text style={{ color: '#FCA5A5', fontSize: 12, fontFamily: 'monospace' }}>
              {this.state.errorMsg}
            </Text>
          </ScrollView>
          <TouchableOpacity
            onPress={() => this.setState({ hasError: false, errorMsg: '' })}
            style={{ backgroundColor: '#15803D', paddingVertical: 12, borderRadius: 10, alignItems: 'center' }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
              Retry Rendering App
            </Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <RootErrorBoundary>
        <AutogrowMobileApp />
      </RootErrorBoundary>
    </SafeAreaProvider>
  );
}
