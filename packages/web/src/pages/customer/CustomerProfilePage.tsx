import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authAPI, userAPI } from "@ebike/shared-code/api";
import { useAuth } from "@ebike/shared-code/hooks";
import type { UserAddressRequest, UserAddressResponse, UserProfileResponse } from "@ebike/shared-code/types";
import { ArrowLeft, ArrowUpRight, CalendarDays, Camera, Check, CheckCircle2, CircleAlert, Eye, EyeOff, Home, KeyRound, LoaderCircle, LockKeyhole, LogOut, Mail, MapPin, Pencil, Phone, Plus, Save, ShieldCheck, Trash2, UserRound, Wallet, X } from "lucide-react";
import AccountVerificationPanel from "../../components/AccountVerificationPanel";
import { resolveMarketplaceMediaUrl } from "../../services/marketplace";
import "../../styles/customer-account.css";

const accountTabs = [{ id: "personal", label: "Thông tin cá nhân", hint: "Hồ sơ và liên hệ", icon: UserRound }, { id: "security", label: "Bảo mật", hint: "Mật khẩu đăng nhập", icon: ShieldCheck }, { id: "addresses", label: "Địa chỉ đã lưu", hint: "Địa chỉ giao hàng", icon: MapPin }] as const;
type AccountTab = typeof accountTabs[number]["id"];
const roleLabels: Record<string, string> = { CUSTOMER: "Thành viên", ADMIN: "Quản trị viên", MANAGER: "Quản lý", STAFF: "Nhân viên" };
function PasswordField({ label, value, onChange, autoComplete, disabled }: { label: string; value: string; onChange: (value: string) => void; autoComplete: string; disabled: boolean }) {
  const [visible, setVisible] = useState(false);
  return <label className="account-field"><span>{label}</span><span className="account-input-icon account-password"><LockKeyhole size={17} /><input aria-label={label} type={visible ? "text" : "password"} value={value} autoComplete={autoComplete} required disabled={disabled} onChange={event => onChange(event.target.value)} /><button type="button" disabled={disabled} aria-label={(visible ? "Ẩn " : "Hiện ") + label.toLowerCase()} aria-pressed={visible} onClick={() => setVisible(current => !current)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>;
}

const CustomerProfilePage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isBootstrapping, logout } = useAuth();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [activeTab, setActiveTab] = useState<AccountTab>("personal");
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  useEffect(() => setAvatarFailed(false), [profile?.avatarUrl]);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "" });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressDeleting, setAddressDeleting] = useState(false);
  const [error, setError] = useState("");
  const [addressError, setAddressError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [success, setSuccess] = useState("");
  const [addressSuccess, setAddressSuccess] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [addresses, setAddresses] = useState<UserAddressResponse[]>([]);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [addressForm, setAddressForm] = useState<UserAddressRequest>({
    addressType: "SHIPPING",
    street: "",
    city: "",
    postalCode: "",
    country: "",
    isDefault: false
  });

  useEffect(() => {
    if (!isBootstrapping && !isAuthenticated) {
      navigate("/auth", { replace: true });
    }
  }, [isAuthenticated, isBootstrapping, navigate]);

  useEffect(() => {
    let mounted = true;
    const loadProfile = async () => {
      if (isBootstrapping || !isAuthenticated) {
        return;
      }

      setLoading(true);
      setError("");
      try {
        const response = await authAPI.getProfile();
        if (!mounted) {
          return;
        }
        setProfile(response);
        setForm({
          firstName: response.firstName ?? "",
          lastName: response.lastName ?? "",
          email: response.email ?? "",
          phoneNumber: response.phoneNumber ?? ""
        });
      } catch (loadError) {
        if (mounted) {
          setError(loadError instanceof Error ? loadError.message : "Không thể tải hồ sơ lúc này.");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void loadProfile();
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, isBootstrapping, reloadVersion]);

  useEffect(() => {
    if (!profile) {
      return;
    }

    let mounted = true;
    const loadAddresses = async () => {
      setAddressesLoading(true);
      setAddressError("");
      try {
        const response = await userAPI.listAddresses(profile.userId);
        if (!mounted) {
          return;
        }
        setAddresses(response);
      } catch (loadError) {
        if (mounted) {
          setAddressError(loadError instanceof Error ? loadError.message : "Không thể tải địa chỉ.");
        }
      } finally {
        if (mounted) {
          setAddressesLoading(false);
        }
      }
    };

    void loadAddresses();
    return () => {
      mounted = false;
    };
  }, [profile?.userId]);

  const refreshAddresses = async () => {
    if (!profile) {
      return;
    }
    setAddressesLoading(true);
    setAddressError("");
    try {
      const response = await userAPI.listAddresses(profile.userId);
      setAddresses(response);
    } catch (loadError) {
      setAddressError(loadError instanceof Error ? loadError.message : "Không thể tải địa chỉ.");
    } finally {
      setAddressesLoading(false);
    }
  };

  const resetAddressForm = () => {
    setAddressFormOpen(false);
    setEditingAddressId(null);
    setAddressForm({
      addressType: "SHIPPING",
      street: "",
      city: "",
      postalCode: "",
      country: "",
      isDefault: false
    });
    setAddressError("");
    setAddressSuccess("");
  };

  const handleEditAddress = (address: UserAddressResponse) => {
    setAddressFormOpen(true);
    setEditingAddressId(address.id);
    setAddressForm({
      addressType: address.addressType ?? "SHIPPING",
      street: address.street ?? "",
      city: address.city ?? "",
      postalCode: address.postalCode ?? "",
      country: address.country ?? "",
      isDefault: Boolean(address.isDefault)
    });
    setAddressError("");
    setAddressSuccess("");
  };

  const handleAddressSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile || addressSaving) return;

    const street = addressForm.street.trim();
    const city = addressForm.city.trim();
    const postalCode = addressForm.postalCode.trim();
    const country = addressForm.country.trim();

    if (!street || !city || !postalCode || !country) {
      setAddressError("Vui lòng điền đầy đủ thông tin địa chỉ.");
      return;
    }

    setAddressSaving(true);
    setAddressError("");
    setAddressSuccess("");

    try {
      const payload: UserAddressRequest = {
        addressType: addressForm.addressType,
        street,
        city,
        postalCode,
        country,
        isDefault: Boolean(addressForm.isDefault)
      };

      if (editingAddressId) {
        await userAPI.updateAddress(profile.userId, editingAddressId, payload);

      } else {
        await userAPI.createAddress(profile.userId, payload);

      }
      const wasEditing = editingAddressId != null;
      resetAddressForm();
      await refreshAddresses();
      setAddressSuccess(wasEditing ? "Đã cập nhật địa chỉ." : "Đã lưu địa chỉ mới.");
    } catch (saveError) {
      setAddressError(saveError instanceof Error ? saveError.message : "Không thể lưu địa chỉ.");
    } finally {
      setAddressSaving(false);
    }
  };

  const handleAddressDelete = async (addressId: number) => {
    if (!profile) {
      setAddressError("Không tìm thấy hồ sơ người dùng.");
      return;
    }
    if (!window.confirm("Bạn có chắc chắn muốn xóa địa chỉ này không?")) {
      return;
    }

    setAddressDeleting(true);
    setAddressError("");
    setAddressSuccess("");
    try {
      await userAPI.deleteAddress(profile.userId, addressId);
      setAddressSuccess("Đã xóa địa chỉ.");
      if (editingAddressId === addressId) {
        resetAddressForm();
      }
      await refreshAddresses();
    } catch (deleteError) {
      setAddressError(deleteError instanceof Error ? deleteError.message : "Không thể xóa địa chỉ.");
    } finally {
      setAddressDeleting(false);
    }
  };

  const displayName = useMemo(() => {
    if (!profile) {
      return "Tài khoản";
    }
    return [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() || profile.username;
  }, [profile]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await authAPI.updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phoneNumber: form.phoneNumber.trim()
      });
      setProfile(response);
      setForm({ firstName: response.firstName ?? "", lastName: response.lastName ?? "", email: response.email ?? "", phoneNumber: response.phoneNumber ?? "" });
      setSuccess("Đã cập nhật hồ sơ.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể cập nhật hồ sơ.");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file?: File) => {
    if (!file || avatarUploading) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Chọn ảnh JPG, PNG hoặc WebP."); setSuccess(""); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Ảnh đại diện không được quá 5 MB."); setSuccess(""); return; }
    setAvatarUploading(true); setError(""); setSuccess("");
    try {
      const result = await authAPI.uploadAvatar(file);
      setProfile((current) => current ? { ...current, avatarUrl: result.avatarUrl } : current);
      setSuccess("Đã cập nhật ảnh đại diện.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Không thể tải ảnh đại diện.");
    } finally { setAvatarUploading(false); }
  };

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (passwordSaving) return;
    setPasswordSaving(true);
    setPasswordError("");
    setPasswordSuccess("");

    const currentPassword = passwordForm.currentPassword.trim();
    const newPassword = passwordForm.newPassword.trim();
    const confirmPassword = passwordForm.confirmPassword.trim();

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Vui lòng nhập đầy đủ thông tin mật khẩu.");
      setPasswordSaving(false);
      return;
    }

    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setPasswordError(newPassword.length < 8 ? "Mật khẩu mới cần ít nhất 6 ký tự." : "Mật khẩu xác nhận chưa khớp.");
      setPasswordSaving(false); return;
    }
    try {
      await authAPI.changePassword({
        currentPassword,
        newPassword,
        confirmPassword
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordSuccess("Đã đổi mật khẩu.");
    } catch (changeError) {
      setPasswordError(changeError instanceof Error ? changeError.message : "Không thể đổi mật khẩu.");
    } finally {
      setPasswordSaving(false);
    }
  };


  const cancelProfileChanges = () => {
    if (!profile) return;
    setForm({ firstName: profile.firstName ?? "", lastName: profile.lastName ?? "", email: profile.email ?? "", phoneNumber: profile.phoneNumber ?? "" });
    setError(""); setSuccess("");
  };
  const initials = displayName.split(/\s+/).filter(Boolean).slice(-2).map(part => part[0]).join("").toUpperCase();

  return <main className="account-page"><div className="account-shell">
    <header className="account-page-heading"><div><span className="account-eyebrow"><UserRound size={15} /> KHÔNG GIAN CÁ NHÂN</span><h1>Tài khoản của bạn</h1><p>Quản lý thông tin, bảo mật và những hành trình sắp tới.</p></div><Link to="/" className="account-home-link"><ArrowLeft size={16} />Về trang chủ</Link></header>
    <div className="account-layout">
      <aside className="account-sidebar">
        <section className="account-identity"><div className="account-cover"><span>MOTIONX MEMBER</span><span className="account-cover-mark">M</span></div>
          <label className={"account-avatar-control" + (avatarUploading ? " is-uploading" : "")}>
            {profile?.avatarUrl && !avatarFailed ? <img src={resolveMarketplaceMediaUrl(profile.avatarUrl)} alt={"Ảnh đại diện " + displayName} onError={() => setAvatarFailed(true)} /> : <span className="account-avatar-initials">{loading ? "M" : initials}</span>}
            <span className="account-avatar-camera">{avatarUploading ? <LoaderCircle size={16} className="account-spin" /> : <Camera size={16} />}</span>
            <input aria-label="Thay ảnh đại diện" type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarUploading || !profile} onChange={event => { void handleAvatarUpload(event.target.files?.[0]); event.target.value = ""; }} />
          </label>
          <div className="account-identity-copy"><h2>{loading ? "Đang tải hồ sơ..." : displayName}</h2><p>{profile?.email || "Thông tin cá nhân của bạn"}</p><div className="account-role-list">{(profile?.roles || []).map(role => <span key={role}>{roleLabels[role] || role}</span>)}</div><span className="account-photo-hint">{avatarUploading ? "Đang cập nhật ảnh..." : "Nhấn ảnh để thay đổi · Tối đa 5 MB"}</span></div>
          {profile && <div className="account-state-list"><div><span className={profile.active ? "account-state-dot is-active" : "account-state-dot"} />{profile.active ? "Đang hoạt động" : "Tạm khóa"}</div><div><ShieldCheck size={14} />{profile.verified ? "Đã xác minh" : "Chưa xác minh"}</div></div>}
        </section>
        <nav className="account-navigation" aria-label="Cài đặt tài khoản"><div role="tablist" aria-label="Các mục tài khoản">{accountTabs.map(({ id, label, hint, icon: Icon }, index) => <button key={id} id={"account-tab-" + id} type="button" role="tab" aria-selected={activeTab === id} aria-controls={"account-panel-" + id} tabIndex={activeTab === id ? 0 : -1} className={activeTab === id ? "is-active" : ""} onClick={() => setActiveTab(id)} onKeyDown={event => {
          const offset = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 0;
          if (!offset && event.key !== "Home" && event.key !== "End") return;
          event.preventDefault(); const target = event.key === "Home" ? accountTabs[0] : event.key === "End" ? accountTabs[accountTabs.length - 1] : accountTabs[(index + offset + accountTabs.length) % accountTabs.length];
          setActiveTab(target.id); document.getElementById("account-tab-" + target.id)?.focus();
        }}><Icon size={20} /><span><strong>{label}</strong><small>{hint}</small></span>{id === "addresses" && !addressesLoading ? <b className="account-address-count">{addresses.length}</b> : <ArrowUpRight size={14} className="account-nav-arrow" />}</button>)}</div></nav>
        <button type="button" className="account-logout" disabled={saving || passwordSaving || avatarUploading || addressSaving || addressDeleting} onClick={() => { void logout(); setProfile(null); }}><LogOut size={18} />Đăng xuất tài khoản</button>
      </aside>
      <div className="account-main">
        {(error || success) && <div role={error ? "alert" : "status"} className={"account-alert " + (error ? "is-error" : "is-success")}>{error ? <CircleAlert size={19} /> : <CheckCircle2 size={19} />}<span>{error || success}</span></div>}
        {loading || isBootstrapping ? <section className="account-card account-loading" role="status"><LoaderCircle size={28} className="account-spin" /><p>Đang chuẩn bị tài khoản của bạn...</p></section> : !profile ? <section className="account-card account-loading"><CircleAlert size={30} /><p>Chưa tải được thông tin tài khoản.</p><button type="button" className="account-button" onClick={() => setReloadVersion(value => value + 1)}>Tải lại hồ sơ</button></section> :
        <section className="account-card" role="tabpanel" id={"account-panel-" + activeTab} aria-labelledby={"account-tab-" + activeTab}>
          {activeTab === "personal" && <><div className="account-card-heading"><span className="account-section-icon"><UserRound size={22} /></span><div><h2>Thông tin cá nhân</h2><p>Thông tin chính xác giúp hai bên dễ dàng liên hệ khi mua bán xe.</p></div></div>
            <form className="account-form" onSubmit={handleSubmit}>
              <div className="account-field-grid"><label className="account-field"><span>Tên</span><input autoComplete="given-name" value={form.firstName} disabled={saving} onChange={event => setForm(current => ({ ...current, firstName: event.target.value }))} placeholder="Nhập tên của bạn" /></label><label className="account-field"><span>Họ</span><input autoComplete="family-name" value={form.lastName} disabled={saving} onChange={event => setForm(current => ({ ...current, lastName: event.target.value }))} placeholder="Nhập họ của bạn" /></label></div>
              <label className="account-field"><span>Email</span><span className="account-input-icon"><Mail size={18} /><input aria-label="Email" aria-describedby="account-email-help" type="email" autoComplete="email" required value={form.email} disabled={saving} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} /></span><small id="account-email-help">Email dùng để đăng nhập và nhận thông tin về tài khoản.</small></label>
              <label className="account-field"><span>Số điện thoại</span><span className="account-input-icon"><Phone size={18} /><input aria-label="Số điện thoại" aria-describedby="account-phone-help" type="tel" inputMode="tel" autoComplete="tel" value={form.phoneNumber} disabled={saving} onChange={event => setForm(current => ({ ...current, phoneNumber: event.target.value }))} placeholder="Ví dụ: 0912345678" /></span><small id="account-phone-help">Giúp người mua và người bán liên hệ về lịch hẹn.</small></label>
              <div className="account-form-footer"><span><CheckCircle2 size={16} />Thông tin được lưu trên tài khoản của bạn.</span><div className="account-form-actions"><button type="button" className="account-button account-button--secondary" disabled={saving} onClick={cancelProfileChanges}>Hủy thay đổi</button><button type="submit" className="account-button" disabled={saving}>{saving ? <LoaderCircle size={17} className="account-spin" /> : <Save size={17} />}{saving ? "Đang lưu..." : "Lưu thay đổi"}</button></div></div>
            </form>
          </>}
          {activeTab === "security" && <><div className="account-card-heading"><span className="account-section-icon"><ShieldCheck size={22} /></span><div><h2>Bảo mật tài khoản</h2><p>Cập nhật mật khẩu để bảo vệ tài khoản của bạn.</p></div></div>
            <div className="account-security-note"><KeyRound size={22} /><div><strong>Mật khẩu của riêng bạn</strong><p>Sử dụng mật khẩu khác với các tài khoản khác. Không chia sẻ mật khẩu cho bất kỳ ai.</p></div></div>
            {passwordError && <div role="alert" className="account-alert is-error"><CircleAlert size={19} /><span>{passwordError}</span></div>}{passwordSuccess && <div role="status" className="account-alert is-success"><CheckCircle2 size={19} /><span>{passwordSuccess}</span></div>}
            <form className="account-form" onSubmit={handlePasswordSubmit}><PasswordField label="Mật khẩu hiện tại" value={passwordForm.currentPassword} onChange={value => setPasswordForm(current => ({ ...current, currentPassword: value }))} autoComplete="current-password" disabled={passwordSaving} />
              <div className="account-field-grid"><PasswordField label="Mật khẩu mới" value={passwordForm.newPassword} onChange={value => setPasswordForm(current => ({ ...current, newPassword: value }))} autoComplete="new-password" disabled={passwordSaving} /><PasswordField label="Xác nhận mật khẩu mới" value={passwordForm.confirmPassword} onChange={value => setPasswordForm(current => ({ ...current, confirmPassword: value }))} autoComplete="new-password" disabled={passwordSaving} /></div><p className="account-form-hint">Mật khẩu mới cần tối thiểu 6 ký tự.</p>
              <div className="account-form-footer"><span><LockKeyhole size={16} />Chỉ bạn mới có thể đổi mật khẩu của mình.</span><button type="submit" className="account-button" disabled={passwordSaving}>{passwordSaving ? <LoaderCircle size={17} className="account-spin" /> : <ShieldCheck size={17} />}{passwordSaving ? "Đang đổi mật khẩu..." : "Đổi mật khẩu"}</button></div>
            </form>
          </>}
          {activeTab === "addresses" && <><div className="account-card-heading account-card-heading--actions"><span className="account-section-icon"><MapPin size={22} /></span><div><h2>Địa chỉ đã lưu</h2><p>Quản lý địa chỉ giao hàng và địa chỉ mặc định.</p></div>{!addressFormOpen && <button type="button" className="account-button" onClick={() => { resetAddressForm(); setAddressFormOpen(true); }}><Plus size={17} />Thêm địa chỉ</button>}</div>
            {addressError && <div role="alert" className="account-alert is-error"><CircleAlert size={19} /><span>{addressError}</span></div>}{addressSuccess && <div role="status" className="account-alert is-success"><CheckCircle2 size={19} /><span>{addressSuccess}</span></div>}
            {addressFormOpen && <form className="account-form account-address-form" onSubmit={handleAddressSubmit}><div className="account-address-form-heading"><h3>{editingAddressId ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới"}</h3><button type="button" aria-label="Đóng biểu mẫu địa chỉ" className="account-icon-button" disabled={addressSaving} onClick={resetAddressForm}><X size={18} /></button></div>
              <div className="account-field-grid"><label className="account-field"><span>Loại địa chỉ</span><select value={addressForm.addressType ?? "SHIPPING"} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, addressType: event.target.value }))}><option value="SHIPPING">Giao hàng</option><option value="BILLING">Hóa đơn</option></select></label><label className="account-field"><span>Thành phố</span><input required autoComplete="address-level2" value={addressForm.city} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, city: event.target.value }))} placeholder="TP. Hồ Chí Minh" /></label></div>
              <label className="account-field"><span>Số nhà, tên đường</span><input required autoComplete="street-address" value={addressForm.street} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, street: event.target.value }))} placeholder="Nhập địa chỉ cụ thể" /></label>
              <div className="account-field-grid"><label className="account-field"><span>Mã bưu điện</span><input required autoComplete="postal-code" value={addressForm.postalCode} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, postalCode: event.target.value }))} placeholder="Ví dụ: 700000" /></label><label className="account-field"><span>Quốc gia</span><input required autoComplete="country-name" value={addressForm.country} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, country: event.target.value }))} placeholder="Việt Nam" /></label></div>
              <label className="account-checkbox"><input type="checkbox" checked={Boolean(addressForm.isDefault)} disabled={addressSaving} onChange={event => setAddressForm(current => ({ ...current, isDefault: event.target.checked }))} /><span>Đặt làm địa chỉ mặc định</span></label>
              <div className="account-form-actions"><button type="button" className="account-button account-button--secondary" disabled={addressSaving} onClick={resetAddressForm}>Hủy</button><button type="submit" className="account-button" disabled={addressSaving}>{addressSaving ? <LoaderCircle size={17} className="account-spin" /> : <Save size={17} />}{addressSaving ? "Đang lưu..." : editingAddressId ? "Cập nhật địa chỉ" : "Lưu địa chỉ mới"}</button></div>
            </form>}
            {addressesLoading ? <div className="account-empty" role="status"><LoaderCircle size={24} className="account-spin" /><p>Đang tải địa chỉ...</p></div> : addresses.length === 0 ? <div className="account-empty"><MapPin size={35} strokeWidth={1.5} /><h3>Bạn chưa lưu địa chỉ nào</h3><p>Thêm địa chỉ để thuận tiện khi nhận xe và thanh toán.</p>{!addressFormOpen && <button type="button" className="account-button account-button--secondary" onClick={() => { resetAddressForm(); setAddressFormOpen(true); }}><Plus size={17} />Thêm địa chỉ đầu tiên</button>}</div> : <div className="account-address-list">{addresses.map(address => <article className="account-address" key={address.id}><span className="account-address-icon"><Home size={21} /></span><div className="account-address-copy"><div className="account-address-title"><h3>{address.addressType === "BILLING" ? "Địa chỉ hóa đơn" : "Địa chỉ giao hàng"}</h3>{address.isDefault && <span><Check size={12} />Mặc định</span>}</div><p>{address.street}, {address.city}</p><small>{address.postalCode} · {address.country}</small><div className="account-address-actions"><button type="button" disabled={addressSaving || addressDeleting} onClick={() => handleEditAddress(address)}><Pencil size={14} />Chỉnh sửa</button><button type="button" disabled={addressDeleting || addressSaving} onClick={() => void handleAddressDelete(address.id)}><Trash2 size={14} />Xóa</button></div></div></article>)}</div>}
          </>}
        </section>}
        {profile && <AccountVerificationPanel profile={profile} onVerified={setProfile} />}
        <section className="account-shortcuts" aria-label="Lối tắt của bạn">{[{ label: "Tin của tôi", hint: "Quản lý xe đang bán", path: "/my-listings", icon: Home }, { label: "Lịch xem xe", hint: "Lịch hẹn và địa điểm", path: "/appointments", icon: CalendarDays }, { label: "Giao dịch", hint: "Thanh toán và bàn giao", path: "/deals", icon: Wallet }].map(({ label, hint, path, icon: Icon }) => <Link key={path} to={path}><span className="account-shortcut-icon"><Icon size={20} /></span><span><strong>{label}</strong><small>{hint}</small></span><ArrowUpRight size={15} /></Link>)}</section>
      </div>
    </div>
  </div></main>;
};
export default CustomerProfilePage;
