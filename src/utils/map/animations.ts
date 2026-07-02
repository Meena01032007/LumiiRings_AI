import { withTiming, withSpring, Easing } from 'react-native-reanimated';

export const springConfig = {
  damping: 15,
  stiffness: 150,
};

export const slideIn = (value: number) => {
  'worklet';
  return withSpring(value, springConfig);
};

export const fadeIn = (value: number) => {
  'worklet';
  return withTiming(value, { duration: 300, easing: Easing.inOut(Easing.ease) });
};
