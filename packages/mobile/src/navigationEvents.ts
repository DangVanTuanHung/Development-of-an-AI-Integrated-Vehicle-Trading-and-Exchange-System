const listeners = new Set<() => void>();
export const navigationChanged = () => listeners.forEach(listener => listener());
export const subscribeNavigation = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
