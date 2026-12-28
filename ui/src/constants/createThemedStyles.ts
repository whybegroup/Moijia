import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

type NamedStyles<T> = {
  [P in keyof T]: ViewStyle | TextStyle | ImageStyle;
};

const refreshers: Array<() => void> = [];

export function refreshThemedStyles(): void {
  for (const refresh of refreshers) refresh();
}

/** StyleSheet that rebuilds when the active color scheme changes. */
export function createThemedStyles<T extends NamedStyles<T> | NamedStyles<any>>(
  factory: () => T & NamedStyles<any>,
): T {
  let sheet = StyleSheet.create(factory());
  const proxy = new Proxy({} as T, {
    get(_target, prop) {
      return (sheet as Record<string | symbol, unknown>)[prop];
    },
    has(_target, prop) {
      return prop in sheet;
    },
    ownKeys() {
      return Reflect.ownKeys(sheet);
    },
    getOwnPropertyDescriptor(_target, prop) {
      const desc = Object.getOwnPropertyDescriptor(sheet, prop);
      if (!desc) return undefined;
      return { ...desc, configurable: true };
    },
  });
  refreshers.push(() => {
    sheet = StyleSheet.create(factory());
  });
  return proxy;
}
