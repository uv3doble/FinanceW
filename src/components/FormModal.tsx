import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from './Motion';
import { formBottomInset } from './formInsets';
import { useTheme } from './ui';

type Props = { children: ReactNode; onClose: () => void };

function subscribeToKeyboard(update: () => void) {
  const show = Keyboard.addListener('keyboardDidShow', update);
  const hide = Keyboard.addListener('keyboardDidHide', update);
  return () => { show.remove(); hide.remove(); };
}

function keyboardTop() {
  return Keyboard.metrics()?.screenY;
}

// Keep the form in the root window. A native Android dialog can resize for the
// keyboard independently of the activity and apply the same inset twice.
function AndroidForm({ children, onClose }: Props) {
  const { C } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const top = useSyncExternalStore(subscribeToKeyboard, keyboardTop);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  return (
    <View
      testID="android-form-overlay"
      onLayout={event => setHeight(event.nativeEvent.layout.height)}
      style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, paddingBottom: formBottomInset(height, top, bottom) }]}
    >
      {children}
    </View>
  );
}

export function FormModal({ onClose, children }: Props) {
  const reduced = useReducedMotion();
  const { C } = useTheme();
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS === 'android') return <AndroidForm onClose={onClose}>{children}</AndroidForm>;
  return (
    <Modal visible animationType={reduced ? 'none' : 'slide'} presentationStyle="fullScreen" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding" enabled={Platform.OS === 'ios'}>
        <View style={{ flex: 1, paddingBottom: formBottomInset(0, undefined, bottom) }}>{children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
