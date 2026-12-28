import React from 'react';
import { TextInput, type TextInputProps } from 'react-native-paper';

import { toNumber } from '../utils/money';

type Props = {
  value: number;
  onChange: (value: number) => void;
} & Omit<TextInputProps, 'value' | 'onChange' | 'onChangeText' | 'keyboardType'>;

export function NumericInput({ value, onChange, onBlur, ...rest }: Props) {
  const [text, setText] = React.useState(() => String(value));
  const focused = React.useRef(false);

  React.useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  return (
    <TextInput
      {...rest}
      keyboardType="decimal-pad"
      value={text}
      onChangeText={(t) => {
        setText(t);
        if (t.trim() === '') return;
        const n = toNumber(t, NaN);
        if (Number.isFinite(n)) onChange(n);
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(e) => {
        focused.current = false;
        const n = toNumber(text, NaN);
        setText(Number.isFinite(n) ? String(n) : String(value));
        onBlur?.(e);
      }}
    />
  );
}
