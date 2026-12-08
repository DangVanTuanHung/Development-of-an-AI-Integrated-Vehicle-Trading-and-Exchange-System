import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Icon from "./Icon";

export type AuthValues = { register: boolean; username: string; password: string; email: string; firstName: string; lastName: string };
type Values = Omit<AuthValues, "register"> & { confirmation: string };
type Errors = Partial<Record<keyof Values, string>>;

function AuthField({ label, icon, error, password, disabled, ...props }: TextInputProps & { label: string; icon: Parameters<typeof Icon>[0]["name"]; error?: string; password?: boolean; disabled?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return <View style={s.field}><Text style={s.label}>{label}</Text><View style={[s.inputRow, focused && s.inputFocused, !!error && s.inputError]}><Icon name={icon} size={19} color={error ? "#b33c51" : focused ? "#7c3aed" : "#a38bb6"} />
    <TextInput {...props} accessibilityLabel={label} accessibilityHint={error} editable={!disabled} secureTextEntry={password && !visible} placeholderTextColor="#b1a1bf" style={s.input} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
    {password ? <Pressable accessibilityRole="button" accessibilityLabel={(visible ? "Ẩn " : "Hiện ") + label.toLowerCase()} accessibilityState={{ checked: visible }} disabled={disabled} onPress={() => setVisible(value => !value)} hitSlop={6} style={s.eye}><Icon name={visible ? "eye-off-outline" : "eye-outline"} size={21} color="#967aab" /></Pressable> : null}
  </View>{error ? <Text accessibilityRole="alert" style={s.fieldError}>{error}</Text> : null}</View>;
}

export default function AuthScreen({ registerMode, busy, error, onModeChange, onSubmit }: { registerMode: boolean; busy: boolean; error: string; onModeChange: (register: boolean) => void; onSubmit: (values: AuthValues) => Promise<void> }) {
  const [values, setValues] = useState<Values>({ username: "", password: "", email: "", firstName: "", lastName: "", confirmation: "" });
  const [errors, setErrors] = useState<Errors>({});
  const submitting = useRef(false);
  const set = (key: keyof Values, value: string) => { setValues(current => ({ ...current, [key]: value })); setErrors(current => ({ ...current, [key]: undefined })); };
  const mode = (register: boolean) => { if (busy || submitting.current || register === registerMode) return; setErrors({}); setValues(current => ({ ...current, password: "", confirmation: "" })); onModeChange(register); };
  const submit = async () => {
    if (busy || submitting.current) return;
    const next: Errors = {};
    if (!values.username.trim()) next.username = registerMode ? "Nhập tên đăng nhập của bạn." : "Nhập tên đăng nhập hoặc email.";
    if (!values.password) next.password = "Nhập mật khẩu của bạn.";
    if (registerMode) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) next.email = "Nhập địa chỉ email hợp lệ.";
      if (values.password.trim().length < 6) next.password = "Mật khẩu cần ít nhất 6 ký tự.";
      else if (values.password !== values.password.trim()) next.password = "Mật khẩu không được bắt đầu hoặc kết thúc bằng khoảng trắng.";
      if (!values.confirmation || values.confirmation !== values.password) next.confirmation = "Mật khẩu nhập lại chưa khớp.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    submitting.current = true;
    try { await onSubmit({ register: registerMode, username: values.username.trim(), password: values.password, email: values.email.trim(), firstName: values.firstName.trim(), lastName: values.lastName.trim() }); }
    finally { submitting.current = false; }
  };
  return <ScrollView style={s.screen} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
    <LinearGradient colors={["#302061", "#7132bd", "#a02ba7"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <View style={s.brand}><View style={s.brandMark}><Text style={s.brandLetter}>M</Text></View><Text style={s.brandName}>MOTIONX</Text><View style={s.heroIcon}><Icon name="sparkles-outline" size={21} color="#ead8ff" /></View></View>
      <Text style={s.heroTitle}>{registerMode ? "Hành trình mới,\nbắt đầu cùng bạn." : "Chào mừng bạn\nquay trở lại."}</Text>
      <Text style={s.heroCopy}>Tìm xe yêu thích. Hẹn xem trực tiếp.{"\n"}Kết nối người mua và người bán.</Text>
      <View style={s.heroTag}><Icon name="car-sport-outline" size={16} color="#e7d6ff" /><Text style={s.heroTagText}>Một tài khoản cho web và mobile</Text></View>
    </LinearGradient>
    <View style={s.form}>
      <View style={s.tabs} accessibilityRole="tablist">{[{ label: "Đăng nhập", register: false }, { label: "Đăng ký", register: true }].map(item => <Pressable key={item.label} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: registerMode === item.register }} disabled={busy} onPress={() => mode(item.register)} style={[s.tab, registerMode === item.register && s.tabSelected]}><Text style={[s.tabText, registerMode === item.register && s.tabTextSelected]}>{item.label}</Text></Pressable>)}</View>
      <Text style={s.heading}>{registerMode ? "Tạo tài khoản của bạn" : "Đăng nhập tài khoản"}</Text><Text style={s.description}>{registerMode ? "Chỉ vài thông tin để bắt đầu mua bán và trao đổi xe." : "Tiếp tục những cuộc trò chuyện và lịch hẹn đang chờ bạn."}</Text>
      <AuthField label={registerMode ? "Tên đăng nhập" : "Tên đăng nhập hoặc email"} icon="person-outline" value={values.username} onChangeText={value => set("username", value)} error={errors.username} disabled={busy} placeholder={registerMode ? "Tên bạn muốn sử dụng" : "Nhập tên đăng nhập hoặc email"} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" />
      {registerMode ? <><AuthField label="Email" icon="mail-outline" value={values.email} onChangeText={value => set("email", value)} error={errors.email} disabled={busy} placeholder="ban@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
        <View style={s.nameRow}><View style={s.nameCell}><AuthField label="Họ (không bắt buộc)" icon="person-outline" value={values.lastName} onChangeText={value => set("lastName", value)} disabled={busy} placeholder="Nguyễn" autoComplete="family-name" textContentType="familyName" /></View><View style={s.nameCell}><AuthField label="Tên (không bắt buộc)" icon="person-outline" value={values.firstName} onChangeText={value => set("firstName", value)} disabled={busy} placeholder="Minh Anh" autoComplete="given-name" textContentType="givenName" /></View></View>
      </> : null}
      <AuthField key={registerMode ? "new-password" : "password"} label="Mật khẩu" icon="lock-closed-outline" password value={values.password} onChangeText={value => set("password", value)} error={errors.password} disabled={busy} placeholder={registerMode ? "Tối thiểu 6 ký tự" : "Nhập mật khẩu"} autoCapitalize="none" autoCorrect={false} autoComplete={registerMode ? "new-password" : "current-password"} textContentType={registerMode ? "newPassword" : "password"} returnKeyType={registerMode ? "next" : "go"} onSubmitEditing={() => { if (!registerMode) void submit(); }} />
      {registerMode ? <AuthField label="Nhập lại mật khẩu" icon="shield-checkmark-outline" password value={values.confirmation} onChangeText={value => set("confirmation", value)} error={errors.confirmation} disabled={busy} placeholder="Nhập lại mật khẩu vừa tạo" autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={() => void submit()} /> : null}
      {error ? <View accessibilityRole="alert" style={s.error}><Icon name="alert-circle-outline" size={19} color="#b33c51" /><Text style={s.errorText}>{error}</Text></View> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={registerMode ? "Tạo tài khoản" : "Đăng nhập"} accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={() => void submit()} style={({ pressed }) => [s.submit, busy && { opacity: .65 }, pressed && { opacity: .85 }]}>
        <LinearGradient colors={["#7c3aed", "#a234ce"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.submitInner}>{busy ? <ActivityIndicator size="small" color="white" /> : <Icon name={registerMode ? "person-add-outline" : "log-in-outline"} color="white" size={21} />}<Text style={s.submitText}>{busy ? registerMode ? "Đang tạo tài khoản..." : "Đang đăng nhập..." : registerMode ? "Tạo tài khoản" : "Đăng nhập"}</Text>{!busy ? <Icon name="arrow-forward" color="white" size={19} /> : null}</LinearGradient>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => mode(!registerMode)} style={s.switch}><Text style={s.switchText}>{registerMode ? "Đã có tài khoản? " : "Bạn mới đến MOTIONX? "}<Text style={s.switchStrong}>{registerMode ? "Đăng nhập" : "Đăng ký ngay"}</Text></Text></Pressable>
    </View>
    <View style={s.footer}><Icon name="lock-closed-outline" size={13} color="#a895b7" /><Text style={s.footerText}>Mua bán xe, kết nối dễ dàng cùng MOTIONX.</Text></View>
  </ScrollView>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#faf7fd" }, page: { padding: 18, paddingBottom: 28, width: "100%", maxWidth: 560, alignSelf: "center" }, hero: { borderRadius: 25, padding: 23, overflow: "hidden" }, brand: { flexDirection: "row", alignItems: "center", gap: 9 }, brandMark: { width: 32, height: 32, borderRadius: 12, backgroundColor: "#ffffff28", justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: "#ffffff40" }, brandLetter: { fontSize: 18, fontWeight: "800", color: "white" }, brandName: { color: "white", fontSize: 18, fontWeight: "900", letterSpacing: .2 }, heroIcon: { marginLeft: "auto", width: 35, height: 35, borderRadius: 13, backgroundColor: "#ffffff16", alignItems: "center", justifyContent: "center" }, heroTitle: { color: "white", fontSize: 29, fontWeight: "900", lineHeight: 37, letterSpacing: -.7, marginTop: 23 }, heroCopy: { fontSize: 12, lineHeight: 21, color: "#e6d7f4", marginTop: 11 }, heroTag: { flexDirection: "row", gap: 7, alignItems: "center", marginTop: 20, paddingTop: 15, borderTopWidth: 1, borderTopColor: "#ffffff24" }, heroTagText: { fontSize: 11, color: "#e7d6ff", flexShrink: 1 },
  form: { borderWidth: 1, borderColor: "#e9e0f1", borderRadius: 23, padding: 19, backgroundColor: "white", marginTop: 17 }, tabs: { flexDirection: "row", gap: 5, padding: 5, backgroundColor: "#f5effa", borderRadius: 13 }, tab: { flex: 1, minHeight: 41, paddingVertical: 10, alignItems: "center", justifyContent: "center", borderRadius: 10 }, tabSelected: { backgroundColor: "white", shadowColor: "#462960", shadowOpacity: .08, shadowRadius: 6, elevation: 2 }, tabText: { color: "#a28ab2", fontSize: 13, fontWeight: "700" }, tabTextSelected: { color: "#7c3aed" }, heading: { fontSize: 22, lineHeight: 29, fontWeight: "800", color: "#382347", marginTop: 22 }, description: { color: "#9983a6", fontSize: 12, lineHeight: 20, marginTop: 6, marginBottom: 19 },
  field: { marginBottom: 15 }, label: { fontSize: 12, lineHeight: 18, fontWeight: "700", color: "#755c86", marginBottom: 7 }, inputRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: "#e9dff1", borderRadius: 12, paddingHorizontal: 12, backgroundColor: "#fdfbff" }, inputFocused: { borderColor: "#a374e2", backgroundColor: "#faf6ff" }, inputError: { borderColor: "#dc96a2", backgroundColor: "#fffafb" }, input: { flex: 1, minWidth: 0, paddingVertical: 13, color: "#382347", fontSize: 14 }, eye: { minWidth: 32, minHeight: 42, justifyContent: "center", alignItems: "center" }, fieldError: { color: "#b33c51", fontSize: 11, lineHeight: 17, marginTop: 5 }, nameRow: { flexDirection: "row", gap: 10 }, nameCell: { flex: 1, minWidth: 0 },
  error: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderRadius: 11, padding: 12, backgroundColor: "#fff0f2", marginBottom: 13 }, errorText: { color: "#b33c51", fontSize: 12, lineHeight: 20, flex: 1 }, submit: { borderRadius: 13, overflow: "hidden", marginTop: 3 }, submitInner: { minHeight: 53, paddingHorizontal: 15, paddingVertical: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }, submitText: { flex: 1, textAlign: "center", color: "white", fontSize: 14, fontWeight: "800" }, switch: { paddingVertical: 17, alignItems: "center" }, switchText: { fontSize: 12, lineHeight: 20, textAlign: "center", color: "#a18aad" }, switchStrong: { color: "#7c3aed", fontWeight: "800" }, footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 18 }, footerText: { color: "#ad99ba", fontSize: 10, flexShrink: 1 },
});
