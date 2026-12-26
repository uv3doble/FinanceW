import { useLocale } from '../state/LocaleProvider';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { FadeContent } from './Motion';
import { FONT, Icon, Text, useTheme } from './ui';

export const iconGroups = [
  { name: 'Frecuentes', icons: [['grid', 'General'], ['restaurant', 'Restaurante'], ['car', 'Auto'], ['bag-handle', 'Compras'], ['home', 'Casa'], ['heart', 'Salud'], ['cafe', 'Café'], ['briefcase', 'Trabajo'], ['cash', 'Dinero'], ['gift', 'Regalos'], ['school', 'Educación'], ['paw', 'Mascotas']] },
  { name: 'Comida', icons: [['fast-food', 'Comida rápida'], ['pizza', 'Pizza'], ['ice-cream', 'Helado'], ['wine', 'Bebidas'], ['beer', 'Cerveza'], ['nutrition', 'Frutas'], ['fish', 'Pescado'], ['basket', 'Supermercado'], ['cart', 'Carrito'], ['restaurant', 'Restaurante'], ['cafe', 'Café']] },
  { name: 'Hogar', icons: [['home', 'Casa'], ['bed', 'Dormitorio'], ['bulb', 'Electricidad'], ['water', 'Agua'], ['flame', 'Gas'], ['wifi', 'Internet'], ['tv', 'Televisión'], ['construct', 'Reparaciones'], ['hammer', 'Herramientas'], ['key', 'Alquiler'], ['flower', 'Plantas'], ['leaf', 'Jardín']] },
  { name: 'Transporte', icons: [['car', 'Auto'], ['bus', 'Autobús'], ['bicycle', 'Bicicleta'], ['train', 'Tren'], ['subway', 'Metro'], ['airplane', 'Avión'], ['boat', 'Barco'], ['walk', 'Caminar'], ['speedometer', 'Combustible'], ['map', 'Viajes'], ['compass', 'Turismo'], ['ticket', 'Boletos']] },
  { name: 'Personal', icons: [['shirt', 'Ropa'], ['watch', 'Reloj'], ['glasses', 'Gafas'], ['cut', 'Peluquería'], ['sparkles', 'Belleza'], ['diamond', 'Joyas'], ['bag', 'Accesorios'], ['fitness', 'Gimnasio'], ['barbell', 'Ejercicio'], ['football', 'Fútbol'], ['basketball', 'Baloncesto'], ['tennisball', 'Tenis']] },
  { name: 'Salud', icons: [['heart', 'Salud'], ['medkit', 'Medicina'], ['medical', 'Farmacia'], ['bandage', 'Tratamiento'], ['pulse', 'Consulta'], ['body', 'Cuidado personal'], ['happy', 'Bienestar'], ['paw', 'Mascotas'], ['shield-checkmark', 'Seguro'], ['umbrella', 'Protección']] },
  { name: 'Ocio', icons: [['game-controller', 'Videojuegos'], ['musical-notes', 'Música'], ['headset', 'Audio'], ['film', 'Cine'], ['camera', 'Fotografía'], ['book', 'Libros'], ['color-palette', 'Arte'], ['balloon', 'Fiestas'], ['bonfire', 'Camping'], ['sunny', 'Vacaciones'], ['planet', 'Explorar'], ['trophy', 'Deportes']] },
  { name: 'Finanzas', icons: [['flag', 'Meta de ahorro'], ['wallet', 'Billetera'], ['cash', 'Dinero'], ['briefcase', 'Trabajo'], ['business', 'Negocio'], ['storefront', 'Ventas'], ['calculator', 'Impuestos'], ['receipt', 'Facturas'], ['document-text', 'Documentos'], ['trending-up', 'Rendimientos'], ['pie-chart', 'Presupuesto'], ['gift', 'Regalos'], ['school', 'Educación']] },
  { name: 'Tecnología', icons: [['phone-portrait', 'Teléfono'], ['laptop', 'Computadora'], ['desktop', 'Escritorio'], ['tablet-portrait', 'Tableta'], ['print', 'Impresión'], ['cloud', 'Nube'], ['code-slash', 'Software'], ['battery-charging', 'Energía'], ['hardware-chip', 'Electrónica'], ['server', 'Servidor']] },
];
const allIcons = [...new Map(iconGroups.flatMap(group => group.icons).map(([name, label]) => [name, { name: `${name}-outline`, label }])).values()];
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export function CategoryIconPicker({ selected, color, onSelect }: { selected: string; color: string; onSelect: (value: string) => void }) {
  const { t } = useLocale();
  const { C, s } = useTheme();

  const [group, setGroup] = useState(0); const [search, setSearch] = useState('');
  const visible = search.trim() ? allIcons.filter(icon => normalize(t(icon.label) + ' ' + icon.label).includes(normalize(search.trim()))) : iconGroups[group].icons.map(([name, label]) => ({ name: `${name}-outline`, label }));
  const selectedLabel = allIcons.find(icon => icon.name === selected)?.label || t("Personalizado");
  return <View style={{ gap: 13 }}>
    <View style={[s.between, { backgroundColor: C.surface, borderRadius: 16, paddingHorizontal: 14, minHeight: 54 }]}><Icon name="search-outline" color={C.muted} size={19} /><TextInput accessibilityLabel={t("Buscar icono")} value={search} onChangeText={setSearch} placeholder={t("Buscar icono")} placeholderTextColor={C.muted} style={{ flex: 1, minHeight: 52, fontFamily: FONT, color: C.ink }} />{search ? <Pressable accessibilityRole="button" accessibilityLabel={t("Limpiar búsqueda de iconos")} onPress={() => setSearch('')} style={{ padding: 12 }}><Icon name="close-outline" size={18} /></Pressable> : <Icon name={selected} color={color} />}</View>
    {!search.trim() && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>{iconGroups.map((item, index) => <Pressable key={item.name} accessibilityRole="button" accessibilityState={{ selected: group === index }} onPress={() => setGroup(index)} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 13, backgroundColor: group === index ? C.accent : C.surface, justifyContent: 'center' }}><Text style={{ color: group === index ? C.onAccent : C.muted, fontSize: 12 }}>{t(item.name)}</Text></Pressable>)}</ScrollView>}
    <FadeContent changeKey={`${group}-${search}`}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>{visible.map(icon => <Pressable key={icon.name} accessibilityRole="button" accessibilityLabel={t(icon.label)} accessibilityState={{ selected: selected === icon.name }} onPress={() => onSelect(icon.name)} style={({ pressed }) => ({ width: '22%', minHeight: 58, backgroundColor: selected === icon.name ? C.soft : C.surface, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: selected === icon.name ? C.accent : C.surface, opacity: pressed ? 0.6 : 1 })}><Icon name={icon.name} color={color} size={25} /></Pressable>)}</View></FadeContent>
    <View style={[s.row, { gap: 7 }]}><Icon name={selected} color={color} size={16} /><Text style={[s.muted, { fontSize: 12 }]}>{t(selectedLabel)}</Text></View>
    {!visible.length && <Text style={s.muted}>{t("Sin iconos con ese nombre")}</Text>}
  </View>;
}
