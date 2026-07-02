import AsyncStorage from '@react-native-async-storage/async-storage';

let secureStoreCache = undefined;

async function getSecureStore() {
  if (secureStoreCache !== undefined) return secureStoreCache;
  try {
    const module = await import('expo-secure-store');
    secureStoreCache = module;
  } catch {
    secureStoreCache = null;
  }
  return secureStoreCache;
}

export async function secureSetItem(key, value) {
  const secureStore = await getSecureStore();
  if (secureStore?.setItemAsync) {
    try {
      await secureStore.setItemAsync(key, value);
      return;
    } catch (err) {
      console.warn('SecureStore.setItemAsync failed, falling back to AsyncStorage:', err);
    }
  }
  return AsyncStorage.setItem(key, value);
}

export async function secureGetItem(key) {
  const secureStore = await getSecureStore();
  if (secureStore?.getItemAsync) {
    try {
      return await secureStore.getItemAsync(key);
    } catch (err) {
      console.warn('SecureStore.getItemAsync failed, falling back to AsyncStorage:', err);
    }
  }
  return AsyncStorage.getItem(key);
}

export async function secureRemoveItem(key) {
  const secureStore = await getSecureStore();
  if (secureStore?.deleteItemAsync) {
    try {
      await secureStore.deleteItemAsync(key);
      return;
    } catch (err) {
      console.warn('SecureStore.deleteItemAsync failed, falling back to AsyncStorage:', err);
    }
  }
  return AsyncStorage.removeItem(key);
}
