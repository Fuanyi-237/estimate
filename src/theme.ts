import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

const brandColors = {
  primary: '#1E88E5',
  secondary: '#1565C0',
  tertiary: '#00ACC1',
};

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    ...brandColors,
  },
};

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    ...brandColors,
  },
};
