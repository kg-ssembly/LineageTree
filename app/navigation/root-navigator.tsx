import JoinTreeScreen from '../screens/join-tree';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../stores/auth-store';
import { useTreeStore } from '../../stores/tree-store';
import LoginScreen from '../screens/auth/login';
import SignUpScreen from '../screens/auth/sign-up';
import VerifyEmailScreen from '../screens/auth/verify-email';
import { needsEmailVerification } from '../../providers/account-security';
import MainScreen from '../screens/main';
import TreeDetailScreen from '../screens/tree-detail';
import PersonProfileScreen from '../screens/person-profile';
import type { RootStackParamList } from '../../components/dto/navigation';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  const theme = useTheme();
  const { user, loading, firebaseUser } = useAuthStore();
  // Re-read after reloads: the Firebase user object is updated in place.
  useAuthStore((state) => state.accountRevision);
  const mustVerifyEmail = !!user && needsEmailVerification(firebaseUser);
  const [bootstrapped, setBootstrapped] = useState(!loading);
  const syncFamilyData = useTreeStore((state) => state.syncFamilyData);
  const safeAreaEdges = ['top'] as const;

  useEffect(() => {
    if (!loading) setBootstrapped(true);
  }, [loading]);

  useEffect(() => {
    syncFamilyData(mustVerifyEmail ? null : user?.id ?? null);
  }, [syncFamilyData, user?.id, mustVerifyEmail]);

  if (loading && !bootstrapped) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.background }}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={safeAreaEdges}>
      <Stack.Navigator
        initialRouteName={mustVerifyEmail ? 'VerifyEmail' : user ? 'Main' : 'Login'}
        screenOptions={{
          animation: 'fade_from_bottom',
          headerStyle: { backgroundColor: theme.colors.background },
          headerTintColor: theme.colors.onSurface,
          headerTitleStyle: { fontWeight: '700', fontSize: 18 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Screen name="JoinTree" component={JoinTreeScreen} options={{ headerShown: false }} />
        {mustVerifyEmail ? (
          <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} options={{ headerShown: false }} />
        ) : user ? (
          <>
            <Stack.Screen name="Main" component={MainScreen} options={{ headerShown: false }} />
            <Stack.Screen name="TreeDetail" component={TreeDetailScreen} options={{ headerShown: false }} />
            <Stack.Screen name="PersonProfile" component={PersonProfileScreen} options={{ headerShown: false }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="SignUp" component={SignUpScreen} options={{ headerShown: false }} />
          </>
        )}
      </Stack.Navigator>
    </SafeAreaView>
  );
}
