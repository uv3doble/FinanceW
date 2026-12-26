import { useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { FONT, Icon, IconButton, Text, useTheme } from '../components/ui';
import { useLocale } from '../state/LocaleProvider';
import { deleteChat, listChats, readChat, type Conversation } from './history';

export function ChatSheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const { C, s } = useTheme();
  const { t } = useLocale();
  return <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
    <Pressable accessibilityLabel={t('Cerrar')} onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: '#10131C66' }]} />
    <View style={{ backgroundColor: C.bg, paddingHorizontal: 20, paddingBottom: 24, maxHeight: '85%', borderTopLeftRadius: 30, borderTopRightRadius: 30 }}>
      <View style={[s.between, { paddingVertical: 15 }]}>
        <Text style={[s.title, { fontSize: 23 }]}>{title}</Text>
        <IconButton label={t('Cerrar')} name="close-outline" onPress={close} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 9, paddingBottom: 10 }}>{children}</ScrollView>
    </View>
  </View>;
}

export function Choice({ icon, title, detail, select, active }: {
  icon: string; title: string; detail?: string; select: () => void; active?: boolean;
}) {
  const { C, s } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={select}
    style={({ pressed }) => [s.row, { backgroundColor: pressed || active ? C.soft : C.surface, padding: 14, borderRadius: 20, gap: 13 }]}>
    <View style={{ backgroundColor: active ? C.accent : C.soft, borderRadius: 15, padding: 11 }}>
      <Icon name={icon} color={active ? C.onAccent : C.accent} />
    </View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '500' }}>{title}</Text>
      {!!detail && <Text style={s.muted}>{detail}</Text>}
    </View>
    <Icon name={active ? 'checkmark-circle' : 'chevron-forward'} color={active ? C.accent : C.muted} size={19} />
  </Pressable>;
}

export function History({ owner, current, open }: { owner: string; current: string; open: (value?: Conversation) => void }) {
  const { C, s } = useTheme();
  const { locale, t } = useLocale();
  const [query, search] = useState('');
  const [rows, update] = useState(() => listChats(owner));
  const matches = rows.filter(row => row.title.toLowerCase().includes(query.trim().toLowerCase()));
  function remove(id: string) {
    Alert.alert(t('Eliminar chat'), t('Se eliminará la conversación de este teléfono. Tus movimientos se conservarán.'), [
      { text: t('Cancelar') },
      { text: t('Eliminar'), style: 'destructive', onPress: () => {
        try {
          deleteChat(owner, id);
          update(rows.filter(row => row.id !== id));
          if (current === id) open();
        } catch { Alert.alert(t('No se pudo actualizar el historial.')); }
      } },
    ]);
  }
  return <>
    <Choice title={t('Nuevo chat')} icon="create-outline" select={() => open()} />
    {!!rows.length && <TextInput value={query} onChangeText={search} placeholder={t('Buscar chats')} placeholderTextColor={C.muted}
      style={{ color: C.ink, fontFamily: FONT, backgroundColor: C.soft, borderRadius: 16, padding: 14, fontSize: 16 }} />}
    {!matches.length && <Text style={[s.muted, { padding: 10 }]}>{t('Sin conversaciones')}</Text>}
    {matches.map(row => <View key={row.id} style={[s.row, { gap: 6 }]}>
      <View style={{ flex: 1 }}>
        <Choice title={row.title} icon="chatbubble-outline" active={row.id === current}
          detail={new Date(row.updated).toLocaleDateString(locale)} select={() => open(readChat(owner, row.id))} />
      </View>
      <IconButton name="trash-outline" label={t('Eliminar chat') + ' · ' + row.title} onPress={() => remove(row.id)} />
    </View>)}
  </>;
}
