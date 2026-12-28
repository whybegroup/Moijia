import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export type TutorialRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Measurable = {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

type TutorialTargetContextType = {
  register: (id: string, node: Measurable | null) => void;
  measure: (id: string) => Promise<TutorialRect | null>;
};

const fallbackTargets: TutorialTargetContextType = {
  register: () => {},
  measure: async () => null,
};

const TutorialTargetContext = createContext<TutorialTargetContextType>(fallbackTargets);

export function useTutorialTargets(): TutorialTargetContextType {
  return useContext(TutorialTargetContext);
}

export function TutorialTargetProvider({ children }: { children: ReactNode }) {
  const nodes = useRef(new Map<string, Measurable>());

  const register = useCallback((id: string, node: Measurable | null) => {
    if (!node) {
      nodes.current.delete(id);
      return;
    }
    nodes.current.set(id, node);
  }, []);

  const measure = useCallback((id: string) => {
    const node = nodes.current.get(id);
    if (!node) return Promise.resolve(null);
    return new Promise<TutorialRect | null>((resolve) => {
      node.measureInWindow((x, y, width, height) => {
        if (!width || !height) {
          resolve(null);
          return;
        }
        resolve({ x, y, width, height });
      });
    });
  }, []);

  const value = useMemo(() => ({ register, measure }), [register, measure]);

  return (
    <TutorialTargetContext.Provider value={value}>{children}</TutorialTargetContext.Provider>
  );
}

export function TutorialAnchor({
  id,
  children,
  style,
}: {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { register } = useTutorialTargets();

  const setRef = useCallback(
    (node: View | null) => {
      const measurable = node as unknown as Measurable | null;
      register(id, measurable?.measureInWindow ? measurable : null);
    },
    [id, register],
  );

  return (
    <View ref={setRef as never} collapsable={false} style={style}>
      {children}
    </View>
  );
}
