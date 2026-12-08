import * as SecureStore from "expo-secure-store";

const tokenKey = "motionx.mobile.token";
export const loadToken = () => SecureStore.getItemAsync(tokenKey);
export const storeToken = (token: string) => SecureStore.setItemAsync(tokenKey, token);
export const clearToken = () => SecureStore.deleteItemAsync(tokenKey);
