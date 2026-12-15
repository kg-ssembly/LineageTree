import { Linking, Platform } from 'react-native';

/**
 * Remembers the most recent URL that opened the app. An email sign-in link can arrive while
 * the app is already running on another screen: the Login screen mounts only after
 * navigation, too late for that 'url' event and Linking.getInitialURL() returns the
 * cold-start URL instead. Imported once at startup so no link is missed.
 */
let latestUrl: string | null = null;
const listeners = new Set<(url: string) => void>();

export function rememberIncomingUrl(url: string | null | undefined) {
  if (!url) return;
  latestUrl = url;
  listeners.forEach((listener) => listener(url));
}

export function latestIncomingUrl() {
  return latestUrl;
}

export function clearIncomingUrl(url?: string) {
  if (!url || latestUrl === url) latestUrl = null;
}

export function onIncomingUrl(listener: (url: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

if (Platform.OS !== 'web') {
  void Linking.getInitialURL().then((url) => { if (!latestUrl) rememberIncomingUrl(url); }).catch(() => {});
  Linking.addEventListener('url', ({ url }) => rememberIncomingUrl(url));
}
