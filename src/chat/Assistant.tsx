import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Keyboard, Linking, Pressable, ScrollView, TextInput, View, type TextInputInstance, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import { Button, Card, FONT, Icon, IconButton, Text, useTheme } from '../components/ui';
import { FormModal } from '../components/FormModal';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { useAppLock } from '../state/AppLockProvider';
import { localDate } from '../domain/ledger';
import { scheduleCommand } from '../domain/scheduleCommand';
import { ConnectChat } from './ConnectChat';
import { account, availableModels, chat, disconnect, usageUrl, type Model } from './chatgpt';
import type { Attachment, Turn } from './messages';
import { prepare, type Plan } from './actions';
import { cancelVoice, dictate, pick, stopVoice } from './input';
import { currentSignIn, forgetMobileRegistration, mobileSignInAvailable, signInOnPhone } from './mobileSignIn';
import { listChats, newChat, readChat, saveChat, type Conversation } from './history';
import { ChatSheet, Choice, History } from './ChatSheet';

type Panel = 'Adjuntar' | 'Mis chats' | 'Modelo' | 'Mis finanzas' | 'Cuenta';
export function Assistant() {
  const { data, commitChanges, close } = useFinance();
  const { isUnlocked } = useAppLock();
  const { t, language, locale } = useLocale();
  const { C, s } = useTheme();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof account>>>(null);
  const owner = profile?.subject ?? 'local';
  const [pair, setPair] = useState(false);
  const [conversation, setConversation] = useState(() => newChat());
  const { turns, share } = conversation;
  const [models, setModels] = useState<Model[]>([]);
  const [reload, setReload] = useState(0);
  const [justConnected, setJustConnected] = useState(false);
  const model = models.find(m => m.slug === conversation.model) ?? models[0];
  const [panel, setPanel] = useState<Panel>();
  const [pendingSend, setPendingSend] = useState(false);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [question, setQuestion] = useState<Turn>();
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'loading' | 'input' | 'speech' | 'chat' | 'account' | ''>(() => currentSignIn() ? 'account' : 'loading');
  const [plan, setPlan] = useState<Plan>();
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const saving = useRef(false);
  const input = useRef<TextInputInstance>(null);
  const log = useRef<ScrollViewInstance>(null);
  const local = scheduleCommand(draft, data.rules);
  const exact = !files.length && local?.matches.length === 1 ? local : null;

  useEffect(() => {
    let active = true;
    mounted.current = true;
    const pending = currentSignIn();
    const ready = pending ? pending.result.then(() => account()) : account();
    ready.then(value => {
      if (!active) return;
      setProfile(value);
      setJustConnected(!!pending && !!value);
      const subject = value?.subject ?? 'local';
      const latest = listChats(subject)[0];
      setConversation(latest ? readChat(subject, latest.id) : newChat());
    }).catch(() => setError(t('No se pudo leer la sesión. Vuelve a conectar.'))).finally(() => setBusy(''));
    return () => {
      active = false;
      controller.current?.abort();
      mounted.current = false;
      cancelVoice();
    };
  }, [t]);

  useEffect(() => {
    if (!profile) return;
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 20000);
    let active = true;
    availableModels(request.signal).then(choices => {
      if (active) setModels(choices);
    }).catch(() => {
      if (active) setError(t('No se cargaron los modelos. Toca Modelo para reintentar.'));
    }).finally(() => clearTimeout(timer));
    return () => { active = false; request.abort(); clearTimeout(timer); };
  }, [profile, reload, t]);

  function show(value: Panel) {
    Keyboard.dismiss();
    setPanel(value);
  }
  function hide() {
    setPanel(undefined);
    setPendingSend(false);
  }
  function switchChat(next = newChat(model?.slug)) {
    hide();
    setConversation(next);
    setPlan(undefined);
    setDraft('');
    setFiles([]);
    setError('');
  }
  function save(next: Conversation) {
    setConversation(next);
    try { saveChat(owner, next); }
    catch { setError(t('No se pudo actualizar el historial.')); }
  }
  function leave() {
    if (panel) { hide(); return; }
    if (busy === 'account') { currentSignIn()?.controller.abort(); return; }
    if (pair) { setPair(false); return; }
    if (draft || files.length || plan || busy === 'chat') {
      Alert.alert(t('Cerrar chat'), t('Se conservará el historial. Los borradores y cambios sin confirmar se descartarán.'), [
        { text: t('Cancelar') }, { text: t('Cerrar'), onPress: close },
      ]);
    } else close();
  }
  async function connected() {
    const next = await account();
    if (!next) throw Error('login');
    setProfile(next);
    setJustConnected(true);
    setConversation(newChat());
    setPlan(undefined);
    setPair(false);
    setError('');
  }
  async function authorize() {
    if (!mobileSignInAvailable) { setPair(true); return; }
    if (currentSignIn()) return;
    Keyboard.dismiss();
    setError('');
    setBusy('account');
    const attempt = signInOnPhone();
    try {
      await attempt.result;
      if (mounted.current) await connected();
    } catch (e) {
      if (!mounted.current || attempt.controller.signal.aborted || !(e instanceof Error) || e.message === 'cancel') return;
      const messages: Record<string, string> = {
        permission: 'La cuenta no autorizó el uso del plan de ChatGPT.',
        exchange: 'ChatGPT no aceptó el código. Inicia la conexión de nuevo.',
        keys: 'No se pudieron obtener las claves de ChatGPT. Revisa la conexión.',
        identity: 'No se pudo verificar la identidad de ChatGPT. Revisa la fecha y la hora del teléfono.',
      };
      setError(t(messages[e.message] ?? 'No se pudo conectar ChatGPT. Vuelve a intentarlo.'));
    } finally {
      if (mounted.current) setBusy('');
    }
  }
  async function signOut() {
    switchChat(newChat());
    setBusy('loading');
    try {
      const revoked = await disconnect();
      setProfile(null);
      setJustConnected(false);
      setModels([]);
      forgetMobileRegistration();
      if (!revoked) Alert.alert(t('Sesión local eliminada'), t('Revoca también el acceso desde ChatGPT.'), [
        { text: t('Gestionar uso'), onPress: () => void Linking.openURL(usageUrl) },
      ]);
    } catch { setError(t('No se pudo desconectar. Inténtalo de nuevo.')); }
    finally { setBusy(''); }
  }
  async function attach(images: boolean) {
    hide();
    setBusy('input');
    setError('');
    try { setFiles(await pick(files, images)); }
    catch { setError(t('Elige hasta 6 adjuntos de 25 MB en total. JPG, PNG, WebP, PDF, TXT o CSV.')); }
    finally { setBusy(''); }
  }
  async function voice() {
    Keyboard.dismiss();
    setBusy('input');
    setError('');
    try {
      const transcript = await dictate(locale, () => setBusy('speech'));
      if (transcript) setDraft(old => [old.trim(), transcript].filter(Boolean).join(' ').slice(0, 4000));
    } catch (e) {
      const reason = e instanceof Error ? e.message : '';
      if (reason === 'permission') {
        Alert.alert(t('Micrófono'), t('Permite el acceso al micrófono para dictar.'), [
          { text: t('Cancelar') }, { text: t('Ajustes'), onPress: () => void Linking.openSettings() },
        ]);
      } else {
        input.current?.focus();
        setError(t(reason === 'empty' ? 'No se escuchó la frase. Vuelve a dictar.' : 'Usa el micrófono del teclado para dictar aquí.'));
      }
    } finally { setBusy(''); }
  }

  async function send(allowed?: boolean) {
    if (busy || controller.current || !isUnlocked() || (!draft.trim() && !files.length)) return;
    if (!profile && !exact) { void authorize(); return; }
    if (!exact && !model) { show('Modelo'); return; }
    if (!exact && allowed === undefined && conversation.accessChosen !== true) {
      setPendingSend(true);
      show('Mis finanzas');
      return;
    }
    const access = allowed ?? share;
    const prompt = draft.trim() || t('Resume los adjuntos sin cambiar mis datos.');
    const user: Turn = { role: 'user', text: prompt, files: files.map(f => f.name), financeAccess: access, localOnly: !!exact };
    Keyboard.dismiss();
    setError('');
    saving.current = false;
    const running = new AbortController();
    controller.current = running;
    const timer = setTimeout(() => running.abort(), 180000);
    setBusy('chat');
    setQuestion(user);
    setDraft('');
    setFiles([]);
    try {
      const result = exact
        ? { text: t('Cambio preparado en el teléfono. Revisa los montos.'),
            plan: prepare(data, [{ type: 'edit-rule', id: exact.matches[0].id, amount: exact.after }], language, randomUUID) }
        : await chat(turns, prompt, files, language, access ? data : undefined, running.signal, setAnswer, model.slug, owner);
      if (running.signal.aborted) throw Error('cancel');
      const reply: Turn = { role: 'assistant', financeAccess: access, localOnly: !!exact, model: exact ? undefined : model.display_name,
        text: result.text || t('Revisa la propuesta antes de confirmar.'), details: result.plan?.details };
      save({ ...conversation, model: model?.slug ?? '', share: access, accessChosen: !exact || conversation.accessChosen,
        turns: [...turns, user, reply] });
      setPlan(result.plan);
    } catch (e) {
      setDraft(draft);
      setFiles(files);
      const reason = e instanceof Error ? e.message : '';
      setError(t(running.signal.aborted ? 'Envío interrumpido. Conservamos el borrador.'
        : reason === 'limit' ? 'Llegaste al límite de tu plan. Revisa el uso en ChatGPT.'
        : reason === 'login' ? 'Sesión caducada o sin permiso. Desconecta y vuelve a vincular tu cuenta.'
        : reason === 'unsupported' ? 'El modelo no aceptó el mensaje. Revisa los adjuntos.'
        : reason === 'invalid-action' ? 'Revisa los datos o solicita menos cambios a la vez.'
        : 'ChatGPT no pudo responder. Revisa tu conexión e inténtalo de nuevo.'));
    } finally {
      clearTimeout(timer);
      controller.current = null;
      setQuestion(undefined);
      setBusy('');
      setAnswer('');
    }
  }

  function accessChoice(value: boolean) {
    hide();
    if (pendingSend) void send(value);
    else save({ ...conversation, share: value, accessChosen: true });
  }
  function resolve(accept: boolean) {
    if (!plan || busy || saving.current || !isUnlocked()) return;
    saving.current = true;
    const stale = plan.base !== data || plan.date !== localDate();
    if (accept && !stale && !commitChanges(plan.base, plan.changes)) { saving.current = false; return; }
    const text = !accept ? t('Propuesta descartada.') : stale ? t('Los datos cambiaron. Solicita otra propuesta.') : t('Guardado en FinanceW.');
    save({ ...conversation, turns: [...turns, { role: 'assistant', text, financeAccess: turns.at(-1)?.financeAccess, localOnly: turns.at(-1)?.localOnly }] });
    setPlan(undefined);
  }

  const locked = !!busy || !!plan || !!draft || !!files.length;
  const canSend = !busy && (!!files.length || !!draft.trim());
  return <FormModal onClose={leave}>
    <View style={[s.between, { paddingHorizontal: 16, paddingTop: insets.top + 8, paddingBottom: 10, gap: 7 }]}>
      {pair ? <IconButton name="chevron-back-outline" label={t('Volver')} onPress={leave} />
        : <IconButton name="menu-outline" label={t('Mis chats')} disabled={locked} onPress={() => show('Mis chats')} />}
      <Pressable accessibilityRole="button" disabled={!!busy || pair} onPress={() => profile ? show('Modelo') : void authorize()}
        style={{ flex: 1, paddingLeft: 4, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '600' }}>{t(pair ? 'Conectar cuenta' : 'Asistente')}</Text>
        {!pair && <View style={s.row}>
          <Text numberOfLines={1} style={{ color: C.accent, fontSize: 14, flexShrink: 1 }}>{profile ? model?.display_name || t('Modelo') : 'ChatGPT'}</Text>
          <Icon name="chevron-down" size={15} color={C.accent} />
        </View>}
      </Pressable>
      {!pair && <IconButton disabled={locked} name="create-outline" label={t('Nuevo chat')} onPress={() => switchChat()} />}
      {!pair && <IconButton name="close-outline" label={t('Cerrar')} onPress={leave} />}
    </View>
    {pair ? <ConnectChat done={() => void connected()} /> : <>
      {profile && justConnected && <Pressable accessibilityRole="button" accessibilityLiveRegion="polite"
        onPress={() => setJustConnected(false)} style={[s.row, { marginHorizontal: 16, gap: 8, backgroundColor: C.soft, borderRadius: 16, padding: 12 }]}>
        <Icon name="checkmark-circle" color={C.accent} size={18} />
        <Text style={{ color: C.accent, flex: 1 }} numberOfLines={2}>{t('ChatGPT conectado')} · {profile.email}</Text>
        <Icon name="close" color={C.muted} size={17} />
      </Pressable>}
      {busy === 'account' && <Text accessibilityLiveRegion="polite" style={[s.muted, { textAlign: 'center' }]}>{t('Conectando…')}</Text>}
      <ScrollView ref={log} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => { if (turns.length || question) log.current?.scrollToEnd({ animated: false }); }}>
        {!turns.length && !question && <View style={{ flex: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 10 }}>
          <View style={{ alignSelf: 'center', backgroundColor: C.soft, borderRadius: 24, padding: 18 }}>
            <Icon name="sparkles-outline" size={32} color={C.accent} />
          </View>
          <Text style={[s.title, { fontSize: 26, textAlign: 'center' }]}>{t('¿En qué te ayudo?')}</Text>
          <Text style={{ color: C.muted, lineHeight: 23, fontSize: 16, textAlign: 'center' }}>{t('Consulta tus finanzas, importa movimientos o edita tus metas y programaciones. Puedes escribir, dictar o adjuntar archivos. Tú confirmas los cambios.')}</Text>
          {!profile && (busy === 'account'
            ? <Button secondary onPress={() => currentSignIn()?.controller.abort()}>{t('Cancelar conexión')}</Button>
            : <Button disabled={!!busy} onPress={() => void authorize()}>{t('Continuar con ChatGPT')}</Button>)}
        </View>}
        {(question ? [...turns, question] : turns).map((turn, index) => {
          const user = turn.role === 'user';
          return <View key={index} style={user ? { maxWidth: '90%', padding: 15, gap: 7, borderRadius: 21,
            borderBottomRightRadius: 7, backgroundColor: C.soft, alignSelf: 'flex-end' } : { gap: 7 }}>
            {!!turn.model && <View style={[s.row, { gap: 6 }]}>
              <Icon name="sparkles" size={15} color={C.accent} /><Text style={s.muted}>{turn.model}</Text>
            </View>}
            {turn.files?.map((name, i) => <Text key={i} numberOfLines={1} style={s.muted}>↳ {name}</Text>)}
            <Text selectable style={{ fontSize: 16, lineHeight: 24 }}>{turn.text}</Text>
            {turn.details && !(plan && index === turns.length - 1) && <Card style={{ gap: 10 }}>
              <Text style={s.muted}>{t('Propuesta')}</Text>
              {turn.details.map((detail, i) => <Text selectable key={i}>{detail}</Text>)}
            </Card>}
          </View>;
        })}
        {busy === 'chat' && <Text style={{ lineHeight: 22 }}>{answer || t('Pensando…')}</Text>}
        {plan && <Card style={{ gap: 14 }}>
          <Text style={s.sectionTitle}>{t('Revisar cambios')} · {plan.details.length}</Text>
          {plan.details.map((detail, i) => <Text key={i} selectable style={{ lineHeight: 22, paddingVertical: 8, borderTopColor: C.line, borderTopWidth: 1 }}>{detail}</Text>)}
          <Button disabled={!!busy} onPress={() => resolve(true)}>{t('Confirmar cambios')}</Button>
          <Button disabled={!!busy} secondary onPress={() => resolve(false)}>{t('Descartar')}</Button>
        </Card>}
      </ScrollView>
      <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }}>
        {!!error && <Text accessibilityRole="alert" style={{ color: C.danger, fontSize: 13 }}>{error}</Text>}
        {profile && <View style={[s.between, { paddingHorizontal: 4 }]}>
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => show('Mis finanzas')}
            style={[s.row, { gap: 5, backgroundColor: share ? C.soft : C.bg, padding: 8, borderRadius: 17 }]}>
            <Icon name={share ? 'checkmark-circle' : 'lock-closed-outline'} color={C.accent} size={16} />
            <Text style={s.link}>{t('Mis finanzas')}</Text>
          </Pressable>
          <Pressable disabled={!!busy} accessibilityRole="button" onPress={() => show('Cuenta')} style={[s.row, { gap: 5, minHeight: 38 }]}>
            <Text style={s.muted}>{t('Plan ChatGPT')}</Text><Icon name="person-circle-outline" size={21} color={C.muted} />
          </Pressable>
        </View>}
        <View style={{ borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, padding: 6, borderRadius: 26 }}>
          {!!files.length && <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 7, padding: 6 }} keyboardShouldPersistTaps="handled">
            {files.map((file, i) => <Pressable key={i} accessibilityRole="button" disabled={!!busy} accessibilityLabel={t('Quitar adjunto') + ' ' + file.name}
              onPress={() => setFiles(files.filter((_, j) => j !== i))} style={[s.row, { gap: 8, padding: 10, backgroundColor: C.soft, borderRadius: 16 }]}>
              {file.mime.startsWith('image/') ? <Image source={{ uri: 'data:' + file.mime + ';base64,' + file.base64 }} style={{ width: 38, height: 38, borderRadius: 9 }} /> : <Icon name="document-text-outline" />}
              <View><Text numberOfLines={1} style={{ maxWidth: 130, fontSize: 13 }}>{file.name}</Text>
                <Text style={s.muted}>{((file.size || 0) / 1048576).toFixed(2)} MB</Text></View>
              <Icon name="close" size={18} />
            </Pressable>)}
          </ScrollView>}
          {busy === 'speech' ? <View style={s.between}>
            <IconButton name="close-outline" label={t('Cancelar')} onPress={cancelVoice} />
            <Text accessibilityLiveRegion="polite" style={s.link}>{t('Escuchando…')}</Text>
            <IconButton name="checkmark" label={t('Terminar dictado')} onPress={stopVoice} />
          </View> : <View style={s.row}>
            <IconButton disabled={!!busy} name="add-outline" label={t('Adjuntar')} onPress={() => show('Adjuntar')} />
            <TextInput ref={input} multiline maxLength={4000} editable={busy !== 'chat'} value={draft} onChangeText={setDraft}
              accessibilityLabel={t('Mensaje')} placeholder={t(plan ? 'Pide un ajuste…' : 'Escribe aquí…')} placeholderTextColor={C.muted}
              style={{ flex: 1, color: C.ink, fontSize: 16, fontFamily: FONT, paddingVertical: 10, maxHeight: 112 }} />
            <IconButton disabled={!!busy} name="mic-outline" label={t('Dictar mensaje')} onPress={() => void voice()} />
            <Pressable accessibilityRole="button" accessibilityLabel={t(busy === 'chat' ? 'Detener' : 'Enviar')}
              disabled={busy !== 'chat' && !canSend} onPress={() => busy === 'chat' ? controller.current?.abort() : void send()}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22,
                backgroundColor: C.accent, opacity: busy === 'chat' || canSend ? 1 : 0.45 }}>
              <Icon name={busy === 'chat' ? 'stop' : 'arrow-up'} color={C.onAccent} />
            </Pressable>
          </View>}
        </View>
        {!!exact && <Text style={s.muted}>{t('Este cambio se prepara sin enviar datos a ChatGPT.')}</Text>}
      </View>
      {panel && <ChatSheet title={t(panel)} close={hide}>
        {panel === 'Adjuntar' && <>
          <Choice icon="images-outline" title={t('Imágenes')} detail="JPG, PNG, WebP" select={() => void attach(true)} />
          <Choice icon="document-text-outline" title={t('Archivos')} detail="PDF, TXT, CSV" select={() => void attach(false)} />
          <Text style={[s.muted, { marginTop: 6 }]}>{t('Hasta 6 adjuntos y 25 MB en total por mensaje.')}</Text>
        </>}
        {panel === 'Mis chats' && <History owner={owner} current={conversation.id} open={switchChat} />}
        {panel === 'Modelo' && <>
          {models.map(item => <Choice key={item.slug} icon="sparkles-outline" title={item.display_name}
            active={item.slug === model.slug} select={() => { save({ ...conversation, model: item.slug }); hide(); }} />)}
          {!models.length && <Choice icon="refresh-outline" title={t('Reintentar')} select={() => { hide(); setError(''); setReload(reload + 1); }} />}
          <Choice icon="person-circle-outline" title={t('Cuenta')} detail={profile?.email} select={() => show('Cuenta')} />
        </>}
        {panel === 'Mis finanzas' && <>
          <Text style={{ fontSize: 16, lineHeight: 23, marginBottom: 8 }}>{t('En este chat, ChatGPT podrá consultar saldo, movimientos, notas, categorías, metas y programaciones. Revisa los cambios antes de guardarlos. Puedes retirar el permiso aquí.')}</Text>
          <Button onPress={() => accessChoice(true)}>{t('Permitir en este chat')}</Button>
          <Button secondary onPress={() => accessChoice(false)}>{t('Continuar sin acceso')}</Button>
          <Text style={s.muted}>{t('El historial se guarda en este teléfono. Abre un chat nuevo para empezar sin contexto previo.')}</Text>
        </>}
        {panel === 'Cuenta' && <>
          <Text style={[s.muted, { marginBottom: 10 }]}>{profile?.email}</Text>
          <Choice title={t('Gestionar uso')} icon="open-outline" select={() => void Linking.openURL(usageUrl)} />
          <Choice title={t('Desconectar')} icon="log-out-outline" select={() => void signOut()} />
        </>}
      </ChatSheet>}
    </>}
  </FormModal>;
}
