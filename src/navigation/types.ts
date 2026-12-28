import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type DocumentsStackParamList = {
  DocumentsHome: undefined;
  DocumentEditor: { id: number };
};

export type DocumentEditorProps = NativeStackScreenProps<
  DocumentsStackParamList,
  'DocumentEditor'
>;

export type RootTabsParamList = {
  DocumentsTab: undefined;
  CustomersTab: undefined;
  UnitsTab: undefined;
  SettingsTab: undefined;
};
