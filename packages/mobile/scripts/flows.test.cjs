// Exercise native screen handlers with the same React version used by Expo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
global.__DEV__ = true;
process.env.EXPO_PUBLIC_WEB_URL = 'http://127.0.0.1:5173';
const src = path.resolve(__dirname, '../src');
const calls = [];
let handle;
const api = { request: async (url, token, options = {}) => { calls.push({ url, token, ...options }); return handle(url, token, options); }, mediaUrl: value => value, priceText: value => `${value} VND`, webOrigin: 'http://localhost:5173', uploadForm: item => ({ file: item.uri }), ApiError: class extends Error {} };
let storedToken = null;
const native = Object.fromEntries(['ActivityIndicator','Pressable','RefreshControl','ScrollView','Text','TextInput','View','Image','ImageBackground','Modal','Switch','KeyboardAvoidingView'].map(name => [name, name]));
const openedUrls = [];
let lastAlert;
Object.assign(native, { StyleSheet: { create: value => value, absoluteFill: { position: 'absolute', inset: 0 } }, useWindowDimensions: () => ({ width: 390, height: 844 }), AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'android' }, BackHandler: { addEventListener: () => ({ remove() {} }) }, Keyboard: { addListener: () => ({ remove() {} }) }, Alert: { alert(...args) { lastAlert = args; } }, Share: { share: async () => ({ action: 'sharedAction' }) }, Linking: { openURL: async url => { openedUrls.push(url); } } });
const originalLoad = Module._load;
class TestFile extends Blob { constructor(uri) { super([new Uint8Array([255,216,255,224,0,16])], { type: 'image/jpeg' }); this.uri = uri; this.name = uri.split('/').at(-1); this.exists = true; } async bytes() { return new Uint8Array(await this.arrayBuffer()); } }
Module._load = function (name, parent, main) {
  if (name === 'react-native') return native;
  if (name === 'react-native-webview') return { WebView: 'WebView' };
  if (name === '@expo/vector-icons/Ionicons') return props => React.createElement('Icon', props);
  if (name === 'expo-linear-gradient') return { LinearGradient: 'LinearGradient' };
  if (name === 'expo-video') return { VideoView: 'VideoView', useVideoPlayer: () => ({}) };
  if (name === 'expo/fetch') return { fetch: (...args) => globalThis.fetch(...args) };
  if (name === 'expo-file-system') return { File: TestFile };
  if (name === 'expo-image-manipulator') return { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate: () => ({ renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file:///prepared.jpg', width: 1200, height: 800 }), release() {} }), release() {} }) } };
  if (name === 'expo-constants') return { __esModule: true, default: { expoConfig: { hostUri: 'localhost:8082' } } };
  if (name === 'expo-secure-store') return { getItemAsync: async () => storedToken, setItemAsync: async (_, value) => { storedToken = value; }, deleteItemAsync: async () => { storedToken = null; } };
  if (name === 'expo-image-picker') return { launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///bike.jpg', fileName: 'bike.jpg', mimeType: 'image/jpeg', type: 'image', fileSize: 1000 }] }) };
  if (name.startsWith('expo-')) return {};
  if (name === './api' && parent?.filename.startsWith(src)) return api;
  return originalLoad.apply(this, arguments);
};
require.extensions['.tsx'] = require.extensions['.ts'] = (module, filename) => { const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText; module._compile(code, filename); };
const { Action, Input, Choices } = require('../src/ui');
const Sell = require('../src/SellScreen').default;
const Mine = require('../src/MyListingsScreen').default;
const MediaPreview = require('../src/MediaPreview').default;
const StaffHome = require('../src/StaffHomeScreen').default;
const StaffOperations = require('../src/StaffOperationsScreen').default;
const StaffSupport = require('../src/StaffSupportScreen').default;
const AdminAccounts = require('../src/AdminAccountsScreen').default;
const AdminCatalog = require('../src/AdminCatalogScreen').default;
const Comparison = require('../src/ComparisonScreen').default;
const Chatbot = require('../src/ChatbotScreen').default;
const Viewings = require('../src/ViewingsScreen').default;
const ViewingMeetingSuggestions = require('../src/ViewingMeetingSuggestions').default;
const BackButton = require('../src/BackButton').default;
const NativeApp = require('../src/NativeApp').default;
const AuthScreen = require('../src/AuthScreen').default;
const AccountScreen = require('../src/AccountScreen').default;
const Navigation = require('../Navigation').default;
const Home = require('../src/HomeScreen').default;
const { readMarketplaceFilters, writeMarketplaceFilters, filterMarketplaceListings } = require('../../shared-code/src/utils/marketplaceListingFilters');
const { InboxScreen, ConversationScreen, mergeMessages } = require('../src/MessagesScreen');
const Exchanges = require('../src/ExchangesScreen').default;
const { metricAdvantage, recommendFromFacts } = require('../src/comparisonInsights');
const actualApi = require('../src/api');
const { ComparisonTable, RecommendationCard, VehiclePhoto } = require('../src/ComparisonPresentation');
const Notifications = require('../src/NotificationsScreen').default;
const Support = require('../src/SupportScreen').default;
const Deals = require('../src/DealsScreen').default;
const TradeDetail = require('../src/TradeDetailScreen').default;
const SellerProfile = require('../src/SellerProfileScreen').default;
const MyReports = require('../src/MyReportsScreen').default;
const listing = { publicId: 'one', title: 'Xe A', sellerId: 2, sellerName: 'Seller', price: 30000000, categoryId: 7, province: 'HCM', description: 'Xe test', condition: 'USED' };
const pause = () => new Promise(resolve => setImmediate(resolve));
async function flush() { for (let i = 0; i < 6; i++) await pause(); }
async function render(Component, props) { let tree; await act(async () => { tree = create(React.createElement(Component, props)); await flush(); }); return tree; }
async function action(tree, title) { await act(async () => { tree.root.findAllByType(Action).find(node => node.props.title === title).props.onPress(); await flush(); }); }
async function input(tree, label, value) { await act(async () => { tree.root.findAllByType(Input).find(node => node.props.label === label).props.onChangeText(value); await flush(); }); }
async function dispose(tree) { await act(async () => tree.unmount()); }
async function test(title, body) { calls.length = 0; await body(); console.log(`PASS ${title}`); }
const text = node => typeof node === 'string' ? node : node.children?.map(text).join('') || '';
async function press(tree, label) { await act(async () => { const nodes = tree.root.findAllByType('Pressable'); const target = nodes.find(node => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === label) || nodes.find(node => node.props.accessibilityLabel === label || text(node).replace(/[⌂♡＋✉☰]/g, '') === label); assert.ok(target, `Button ${label} exists`); target.props.onPress(); await flush(); }); }
async function nativeInput(tree, label, value) { await act(async () => { const field = tree.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === label); assert.ok(field, `Input ${label} exists`); field.props.onChangeText(value); await flush(); }); }

(async () => {
  await test('comparison budgets and needs never cross signed-in account boundaries', async () => {
    const previousStorage = global.sessionStorage;
    const data = new Map();
    global.sessionStorage = { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value) };
    try {
      const { saveComparisonSession, readComparisonSession } = require('../../web/src/services/comparisonSession');
      const session = { budget: '30000000', needs: 'Đi làm', priority: 'BALANCED', analysis: null, scrollTop: 120 };
      saveComparisonSession('isolation-vehicle', session, 'account-a');
      assert.equal(readComparisonSession('isolation-vehicle', 'account-a').needs, 'Đi làm');
      assert.equal(readComparisonSession('isolation-vehicle', 'account-b'), null);
      assert.equal(readComparisonSession('isolation-vehicle'), null);
      saveComparisonSession('isolation-vehicle', { ...session, budget: '90000000' }, 'account-b');
      assert.equal(readComparisonSession('isolation-vehicle', 'account-a').budget, '30000000');
      assert.equal(readComparisonSession('isolation-vehicle', 'account-b').budget, '90000000');
    } finally { global.sessionStorage = previousStorage; }
  });
  await test('comparison selection persists and restores without overwriting newer choices', async () => {
    const Saved = require('../src/SavedComparison').default;
    let restored;
    handle = async (url, token, options = {}) => options.body ? {} : url.endsWith('/comparison') ? ['one'] : listing;
    const props = { token: 'comparison-test', selected: [listing], onSelect(items) { restored = items; } };
    const tree = await render(Saved, props);
    await action(tree, 'Lưu danh sách vào tài khoản');
    assert.deepEqual(calls.find(call => call.body).body, { ids: ['one'] });
    await action(tree, 'Mở danh sách đã lưu');
    assert.deepEqual(restored.map(item => item.publicId), ['one']);
    let resolve;
    restored = undefined;
    handle = async url => url.endsWith('/comparison') ? new Promise(done => { resolve = done; }) : listing;
    await action(tree, 'Mở danh sách đã lưu');
    await act(async () => { tree.update(React.createElement(Saved, { ...props, selected: [{ ...listing, publicId: 'two' }] })); await flush(); });
    await act(async () => { resolve(['one']); await flush(); });
    assert.equal(restored, undefined);
    await dispose(tree);
  });
  await test('catalog tab changes discard late responses and filters support Vietnamese names', async () => {
    const { filterVehicleCatalog } = require('../../shared-code/src/utils/vehicleCatalog');
    const catalog = [{ id: 1, name: 'Ô tô điện', slug: 'oto-dien', active: true, brand_id: 4, category_id: 9 },
      { id: 2, name: 'Xe tải', slug: 'xe-tai', active: false, brand_id: 5, category_id: 9 }];
    assert.deepEqual(filterVehicleCatalog(catalog, 'o to', 'active').map(row => row.id), [1]);
    assert.deepEqual(filterVehicleCatalog(catalog, '', '', '5', '9').map(row => row.id), [2]);
    let oldResolve;
    let first = true;
    handle = async url => {
      if (url.endsWith('/categories') && first) { first = false; return new Promise(resolve => { oldResolve = resolve; }); }
      return url.endsWith('/brands') ? [{ id: 4, name: 'Brand latest', slug: 'brand', active: true }] : [];
    };
    const tree = await render(AdminCatalog, { token: 'catalog-test' });
    await act(async () => { tree.root.findAllByType(Choices).find(node => !node.props.label).props.onChange('brands'); await flush(); });
    await act(async () => { oldResolve([{ id: 99, name: 'Stale category', slug: 'stale', active: true }]); await flush(); });
    assert.equal(tree.root.findAllByType(Action).some(node => node.props.title === 'Sửa Stale category'), false);
    assert.ok(tree.root.findAllByType(Action).some(node => node.props.title === 'Sửa Brand latest'));
    await dispose(tree);
  });
  await test('recent vehicles require confirmation and clear only the signed-in history', async () => {
    const Recent = require('../src/RecentViews').default;
    handle = async (url, token, options = {}) => options.method === 'DELETE' ? {} : [listing];
    let opened;
    const tree = await render(Recent, { token: 'recent-test', onDetail(id) { opened = id; } });
    await action(tree, listing.title);
    assert.equal(opened, listing.publicId);
    await action(tree, 'Xóa lịch sử xe đã xem');
    assert.equal(calls.some(call => call.method === 'DELETE'), false);
    await act(async () => { lastAlert[2].find(button => button.text === 'Xóa lịch sử').onPress(); await flush(); });
    assert.ok(calls.some(call => call.url === '/marketplace/discovery/recent' && call.method === 'DELETE'));
    assert.equal(tree.root.findAllByType(Action).some(node => node.props.title === listing.title), false);
    await dispose(tree);
  });
  await test('saved catalog filters round-trip province category brand and price', async () => {
    const { savedSearchFilters, savedSearchLink } = require('../../shared-code/src/utils/marketplaceSavedSearch');
    const filters = readMarketplaceFilters('?category=xe-tai&province=TP.HCM&brand=3&minPrice=10&sort=priceAsc');
    const stored = savedSearchFilters(filters, 9, 'Ho Chi Minh');
    assert.equal(stored.province, 'Ho Chi Minh');
    const reopened = readMarketplaceFilters(savedSearchLink({ filters: stored }, [{ id: 9, slug: 'xe-thuong-mai' }]).split('?')[1]);
    assert.deepEqual(reopened, filters);
    const Saved = require('../src/SavedSearches').default;
    let searches = [];
    handle = async (url, token, options = {}) => {
      if (options.body) { searches = [{ id: 1, name: options.body.name, filters: options.body.filters }]; return {}; }
      if (options.method === 'DELETE') { searches = []; return {}; }
      return searches;
    };
    let opened;
    const tree = await render(Saved, { token: 'saved-test', filters, categories: [{ id: 9, slug: 'xe-thuong-mai' }],
      provinces: [{ value: 'ho chi minh', label: 'Ho Chi Minh' }], onOpen(path) { opened = path; } });
    await input(tree, 'Tên bộ lọc', '  Xe gia đình  ');
    await action(tree, 'Lưu bộ lọc hiện tại');
    assert.equal(calls.find(call => call.body).body.name, 'Xe gia đình');
    await action(tree, 'Xe gia đình');
    assert.equal(readMarketplaceFilters(opened.split('?')[1]).brandId, '3');
    await action(tree, 'Xóa bộ lọc Xe gia đình');
    assert.equal(searches.length, 0);
    await dispose(tree);
  });
  await test('catalog links restore brand and price filters and support Vietnamese aliases', async () => {
    const search = '?q=Honda+xe&province=TP.HCM&brand=3&maxPrice=45000000&sort=priceAsc';
    const filters = readMarketplaceFilters(search);
    assert.equal(filters.province, 'ho chi minh');
    assert.equal(writeMarketplaceFilters('?ref=menu&brand=9', filters).get('ref'), 'menu');
    assert.equal(writeMarketplaceFilters(search, filters).get('brand'), '3');
    const fixtures = [
      { ...listing, title: 'Xe Honda cao', publicId: 'high', brandId: 3, province: 'Sài Gòn', price: 42000000 },
      { ...listing, title: 'Xe Honda rẻ', publicId: 'low', brandId: 3, province: 'Hồ Chí Minh', price: 28000000 },
      { ...listing, title: 'Xe Honda quá ngân sách', publicId: 'outside', brandId: 3, province: 'HCM', price: 49000000 },
      { ...listing, title: 'Xe Yamaha', publicId: 'other', brandId: 7, province: 'HCM', price: 22000000 },
    ];
    assert.deepEqual(filterMarketplaceListings(fixtures, [], filters).map(row => row.publicId), ['low', 'high']);
    assert.deepEqual(fixtures.map(row => row.publicId), ['high', 'low', 'outside', 'other']);
    const view = await render(Home, { initialSearch: search, listings: fixtures, categories: [], favorites: new Set(),
      comparison: [], brands: [{ id: 3, name: 'Honda' }], onRefresh() {}, onFavorite() {}, onCompare() {}, onDetail() {}, onOpen() {}, onMenu() {} });
    const names = view.root.findAllByType('Text').map(text);
    assert.ok(names.indexOf('Xe Honda rẻ') < names.indexOf('Xe Honda cao'));
    assert.equal(names.includes('Xe Honda quá ngân sách'), false);
    await input(view, 'Giá từ (₫)', '60000000');
    await press(view, 'Áp dụng bộ lọc xe');
    assert.ok(view.root.findAllByType('Text').some(node => text(node) === 'Nhập khoảng giá hợp lệ theo đồng Việt Nam.'));
    await dispose(view);
  });

  await test('home shortcuts open native comparison, chatbot, and resume login destination', async () => {
    handle = async url => url === '/marketplace/categories' ? [] : url === '/marketplace/listings' ? [listing] : url === '/auth/login/enhanced' ? { token: 'test-token' } : url === '/auth/profile' ? { userId: 1, username: 'test', roles: [] } : [];
    const tree = await render(NativeApp, {});
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Trang chủ'));
    await press(tree, 'Mở menu'); await press(tree, 'So sánh xe'); assert.equal(tree.root.findAllByType(Comparison).length, 1);
    assert.equal(tree.root.findAllByType(BackButton).length, 1);
    await press(tree, 'Quay lại'); assert.equal(tree.root.findAllByType(Comparison).length, 0);
    await press(tree, 'Trang chủ'); await press(tree, 'Trợ lý AI'); assert.equal(tree.root.findAllByType(Chatbot).length, 1);
    await press(tree, 'Trang chủ'); await press(tree, 'Lịch xem xe');
    const fields = tree.root.findAllByType('TextInput');
    await act(async () => { fields[0].props.onChangeText('test'); fields[1].props.onChangeText('secret'); });
    await press(tree, 'Đăng nhập'); assert.equal(tree.root.findAllByType(Viewings).length, 1);
    await dispose(tree);
  });
  await test('registration validates confirmation, keeps failed input, opens the account dashboard and saves profile changes', async () => {
    storedToken = null;
    let account = { userId: 71, username: 'minhanh', firstName: 'Minh Anh', lastName: 'Nguyễn', email: 'anh@example.test', roles: ['CUSTOMER'], phoneNumber: '' };
    let failRegistration = true;
    handle = async (url, _, options) => {
      if (url === '/auth/register') { if (failRegistration) throw new Error('Email đã tồn tại'); return { token: 'new-account-token' }; }
      if (url === '/auth/profile' && options.method === 'PUT') { account = { ...account, ...options.body }; return account; }
      if (url === '/auth/profile') return account;
      return [];
    };
    const tree = await render(NativeApp, {});
    await press(tree, 'Mở menu'); await press(tree, 'Hồ sơ');
    assert.equal(tree.root.findAllByType(AuthScreen).length, 1);
    await press(tree, 'Đăng ký');
    await nativeInput(tree, 'Tên đăng nhập', ' minhanh ');
    await nativeInput(tree, 'Email', 'anh@example.test');
    await nativeInput(tree, 'Họ (không bắt buộc)', 'Nguyễn');
    await nativeInput(tree, 'Tên (không bắt buộc)', 'Minh Anh');
    await nativeInput(tree, 'Mật khẩu', 'correct-password');
    await nativeInput(tree, 'Nhập lại mật khẩu', 'mismatch');
    await press(tree, 'Tạo tài khoản');
    assert.equal(calls.some(call => call.url === '/auth/register'), false);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Mật khẩu nhập lại chưa khớp.'));
    await press(tree, 'Hiện mật khẩu');
    assert.equal(tree.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === 'Mật khẩu').props.secureTextEntry, false);
    await nativeInput(tree, 'Nhập lại mật khẩu', 'correct-password');
    await press(tree, 'Tạo tài khoản');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Email đã tồn tại'));
    assert.equal(tree.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === 'Tên đăng nhập').props.value, ' minhanh ');
    failRegistration = false;
    await press(tree, 'Tạo tài khoản');
    assert.equal(storedToken, 'new-account-token');
    assert.equal(calls.some(call => call.url === '/auth/login/enhanced'), false);
    assert.equal(calls.find(call => call.url === '/auth/register').body.username, 'minhanh');
    assert.equal(tree.root.findAllByType(AccountScreen).length, 1);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Nguyễn Minh Anh'));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Tạo tài khoản thành công.')));
    await press(tree, 'Chỉnh sửa hồ sơ');
    await input(tree, 'Tên', 'Minh'); await input(tree, 'Số điện thoại', '0901234567');
    await action(tree, 'Lưu hồ sơ');
    assert.deepEqual(calls.find(call => call.url === '/auth/profile' && call.method === 'PUT').body, { firstName: 'Minh', lastName: 'Nguyễn', phoneNumber: '0901234567' });
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Nguyễn Minh'));
    await press(tree, 'Lịch xem xe'); assert.equal(tree.root.findAllByType(Viewings).length, 1);
    await press(tree, 'Quay lại'); assert.equal(tree.root.findAllByType(AccountScreen).length, 1);
    await press(tree, 'Đăng xuất'); assert.equal(storedToken, null);
    assert.equal(tree.root.findAllByType(AccountScreen).length, 0);
    await dispose(tree);
  });
  await test('login shows errors without losing input and submits only once while waiting', async () => {
    storedToken = null;
    let fail = true; let finish;
    handle = async url => {
      if (url === '/auth/login/enhanced') { if (fail) throw new Error('Thông tin đăng nhập chưa đúng'); return new Promise(resolve => { finish = resolve; }); }
      if (url === '/auth/profile') return { userId: 72, username: 'returning', email: 'returning@example.test', roles: ['CUSTOMER'] };
      return [];
    };
    const tree = await render(NativeApp, {});
    await press(tree, 'Mở menu'); await press(tree, 'Hồ sơ');
    await nativeInput(tree, 'Tên đăng nhập hoặc email', ' returning ');
    await nativeInput(tree, 'Mật khẩu', 'correct-password');
    await press(tree, 'Đăng nhập');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Thông tin đăng nhập chưa đúng'));
    assert.equal(tree.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === 'Mật khẩu').props.value, 'correct-password');
    fail = false;
    await act(async () => { const button = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'Đăng nhập'); button.props.onPress(); button.props.onPress(); await flush(); });
    assert.equal(calls.filter(call => call.url === '/auth/login/enhanced').length, 2);
    assert.ok(tree.root.findAllByType('Pressable').find(node => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'Đăng nhập').props.disabled);
    await act(async () => { finish({ token: 'returning-token' }); await flush(); });
    assert.equal(tree.root.findAllByType(AccountScreen).length, 1);
    await press(tree, 'Đăng xuất'); await dispose(tree);
  });
  await test('comparison sends criteria to AI and distinguishes AI results from factual fallback', async () => {
    let aiUsed = true;
    handle = async url => url.includes('/analyze') ? { aiUsed, statusMessage: 'Compared', recommendedPublicId: 'one', recommendationReasons: [], assessments: [], caveats: [] } : { listings: [listing, { ...listing, publicId: 'two' }], differences: [] };
    const tree = await render(Comparison, { token: null, selected: [listing, { ...listing, publicId: 'two' }], onSelect() {}, onDetail() {} });
    assert.ok(calls.some(call => call.url.includes('ids=one%2Ctwo')));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'So sánh xe tích hợp AI'));
    await input(tree, 'Ngân sách (VND, không bắt buộc)', '40000000'); await input(tree, 'Nhu cầu sử dụng', 'Đi làm');
    await action(tree, 'Phân tích bằng AI');
    const call = calls.find(call => call.url.endsWith('/analyze')); assert.equal(call.body.budget, 40000000); assert.deepEqual(call.body.listingIds, ['one','two']);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'AI đã phân tích các xe của bạn'));
    assert.equal(tree.root.findByType(RecommendationCard).props.aiUsed, true);
    aiUsed = false; await action(tree, 'Phân tích lại bằng AI');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'AI tạm thời chưa sẵn sàng'));
    assert.equal(tree.root.findAllByType('Text').some(node => text(node) === 'AI đã phân tích các xe của bạn'), false);
    assert.equal(tree.root.findByType(RecommendationCard).props.aiUsed, false);
    await dispose(tree);
  });
  await test('embedded session seeds once, respects logout, and never seeds external payment pages', async () => {
    const tree = await render(Navigation, { initialPath: '/profile', sessionToken: 'test-token' });
    const view = tree.root.findByType('WebView');
    const values = new Map(); const sessionStorage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
    const vm = require('node:vm'); const context = { location: { origin: new URL(view.props.source.uri).origin }, sessionStorage };
    vm.runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, context); assert.equal(values.get('motionx.tab-auth.v1'), 'test-token');
    values.delete('motionx.tab-auth.v1'); vm.runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, context); assert.equal(values.has('motionx.tab-auth.v1'), false);
    values.clear(); vm.runInNewContext(view.props.injectedJavaScriptBeforeContentLoaded, { ...context, location: { origin: 'https://payment.example' } }); assert.equal(values.size, 0);
    await dispose(tree);
  });
  await test('listing upload retry keeps the saved draft and publishes only after upload succeeds', async () => {
    let uploadAttempts = 0; let done = false;
    handle = async (url, _, options) => {
      if (url.endsWith('/categories')) return [{ id: 7, name: 'Xe điện' }];
      if (url.endsWith('/brands') || url.endsWith('/models')) return [];
      if (url.endsWith('/images')) { if (++uploadAttempts === 1) throw new Error('Upload failed'); return {}; }
      if (url.endsWith('/publish')) return listing;
      return { ...listing, publicId: 'draft' };
    };
    const tree = await render(Sell, { token: 'test-token', onDone: () => { done = true; } });
    await action(tree, 'Chọn ảnh / video'); await press(tree, 'Xe điện');
    await input(tree, 'Tiêu đề *', 'Xe test'); await input(tree, 'Giá bán (VND) *', '30000000'); await input(tree, 'Tỉnh / Thành phố *', 'HCM'); await input(tree, 'Mô tả *', 'Xe test đầy đủ');
    await act(async () => { tree.root.findAllByType('Switch')[1].props.onValueChange(true); });
    await action(tree, 'Gửi tin kiểm duyệt'); assert.equal(done, false); assert.equal(calls.filter(call => call.url === '/marketplace/listings').length, 1);
    await action(tree, 'Gửi tin kiểm duyệt'); assert.equal(done, true); assert.equal(calls.filter(call => call.url === '/marketplace/listings').length, 1); assert.equal(calls.filter(call => call.url.endsWith('/publish')).length, 1);
    await dispose(tree);
  });
  await test('chatbot sends conversation context and opens a recommended native listing', async () => {
    handle = async () => ({ answer: 'Xe phù hợp', recommendations: [{ name: 'Xe A', detailUrl: '/listing/one', slug: 'one', price: 30000000 }] });
    let messages = []; let opened;
    function Host() { const [items, setItems] = React.useState([]); return React.createElement(Chatbot, { token: null, chatId: 'chat-test', listingId: 'one', messages: items, onMessages: values => { messages = values; setItems(values); }, onOpen: path => { opened = path; } }); }
    const tree = await render(Host, {});
    await act(async () => { tree.root.findByProps({ accessibilityLabel: 'Câu hỏi của bạn' }).props.onChangeText('Tư vấn xe'); });
    await press(tree, 'Gửi câu hỏi');
    assert.equal(calls[0].body.currentVehicleId, 'one'); assert.equal(calls[0].body.chatId, 'chat-test'); assert.equal(messages.at(-1).text, 'Xe phù hợp');
    await press(tree, 'Xem chi tiết'); assert.equal(opened, '/listing/one'); await dispose(tree);
  });
  await test('chatbot form validates budget and sends mixed million to billion range', async () => {
    handle = async () => ({ answer: 'Có xe phù hợp', recommendations: [] });
    let messages = [];
    function Host() { const [items, setItems] = React.useState([]); return React.createElement(Chatbot, { token: null, chatId: 'chat-form', messages: items, onMessages: values => { messages = values; setItems(values); }, onOpen() {} }); }
    const tree = await render(Host, {});
    await press(tree, 'Điền nhu cầu tư vấn');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Tư vấn theo nhu cầu'));
    await press(tree, 'Nhận tư vấn phù hợp');
    assert.equal(calls.length, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Nhập mức tối đa')));
    await act(async () => {
      tree.root.findByProps({ accessibilityLabel: 'Ngân sách từ' }).props.onChangeText('500');
      tree.root.findByProps({ accessibilityLabel: 'Ngân sách tối đa' }).props.onChangeText('1');
    });
    await press(tree, 'Nhận tư vấn phù hợp');
    assert.equal(calls.length, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Ngân sách tối đa phải lớn hơn')));
    await press(tree, 'Đơn vị ngân sách tối đa: triệu');
    await press(tree, 'Nhận tư vấn phù hợp');
    assert.equal(calls.length, 1);
    assert.ok(calls[0].body.message.includes('từ 500 triệu đến 1 tỷ'));
    assert.ok(messages[0].displayText.includes('500 triệu đến 1 tỷ'));
    assert.equal(messages.at(-1).text, 'Có xe phù hợp');
    await dispose(tree);
  });
  await test('mobile chatbot loads conversation created on web and can start a new one', async () => {
    handle = async url => url === '/chatbot/conversations'
      ? [{ chatId: 'web-chat', preview: 'Web asked', updatedAt: '2026-12-05T09:00:00Z' }]
      : url === '/chatbot/conversations/web-chat'
        ? [{ role: 'user', text: 'Web asked' }, { role: 'assistant', text: 'Web answer', recommendations: [] }]
        : [];
    let selected = ''; let shown = [];
    function Host() {
      const [id, setId] = React.useState('mobile-chat');
      const [items, setItems] = React.useState([]);
      return React.createElement(Chatbot, { token: 'test-token', chatId: id,
        onChatId: value => { selected = value; setId(value); },
        messages: items, onMessages: values => { shown = values; setItems(values); }, onOpen() {} });
    }
    const tree = await render(Host, {});
    assert.equal(selected, 'web-chat');
    assert.deepEqual(shown.map(item => item.text), ['Web asked', 'Web answer']);
    await press(tree, 'Lịch sử AI');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Web asked')));
    await press(tree, 'Cuộc trò chuyện mới');
    assert.ok(selected.startsWith('mobile-'));
    assert.deepEqual(shown, []);
    await dispose(tree);
  });
  await test('viewing cards open matching details, show vehicle images and retain a fallback when images fail', async () => {
    const detail = { publicId: 'viewing-photo', listingPublicId: 'one', listingTitle: 'Xe A', listingImageUrl: '/uploads/viewing-a.jpg', listingPrice: 30000000, listingProvince: 'TP. Hồ Chí Minh', myRole: 'BUYER', status: 'CONFIRMED', durationMinutes: 60, buyerId: 1, sellerId: 2, buyerName: 'Buyer', sellerName: 'Seller', availability: [], locations: [], revision: 1, proposals: [], startsAt: '2027-01-02T02:00:00Z', endsAt: '2027-01-02T03:00:00Z' };
    handle = async url => url === '/marketplace/viewing-requests' ? [detail] : url === '/marketplace/listings' ? [] : detail;
    let opened;
    const tree = await render(Viewings, { token: 'test', userId: 1, onChat() {}, onDetail(id) { opened = id; } });
    assert.equal(tree.root.findByType('Image').props.source.uri, '/uploads/viewing-a.jpg');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('09:00')));
    await action(tree, 'Xem lịch');
    assert.ok(calls.some(call => call.url === '/marketplace/viewing-requests/viewing-photo'));
    assert.equal(tree.root.findByType('Image').props.source.uri, '/uploads/viewing-a.jpg');
    await action(tree, 'Xem tin xe'); assert.equal(opened, 'one');
    await act(async () => { tree.root.findByType('Image').props.onError(); await flush(); });
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Chưa có ảnh xe'));
    await action(tree, 'Quay lại danh sách lịch');
    assert.ok(tree.root.findAllByType(Action).some(node => node.props.title === 'Xem lịch'));
    await dispose(tree);
  });
  await test('viewing creation sends availability and proposal acceptance to correct endpoints', async () => {
    const detail = { publicId: 'viewing-one', listingPublicId: 'one', listingTitle: 'Xe A', myRole: 'BUYER', status: 'PROPOSED', durationMinutes: 60, buyerId: 1, sellerId: 2, buyerName: 'Buyer', sellerName: 'Seller', availability: [], locations: [], revision: 1, proposals: [{ publicId: 'proposal-one', startsAt: '2027-01-02T02:00:00Z', endsAt: '2027-01-02T03:00:00Z', status: 'PENDING', locationLabel: 'Showroom', address: 'HCM', explanation: '', buyerAccepted: false, sellerAccepted: false }] };
    handle = async (url, _, options) => url === '/marketplace/listings' ? [listing] : url === '/marketplace/viewing-requests' && !options.body ? [] : detail;
    const tree = await render(Viewings, { token: 'test-token', listingId: 'one', userId: 1, onChat() {}, onDetail() {} });
    await input(tree, 'Tên địa điểm mới', 'Showroom'); await input(tree, 'Địa chỉ gặp', 'HCM'); await action(tree, 'Gửi yêu cầu xem xe');
    const call = calls.find(call => call.body?.listingId); assert.equal(call.body.listingId, 'one'); assert.equal(call.body.availability.shareLocations, true); assert.ok(call.body.availability.slots[0].startsAt.endsWith('Z'));
    await action(tree, 'Đồng ý phương án này'); assert.ok(calls.some(call => call.url === '/marketplace/appointment-proposals/proposal-one/respond' && call.body.decision === 'ACCEPT'));
    await dispose(tree);
  });
  await test('viewing selects a common AI time and proposes a meeting place on mobile', async () => {
    let detail = {
      publicId: 'viewing-places', listingPublicId: 'one', listingTitle: 'Xe A', myRole: 'BUYER', status: 'RENEGOTIATING',
      durationMinutes: 60, buyerId: 1, sellerId: 2, buyerName: 'Buyer', sellerName: 'Seller', revision: 3,
      availability: [1, 2].map(userId => ({ userId, startsAt: '2027-01-02T01:00:00Z', endsAt: '2027-01-02T05:00:00Z', preferred: true })),
      locations: [{ id: 11, ownerId: 1, label: 'Điểm mua', address: 'HCM A', buyerAccepted: true, sellerAccepted: false }, { id: 22, ownerId: 2, label: 'Điểm bán', address: 'HCM B', buyerAccepted: false, sellerAccepted: true }],
      proposals: [],
      negotiation: { reason: 'LOCATION_NOT_AGREED', message: 'Cùng chọn giờ và nơi gặp.', suggestion: { timeOptions: [{ startsAt: '2027-01-02T02:00:00Z', endsAt: '2027-01-02T03:00:00Z' }, { startsAt: '2027-01-02T03:00:00Z', endsAt: '2027-01-02T04:00:00Z' }] } },
    };
    let finishLocation;
    let failLocation = false;
    handle = async (url, _, options = {}) => {
      if (url === '/notifications' || url === '/marketplace/listings') return [];
      if (url.endsWith('/meeting-suggestions')) return { message: 'Các điểm gặp phù hợp', suggestions: [
        { kind: 'SELLER_CHOICE', locationId: 22, label: 'Điểm bán', address: 'HCM B', latitude: null, longitude: null, buyerDistanceKm: null, sellerDistanceKm: null },
        { kind: 'MIDDLE', locationId: null, label: 'Điểm giữa', address: 'Quán cà phê HCM', latitude: 10.77, longitude: 106.69, buyerDistanceKm: 1.5, sellerDistanceKm: 2.1 },
        { kind: 'NEAR_BUYER', locationId: null, label: 'Thiếu tọa độ', address: 'Chưa xác định', latitude: null, longitude: null },
      ] };
      if (url.endsWith('/time-adjustment')) {
        detail = { ...detail, revision: 4, negotiation: { ...detail.negotiation, suggestion: { timeOptions: [{ startsAt: options.body.startsAt, endsAt: options.body.endsAt }], selectedTime: { ...options.body, requestedBy: 1 } } } };
        return detail;
      }
      if (url.endsWith('/meeting-location')) {
        if (failLocation) throw new Error('Mất kết nối khi gửi điểm gặp.');
        return new Promise(resolve => { finishLocation = () => { detail = { ...detail, revision: 5, locations: [...detail.locations.map(place => ({ ...place, buyerAccepted: false })), { id: 33, ownerId: 1, label: 'Điểm giữa', address: 'Quán cà phê HCM', latitude: 10.77, longitude: 106.69, buyerAccepted: true, sellerAccepted: false }] }; resolve(detail); }; });
      }
      if (url === '/marketplace/viewing-requests') return [detail];
      return detail;
    };
    const tree = await render(Viewings, { token: 'test-token', requestId: detail.publicId, userId: 1, onChat() {}, onDetail() {} });
    const initialLookup = calls.find(call => call.url.endsWith('/meeting-suggestions'));
    assert.deepEqual(initialLookup.body, { buyerLocationId: 11, sellerLocationId: 22 });
    await action(tree, 'Chọn 2027-01-02 10:00 – 2027-01-02 11:00');
    const selected = calls.find(call => call.url.endsWith('/time-adjustment'));
    assert.deepEqual(selected.body, { startsAt: '2027-01-02T03:00:00Z', endsAt: '2027-01-02T04:00:00Z', revision: 3 });
    assert.equal(tree.root.findAllByType(Action).find(node => node.props.title === 'Đã chọn giờ này · Chọn điểm gặp bên dưới').props.disabled, true);
    assert.equal(tree.root.findAllByType(Action).find(node => node.props.title === 'Chọn địa điểm: Thiếu tọa độ').props.disabled, true);
    await action(tree, 'Mở bản đồ: Điểm giữa');
    assert.ok(openedUrls.at(-1).includes('10.77%2C106.69'));
    await action(tree, 'Chọn địa điểm: Điểm giữa');
    assert.equal(tree.root.findAllByType(Action).find(node => node.props.title === 'Đang gửi đề xuất...').props.disabled, true);
    const location = calls.find(call => call.url.endsWith('/meeting-location'));
    assert.deepEqual(location.body, { revision: 4, location: { label: 'Điểm giữa', address: 'Quán cà phê HCM', latitude: 10.77, longitude: 106.69 } });
    assert.equal(calls.some(call => call.url.endsWith('/availability')), false, 'Place proposal must preserve saved time slots, including historical availability');
    await act(async () => { finishLocation(); await flush(); });
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Đã gửi đề xuất “Điểm giữa”')));
    assert.ok(tree.root.findAllByType(Action).some(node => node.props.title === 'Đã chấp nhận điểm này' && node.props.disabled));
    failLocation = true;
    await action(tree, 'Đồng ý điểm gặp này');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Chưa gửi được điểm gặp. Mất kết nối khi gửi điểm gặp.')));
    assert.equal(calls.some(call => call.url.endsWith('/respond') && call.body?.decision === 'ACCEPT'), false, 'Choosing a time or place must not confirm the appointment automatically');
    await dispose(tree);
  });

  for (const role of ['BUYER', 'SELLER']) {
    await test(`mobile ${role} can explicitly accept a received venue without waiting for AI search`, async () => {
      const submissions = [];
      const place = { id: 22, ownerId: role === 'BUYER' ? 2 : 1, label: '24h', address: 'Nguyễn Sỹ Sách, Hồ Chí Minh', buyerAccepted: role === 'SELLER', sellerAccepted: role === 'BUYER' };
      const detail = { publicId: 'incoming-viewing', revision: 8, buyerId: 1, sellerId: 2, myRole: role, availability: [], locations: [place] };
      handle = async () => { throw new Error('Dịch vụ tìm điểm gặp tạm thời không phản hồi'); };
      const tree = await render(ViewingMeetingSuggestions, { token: 'test-token', detail, busy: false, onPropose: async (value, label) => submissions.push({ value, label }) });
      assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'ĐỐI PHƯƠNG ĐỀ XUẤT ĐIỂM GẶP'));
      assert.equal(tree.root.findAllByType(Action).find(node => node.props.title === 'Đồng ý điểm gặp này').props.disabled, false);
      await action(tree, 'Đồng ý điểm gặp này');
      assert.deepEqual(submissions, [{ value: { locationId: 22, revision: 8 }, label: '24h' }]);
      assert.equal(calls.some(call => call.url.endsWith('/meeting-suggestions')), false);
      await dispose(tree);
    });
  }
  await test('received venue stays actionable when AI venue search fails', async () => {
    const submissions = [];
    const detail = { publicId: 'incoming-search-failed', revision: 9, buyerId: 1, sellerId: 2, myRole: 'BUYER', availability: [], locations: [
      { id: 11, ownerId: 1, label: 'Highlands', address: 'Phan Văn Trị', buyerAccepted: true, sellerAccepted: false },
      { id: 22, ownerId: 2, label: '24h', address: 'Nguyễn Sỹ Sách', buyerAccepted: false, sellerAccepted: true },
    ] };
    handle = async () => { throw new Error('Không tìm được quán mới'); };
    const tree = await render(ViewingMeetingSuggestions, { token: 'test-token', detail, busy: false, onPropose: async value => submissions.push(value) });
    assert.ok(calls.some(call => call.url.endsWith('/meeting-suggestions')));
    await action(tree, 'Đồng ý điểm gặp này');
    assert.deepEqual(submissions, [{ locationId: 22, revision: 9 }]);
    await dispose(tree);
  });
  await test('home uses marketplace hero and image categories and filters by selected category', async () => {
    const tree = await render(Home, { listings: [listing], categories: [{ id: 7, slug: 'xe-may-dien', name: 'Xe máy điện' }], favorites: new Set(), comparison: [], refreshing: false, error: '', onRefresh() {}, onFavorite() {}, onCompare() {}, onDetail() {}, onOpen() {}, onMenu() {} });
    assert.ok(tree.root.findByType('ImageBackground').props.source.uri.endsWith('/images/motionx-marketplace-hero.png'));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Phương tiện đang được quan tâm'));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Xe A'));
    await press(tree, 'Ô tô'); assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Xe A').length, 0);
    await press(tree, 'Xe máy điện'); assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Xe A').length, 1);
    await dispose(tree);
  });
  await test('inbox filters unread conversations and searches seller or vehicle', async () => {
    handle = async () => [{ publicId: 'c1', otherName: 'Seller A', listingTitle: 'Xe A', unreadCount: 2 }, { publicId: 'c2', otherName: 'Seller B', listingTitle: 'Xe B', unreadCount: 0 }];
    const tree = await render(InboxScreen, { token: 'test', onOpen() {} });
    await press(tree, 'Chưa đọc'); assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Seller B').length, 0);
    await press(tree, 'Tất cả');
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Tìm cuộc trò chuyện' }).props.onChangeText('Xe B'));
    assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Seller A').length, 0);
    assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Seller B').length, 1);
    await dispose(tree);
  });
  await test('conversation renders receipts and image previews and opens valid zero-coordinate locations', async () => {
    const messages = [{ publicId: 'm1', senderId: 1, senderName: 'Me', messageType: 'TEXT', content: 'Tin của tôi', read: true, createdAt: '2026-11-16T01:00:00Z' }, { publicId: 'm2', senderId: 2, senderName: 'Seller', messageType: 'IMAGE', attachmentUrl: 'https://example.com/bike.jpg', createdAt: '2026-11-16T01:01:00Z' }, { publicId: 'm3', senderId: 2, senderName: 'Seller', messageType: 'LOCATION', latitude: 0, longitude: 0, createdAt: '2026-11-16T01:02:00Z' }];
    handle = async url => url.endsWith('/messages') ? messages : url.endsWith('/typing') ? { typing: true } : [{ publicId: 'c1', otherName: 'Seller', listingTitle: 'Xe A', unreadCount: 0 }];
    const tree = await render(ConversationScreen, { token: 'test', userId: 1, conversationId: 'c1', onListing() {} });
    assert.ok(tree.root.findAllByType('Text').some(node => text(node).includes('Đã xem')));
    await press(tree, 'Xem ảnh đính kèm'); assert.ok(tree.root.findAllByType('Modal').some(node => node.props.visible));
    await press(tree, 'Phóng to ảnh'); assert.ok(tree.root.findAllByType('Text').some(node => text(node) === '150%'));
    await press(tree, 'Đóng ảnh'); await press(tree, 'Mở vị trí trên bản đồ'); assert.ok(openedUrls.at(-1).includes('query=0,0'));
    await dispose(tree);
  });
  await test('failed messages can be retried without leaving duplicate pending bubbles', async () => {
    let attempts = 0;
    handle = async (url, _, options) => { if (url.endsWith('/messages') && options.body) { if (++attempts === 1) throw new Error('Network failed'); return { publicId: 'sent1', senderId: 1, content: options.body.content, messageType: 'TEXT', createdAt: '2026-11-16T02:00:00Z' }; } if (url.endsWith('/messages') || url === '/marketplace/conversations') return []; return { typing: false }; };
    const tree = await render(ConversationScreen, { token: 'test', userId: 1, conversationId: 'c1', onListing() {} });
    await act(async () => tree.root.findByProps({ accessibilityLabel: 'Nội dung tin nhắn' }).props.onChangeText('Xin chào'));
    await press(tree, 'Gửi tin nhắn'); assert.equal(attempts, 1); await press(tree, 'Thử gửi lại tin nhắn'); assert.equal(attempts, 2);
    assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'Xin chào').length, 1);
    assert.equal(tree.root.findAllByType('Text').filter(node => text(node).includes('Chưa gửi được')).length, 0);
    const merged = mergeMessages([{ publicId: 'sent1', createdAt: '2026-11-16T02:00:00Z', read: false }], [{ publicId: 'sent1', createdAt: '2026-11-16T02:00:00Z', read: true }]);
    assert.equal(merged.length, 1); assert.equal(merged[0].read, true);
    await dispose(tree);
  });
  await test('mobile API keeps credentials on-device for a wrong server and displays nested errors', async () => {
    const fetchBefore = globalThis.fetch;
    const sent = [];
    const credentials = { usernameOrEmail: 'qa', password: 'test-placeholder' };
    try {
      globalThis.fetch = async (url, options) => {
        sent.push({ url, options });
        return new Response('<html>Wrong site</html>', { status: 200 });
      };
      await assert.rejects(actualApi.request('/auth/login/enhanced', null, { body: credentials }), /máy chủ MOTIONX/);
      assert.equal(sent.length, 1);
      assert.ok(sent[0].url.endsWith('/health/ready'));
      assert.equal(sent[0].options.body, undefined);
      await assert.rejects(actualApi.request('/marketplace/listings'), /máy chủ MOTIONX/);
      globalThis.fetch = async (url, options) => {
        if (url.endsWith('/health/ready')) return Response.json({ application: 'ebike-backend', status: 'UP' });
        assert.deepEqual(JSON.parse(options.body), credentials);
        assert.equal(options.redirect, 'error');
        return Response.json({ error: { message: 'Thông tin đăng nhập chưa đúng.' } }, { status: 401 });
      };
      await assert.rejects(actualApi.request('/auth/login/enhanced', null, { body: credentials }), /Thông tin đăng nhập chưa đúng/);
    } finally { globalThis.fetch = fetchBefore; }
  });
  await test('SDK 58 uploads serialize File bytes, preserve field names, and leave multipart boundaries to fetch', async () => {
    const form = await actualApi.uploadForm([{ uri: 'file:///a.jpg' }, { uri: 'file:///b.jpg' }], 'files');
    assert.equal(form.getAll('files').length, 2);
    assert.ok(form.getAll('files').every(value => value instanceof Blob && value.size > 0));
    const fetchBefore = globalThis.fetch;
    try {
      let options;
      globalThis.fetch = async (_, value) => { options = value; return new Response(JSON.stringify({ uploaded: true }), { status: 200 }); };
      const result = await actualApi.request('/upload-test', 'private-test-token', { form });
      assert.equal(result.uploaded, true); assert.equal(options.body, form);
      assert.equal(options.headers.Authorization, 'Bearer private-test-token'); assert.equal(options.headers['Content-Type'], undefined);
      globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Ảnh quá lớn' }), { status: 413 });
      await assert.rejects(actualApi.request('/upload-test', null, { form }), error => error instanceof actualApi.ApiError && error.status === 413 && error.message === 'Ảnh quá lớn');
    } finally { globalThis.fetch = fetchBefore; }
  });
  await test('AI recognition fills vehicle details while preserving user price and location', async () => {
    handle = async url => url.endsWith('/categories') ? [{ id: 7, name: 'Xe máy điện', slug: 'xe-may-dien' }] : url.endsWith('/brands') ? [{ id: 1, name: 'Dat Bike' }] : url.endsWith('/models') ? [{ id: 12, name: 'Dat Bike Weaver', brandId: 1, categoryId: 7 }] : { visionAvailable: true, title: 'Dat Bike Weaver', description: 'Xe màu đen', categorySlug: 'xe-may-dien', brand: 'Dat Bike', model: 'Weaver', manufactureYear: 2024, mileageKm: 1200, exteriorColor: 'Đen', fuelType: 'ELECTRIC', price: 1, province: 'Wrong place' };
    const tree = await render(Sell, { token: 'test', onDone() {} });
    await input(tree, 'Giá bán (VND) *', '30000000'); await input(tree, 'Tỉnh / Thành phố *', 'HCM');
    await action(tree, 'Chọn ảnh / video'); await action(tree, 'Nhận diện xe bằng AI');
    assert.equal(tree.root.findAllByType(Input).find(node => node.props.label === 'Tiêu đề *').props.value, 'Dat Bike Weaver');
    assert.equal(tree.root.findAllByType(Choices).find(node => node.props.label === 'Loại xe *').props.value, '7');
    assert.equal(tree.root.findAllByType(Choices).find(node => node.props.label === 'Hãng xe').props.value, '1');
    assert.equal(tree.root.findAllByType(Choices).find(node => node.props.label === 'Dòng xe').props.value, '12');
    assert.equal(tree.root.findAllByType(Input).find(node => node.props.label === 'Năm sản xuất').props.value, '2024');
    assert.equal(tree.root.findAllByType(Input).find(node => node.props.label === 'Số km đã đi').props.value, '1200');
    assert.equal(tree.root.findAllByType(Input).find(node => node.props.label === 'Giá bán (VND) *').props.value, '30000000');
    assert.equal(tree.root.findAllByType(Input).find(node => node.props.label === 'Tỉnh / Thành phố *').props.value, 'HCM');
    await dispose(tree);
  });
  await test('my listings shows image and manages review and removal without deleting history', async () => {
    const mine = { ...listing, publicId: 'mine-1', title: 'Xe của tôi', imageUrl: '/mine.jpg', status: 'DRAFT', viewCount: 3 };
    handle = async url => url === '/marketplace/seller/listings' ? [mine]
      : url.endsWith('/publish') ? { ...mine, status: 'PENDING_REVIEW' }
      : url.endsWith('/withdraw') ? { ...mine, status: 'ARCHIVED' } : [];
    let previewed = '', edited = '';
    const tree = await render(Mine, { token: 'test', onCreate() {}, onEdit(id) { edited = id; }, onPreview(id) { previewed = id; } });
    assert.equal(tree.root.findByType(MediaPreview).props.uri, '/mine.jpg');
    await press(tree, 'Xem trước Xe của tôi'); assert.equal(previewed, 'mine-1');
    await press(tree, 'Sửa tin Xe của tôi'); assert.equal(edited, 'mine-1');
    await press(tree, 'Gửi duyệt Xe của tôi');
    assert.ok(calls.some(value => value.url === '/marketplace/listings/mine-1/publish' && value.method === 'POST'));
    await press(tree, 'Xóa tin Xe của tôi');
    assert.equal(lastAlert[0], 'Gỡ tin đăng?');
    await act(async () => { lastAlert[2][1].onPress(); await flush(); });
    assert.ok(calls.some(value => value.url === '/marketplace/listings/mine-1/withdraw' && value.method === 'POST'));
    await press(tree, 'Lọc Đã gỡ');
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Đã gỡ'));
    await dispose(tree);
  });
  await test('admin and manager menu routes open native screens instead of embedded web', async () => {
    storedToken = 'staff-token';
    let role = 'ADMIN';
    handle = async url => url === '/auth/profile' ? { userId: 9, username: 'staff', roles: [role] }
      : url === '/manager/marketplace/overview' ? { pendingListings: 2, activeListings: 5, openReports: 1, activeTransactions: 3 }
      : url === '/admin/overview' ? { totalAccounts: 8, lockedAccounts: 1 }
      : url === '/admin/accounts' || url === '/admin/roles' || url === '/admin/audit-logs' ? []
      : url === '/marketplace/listings' || url === '/marketplace/categories' || url === '/marketplace/favorites' ? [] : [];
    const admin = await render(NativeApp, {});
    await press(admin, 'Mở menu'); await press(admin, 'Quản trị');
    assert.equal(admin.root.findAllByType(StaffHome).length, 1);
    assert.equal(admin.root.findAllByType(Navigation).length, 0);
    await action(admin, 'Tài khoản & quyền');
    assert.equal(admin.root.findAllByType(AdminAccounts).length, 1);
    await dispose(admin);
    role = 'MANAGER';
    const manager = await render(NativeApp, {});
    await press(manager, 'Mở menu'); await press(manager, 'Quản lý');
    assert.equal(manager.root.findAllByType(StaffHome).length, 1);
    await action(manager, 'Kiểm duyệt tin');
    assert.equal(manager.root.findAllByType(StaffOperations).length, 1);
    assert.equal(manager.root.findAllByType(Navigation).length, 0);
    await dispose(manager); storedToken = null;
  });
  await test('native staff moderation and support call the same secured APIs as web', async () => {
    handle = async url => url === '/manager/marketplace/listings' ? [{ publicId: 'one', title: 'Xe A', status: 'PENDING_REVIEW', sellerId: 2, images: [] }]
      : url === '/manager/marketplace/reports' ? [{ id: 7, listingPublicId: 'one', listingTitle: 'Xe A', status: 'OPEN', listingStatus: 'PUBLISHED', reporterId: 3, sellerId: 2, details: 'Sai thông tin' }]
      : url === '/manager/support-tickets' ? [{ id: 4, ticketCode: 'MX-4', requesterName: 'Khách', requesterEmail: 'a@example.com', subject: 'Hỏi về xe', message: 'Cần hỗ trợ', status: 'OPEN', priority: 'NORMAL' }]
      : { status: 'PUBLISHED' };
    const listings = await render(StaffOperations, { token: 'staff-token', view: 'listings', staffId: 9, onNavigate() {}, onListing() {} });
    await press(listings, 'Duyệt tin Xe A'); await action(listings, 'Xác nhận');
    assert.ok(calls.some(call => call.url === '/manager/marketplace/listings/one/moderate' && call.body.action === 'APPROVE'));
    await dispose(listings);
    const reports = await render(StaffOperations, { token: 'staff-token', view: 'reports', staffId: 9, onNavigate() {}, onListing() {} });
    assert.ok(reports.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel === 'Ẩn tin Xe A'));
    assert.equal(reports.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel === 'Ghi nhận Xe A'), false);
    await dispose(reports);
    const support = await render(StaffSupport, { token: 'staff-token', scope: 'manager' });
    await action(support, 'Xử lý yêu cầu');
    await act(async () => { support.root.findAllByType(Choices).find(node => node.props.label === 'Chuyển trạng thái').props.onChange('IN_PROGRESS'); await flush(); });
    await action(support, 'Lưu xử lý');
    assert.ok(calls.some(call => call.url === '/manager/support-tickets/4' && call.method === 'PATCH' && call.body.status === 'IN_PROGRESS'));
    await dispose(support);
  });
  await test('native moderation renders listings in batches and searches the full queue', async () => {
    const listings = Array.from({ length: 27 }, (_, index) => ({
      publicId: "vehicle-" + index, title: "Xe " + index, status: "PUBLISHED", sellerId: 2, images: [],
    }));
    handle = async () => listings;
    const tree = await render(StaffOperations, { token: "staff-token", view: "listings", staffId: 9, onNavigate() {}, onListing() {} });
    const cardCount = () => tree.root.findAllByType(Action).filter(button => button.props.title === "Xem tin").length;
    assert.equal(cardCount(), 12);
    await action(tree, "Xem thêm (12/27)");
    assert.equal(cardCount(), 24);
    await nativeInput(tree, "Tìm kiếm vận hành", "vehicle-26");
    assert.equal(cardCount(), 1);
    assert.ok(text(tree.root).includes("Xe 26"));
    await nativeInput(tree, "Tìm kiếm vận hành", "");
    assert.equal(cardCount(), 12);
    assert.equal(calls.filter(call => call.url === "/manager/marketplace/listings").length, 1);
    await dispose(tree);
  });
  await test('native admin account and catalog actions use admin APIs', async () => {
    handle = async url => url === '/admin/accounts' ? [{ id: 2, name: 'Nhân viên', username: 'staff2', email: 'staff@example.com', role: 'MANAGER', roles: ['MANAGER'], status: 'ACTIVE' }]
      : url === '/admin/roles' || url === '/admin/audit-logs' ? []
      : url === '/admin/vehicle-catalog/categories' || url === '/admin/vehicle-catalog/brands' ? [] : {};
    const accounts = await render(AdminAccounts, { token: 'admin-token', ownId: 9 });
    await action(accounts, 'Khóa');
    await act(async () => { lastAlert[2][1].onPress(); await flush(); });
    assert.ok(calls.some(call => call.url === '/admin/accounts/2/status' && call.method === 'PATCH' && call.body.status === 'LOCKED'));
    await dispose(accounts);
    const catalog = await render(AdminCatalog, { token: 'admin-token' });
    await action(catalog, '+ Thêm mục'); await input(catalog, 'Tên', 'Xe đạp điện'); await action(catalog, 'Lưu danh mục');
    assert.ok(calls.some(call => call.url === '/admin/vehicle-catalog/categories' && call.body?.slug === 'xe-dap-dien'));
    await dispose(catalog);
  });
  await test('comparison shows photos, green metric advantages, and an affordable winner even without AI', async () => {
    const janus = { ...listing, publicId: 'janus', title: 'Yamaha Janus', categoryId: 2, price: 24500000, mileageKm: 6500, manufactureYear: 2024, imageUrl: '/janus.jpg' };
    const datbike = { ...listing, price: 35500000, mileageKm: 12500, manufactureYear: 2023, imageUrl: '/datbike.jpg' };
    const categories = [{ id: 7, slug: 'xe-may-dien' }, { id: 2, slug: 'xe-may' }];
    assert.equal(recommendFromFacts([datbike, janus], 30000000, 'BALANCED', categories).publicId, 'janus');
    assert.equal(metricAdvantage('mileageKm', janus, [datbike, janus], categories), true);
    const table = await render(ComparisonTable, { items: [datbike, janus], categories });
    assert.ok(table.root.findAllByType('View').some(node => node.props.accessibilityLabel?.includes('có ưu thế')));
    await dispose(table);
    handle = async url => url.endsWith('/categories') ? categories : url.includes('/comparisons?') ? { listings: [datbike, janus] } : [];
    const tree = await render(Comparison, { token: null, selected: [datbike, janus], onSelect() {}, onDetail() {} });
    await input(tree, 'Ngân sách (VND, không bắt buộc)', '30000000');
    assert.equal(tree.root.findByType(RecommendationCard).props.recommendation.publicId, 'janus');
    assert.equal(tree.root.findAllByType(VehiclePhoto).length >= 3, true);
    await dispose(tree);
  });
  await test('native exchange creates an offer with the correct payer role and both listing IDs', async () => {
    const own = { ...listing, publicId: 'own', sellerId: 1, title: 'Xe của tôi', exchangeAllowed: true, status: 'PUBLISHED' };
    const target = { ...listing, publicId: 'target', sellerId: 2, title: 'Xe muốn đổi', exchangeAllowed: true, status: 'PUBLISHED' };
    const exchange = { publicId: 'exchange1', status: 'PENDING', initiatorId: 1, recipientId: 2, initiatorName: 'Me', recipientName: 'Other', offeredListingPublicId: own.publicId, requestedListingPublicId: target.publicId, offeredTitle: own.title, requestedTitle: target.title, offeredPrice: 30000000, requestedPrice: 30000000, currentOfferId: 1, offers: [{ id: 1, version: 1, proposerId: 1, payerId: 1, amount: 2000000 }], transaction: null };
    handle = async (url, _, options) => url === '/marketplace/seller/listings' ? [own] : url === '/marketplace/listings' ? [target] : url === '/marketplace/listings/target' ? target : options.body ? exchange : [];
    const tree = await render(Exchanges, { token: 'test', userId: 1, listingId: 'target', onOpen() {} });
    await press(tree, 'Chọn xe Xe của tôi'); await press(tree, 'Tôi trả tiền bù'); await input(tree, 'Tiền bù đề nghị (VND)', '2000000');
    await action(tree, 'Gửi đề nghị trao đổi');
    const call = calls.find(value => value.url === '/marketplace/exchanges' && value.body);
    assert.deepEqual([call.body.offeredListingId, call.body.requestedListingId, call.body.payer, call.body.amount], ['own', 'target', 'INITIATOR', 2000000]);
    await dispose(tree);
  });
  await test('exchange acceptance and inspection require both participants to confirm', async () => {
    const exchange = { publicId: 'ex1', status: 'PENDING', initiatorId: 1, recipientId: 2, initiatorName: 'A', recipientName: 'B', offeredListingPublicId: 'vehicle-a', requestedListingPublicId: 'vehicle-b', offeredTitle: 'Xe A', requestedTitle: 'Xe B', offeredPrice: 100, requestedPrice: 100, currentOfferId: 1, offers: [{ id: 1, proposerId: 1, version: 1, amount: 0, payerId: null }], transaction: null };
    handle = async (url, _, options) => {
      if (url.endsWith('/accept')) { exchange.status = 'AGREED'; exchange.transaction = { status: 'AGREED', confirmations: [], history: [], viewings: [] }; }
      if (url.endsWith('/advance')) exchange.transaction.status = options.body.step === 'START_VIEWING' ? 'VIEWING_PENDING' : 'INSPECTION_PENDING';
      if (url.endsWith('/confirm')) exchange.transaction.confirmations.push({ userId: 2, kind: options.body.kind });
      if (url === '/marketplace/exchanges') return [exchange];
      if (url.includes('/exchanges/')) return JSON.parse(JSON.stringify(exchange));
      return [];
    };
    const tree = await render(Exchanges, { token: 'test', userId: 2, requestId: 'ex1', onOpen() {} });
    await action(tree, 'Chấp nhận thỏa thuận'); await action(tree, 'Bắt đầu bước xem xe'); await action(tree, 'Chuyển sang kiểm tra xe và giấy tờ');
    await action(tree, 'Tôi đã kiểm tra xe và giấy tờ');
    assert.equal(exchange.transaction.status, 'INSPECTION_PENDING');
    assert.equal(tree.root.findAllByType(Action).find(node => node.props.title === 'Bạn đã xác nhận · Chờ đối phương').props.disabled, true);
    await dispose(tree);
  });
  await test('notification pagination filters unread and ignores destinations outside MOTIONX', async () => {
    const newItem = { id: 5, title: 'Thông báo mới nhất', message: 'Yêu cầu mới', type: 'SUPPORT', read: false,
      createdAt: '2026-11-16T06:00:00Z', targetUrl: '//example.test/open' };
    const oldItem = { ...newItem, id: 3, title: 'Thông báo cũ', targetUrl: '/support?ticket=1', read: true };
    let markAll = false;
    handle = async url => {
      if (url === '/notifications/read-all') { markAll = true; return []; }
      if (url === '/notifications/5/read') return { ...newItem, read: true };
      if (url.includes('beforeId=5')) return { items: [oldItem], nextBeforeId: null, unreadCount: 1 };
      if (markAll && url.includes('unread=true')) return { items: [], nextBeforeId: null, unreadCount: 0 };
      return { items: [newItem], nextBeforeId: 5, unreadCount: 1 };
    };
    let opened;
    const tree = await render(Notifications, { token: 'test', onOpen: value => { opened = value; } });
    await action(tree, 'Xem thêm thông báo');
    assert.ok(calls.some(call => call.url.includes('beforeId=5')));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Thông báo cũ'));
    await press(tree, 'Thông báo mới nhất');
    assert.equal(opened, undefined);
    await press(tree, 'Thông báo cũ');
    assert.equal(opened, '/support?ticket=1');
    await act(async () => {
      tree.root.findAllByType(Choices).find(node => node.props.label === 'Lọc thông báo').props.onChange('unread');
      await flush();
    });
    assert.ok(calls.some(call => call.url.includes('unread=true')));
    await action(tree, 'Đánh dấu tất cả đã đọc');
    assert.equal(calls.filter(call => call.url === '/notifications/read-all' && call.method === 'PATCH').length, 1);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Không có thông báo chưa đọc.'));
    await dispose(tree);
  });

  await test('notifications mark read before opening an exchange request deep link', async () => {
    let opened;
    const notification = { id: 1, title: 'Đề nghị mới', message: 'Bạn có đề nghị trao đổi', type: 'EXCHANGE', read: false,
      createdAt: '2026-11-16T06:00:00Z', targetUrl: '/exchanges?request=ex1' };
    handle = async url => url.startsWith('/notifications/page?') ? { items: [notification], nextBeforeId: null, unreadCount: 1 }
      : { ...notification, read: true };
    const tree = await render(Notifications, { token: 'test', onOpen: value => { opened = value; } });
    await act(async () => { tree.root.findAllByType('Pressable').find(node => text(node).includes('Đề nghị mới')).props.onPress(); await flush(); });
    assert.equal(opened, '/exchanges?request=ex1'); assert.ok(calls.some(call => call.url === '/notifications/1/read' && call.method === 'PATCH'));
    await dispose(tree);
  });
  await test('support notification targets open the selected customer and staff ticket', async () => {
    const base = { requesterName: 'Khách thử', requesterEmail: 'buyer@example.test', message: 'Nội dung yêu cầu', priority: 'NORMAL' };
    const ordinary = { ...base, id: 1, ticketCode: 'MX-1', subject: 'Yêu cầu A', status: 'OPEN' };
    const target = { ...base, id: 2, ticketCode: 'MX-2', subject: 'Yêu cầu B', status: 'WAITING_CUSTOMER', customerReply: 'Cần thêm thông tin' };
    handle = async (url, _, options) => url.endsWith('/support-tickets/2') ? { ...target, priority: options.body.priority } : [ordinary, target];
    const customer = await render(Support, { token: 'customer', profile: null, ticketId: '2' });
    const titles = customer.root.findAllByType('Text').map(text);
    assert.ok(titles.indexOf('Yêu cầu B') < titles.indexOf('Yêu cầu A'));
    assert.ok(titles.includes('Yêu cầu đang xem'));
    await dispose(customer);
    const staff = await render(StaffSupport, { token: 'manager', scope: 'manager', ticketId: '2' });
    await act(async () => {
      staff.root.findAllByType(Choices).find(node => node.props.label === 'Mức ưu tiên').props.onChange('HIGH');
      await flush();
    });
    await action(staff, 'Lưu xử lý');
    const update = calls.find(call => call.url === '/manager/support-tickets/2');
    assert.equal(update.body.priority, 'HIGH');
    assert.equal(update.body.status, 'WAITING_CUSTOMER');
    await dispose(staff);
  });

  await test('support creates tickets and accepts additional information only when requested', async () => {
    handle = async (url, _, options) => url.endsWith('/mine') ? [] : { id: 1, ticketCode: 'SUP-1', subject: 'Tải ảnh', message: 'Mô tả lỗi tải ảnh', status: options.body?.requesterName ? 'WAITING_CUSTOMER' : 'IN_PROGRESS' };
    const tree = await render(Support, { token: 'test', profile: { username: 'QA', email: 'qa@example.invalid' } });
    await input(tree, 'Tiêu đề yêu cầu', 'Tải ảnh'); await input(tree, 'Nội dung cần hỗ trợ', 'Mô tả lỗi tải ảnh trên điện thoại'); await action(tree, 'Gửi yêu cầu hỗ trợ');
    await input(tree, 'Thông tin bổ sung cho SUP-1', 'Thông tin bổ sung đầy đủ'); await action(tree, 'Gửi thông tin bổ sung');
    assert.ok(calls.some(call => call.url === '/support/tickets/mine/1/reply' && call.body.message === 'Thông tin bổ sung đầy đủ'));
    await dispose(tree);
  });
  await test('sale negotiation lets the recipient counter and the new proposer withdraw', async () => {
    const original = { publicId: 'initial-proposal', listingTitle: 'Xe A', amount: 900, depositAmount: 90,
      status: 'PENDING', buyerId: 1, sellerId: 2, proposedBy: 1 };
    const revised = { ...original, publicId: 'revised-proposal', parentOfferPublicId: original.publicId,
      proposedBy: 2, amount: 1000, depositAmount: 100 };
    let rows = [original];
    handle = async (url, _, options) => {
      if (url.endsWith('/offers/mine')) return rows;
      if (url.endsWith('/transactions/mine')) return [];
      if (url.endsWith('/counter')) { rows = [{ ...original, status: 'COUNTERED' }, revised]; return revised; }
      if (url.endsWith('/withdraw')) { rows = [{ ...original, status: 'COUNTERED' }, { ...revised, status: 'WITHDRAWN' }]; return rows[1]; }
      return {};
    };
    const seller = await render(Deals, { token: 'seller', userId: 2, offerId: original.publicId, onExchanges() {} });
    await action(seller, 'Đề nghị giá khác');
    await input(seller, 'Giá đề nghị (₫)', '1000');
    await input(seller, 'Tiền cọc (₫)', '100');
    await input(seller, 'Lời nhắn', 'Giá mới phù hợp hơn');
    await act(async () => {
      seller.root.findAllByType('Switch').find(node => node.props.accessibilityLabel === 'Đồng ý chính sách hoàn tiền khi hai bên thống nhất hủy').props.onValueChange(true);
      await flush();
    });
    await action(seller, 'Gửi đề nghị lại');
    assert.deepEqual(calls.find(call => call.url === '/marketplace/offers/initial-proposal/counter').body,
      { amount: 1000, depositAmount: 100, message: 'Giá mới phù hợp hơn', policyAccepted: true });
    const buyer = await render(Deals, { token: 'buyer', userId: 1, offerId: revised.publicId, onExchanges() {} });
    assert.ok(buyer.root.findAllByType(Action).some(node => node.props.title === 'Chấp nhận đề nghị mua'));
    assert.ok(buyer.root.findAllByType(Action).some(node => node.props.title === 'Từ chối đề nghị'));
    assert.equal(buyer.root.findAllByType(Action).some(node => node.props.title === 'Rút đề nghị'), false);
    await dispose(buyer);
    await action(seller, 'Rút đề nghị');
    await act(async () => { lastAlert[2].find(button => button.text === 'Rút đề nghị').onPress(); await flush(); });
    assert.ok(calls.some(call => call.url === '/marketplace/offers/revised-proposal/withdraw' && call.method === 'POST'));
    await dispose(seller);
  });

  await test('accepting a sale offer sends consent only after the seller agrees', async () => {
    handle = async url => url.endsWith('/offers/mine') ? [
      { publicId: 'open-offer', listingTitle: 'Xe A', amount: 100, depositAmount: 10, status: 'PENDING', sellerId: 2 },
    ] : [];
    const seller = await render(Deals, { token: 'test', userId: 2, onExchanges() {} });
    await action(seller, 'Chấp nhận đề nghị mua');
    assert.equal(calls.some(call => call.url.endsWith('/open-offer/accept')), false);
    await act(async () => { lastAlert[2].find(button => button.text === 'Chấp nhận').onPress(); await flush(); });
    assert.deepEqual(calls.find(call => call.url.endsWith('/open-offer/accept')).body, { policyAccepted: true });
    await dispose(seller);
  });

  await test('removing an unavailable favorite keeps the public catalog separate', async () => {
    const oldToken = storedToken;
    storedToken = 'favorite-token';
    const hidden = { ...listing, publicId: 'hidden-favorite', title: 'Xe đã ẩn', status: 'HIDDEN' };
    handle = async url => {
      if (url === '/auth/profile') return { userId: 1, username: 'buyer', roles: [] };
      if (url === '/marketplace/listings') return [{ ...listing, status: 'PUBLISHED' }];
      if (url === '/marketplace/favorites') return [hidden];
      if (url.endsWith('/hidden-favorite/favorite')) return { saved: false };
      return [];
    };
    const view = await render(NativeApp, {});
    try {
      await press(view, 'Yêu thích');
      assert.ok(view.root.findAllByType('Text').some(node => text(node) === 'Tin hiện không công khai'));
      assert.equal(view.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel === 'Xem Xe đã ẩn'), false);
      await press(view, 'Bỏ khỏi yêu thích');
      assert.equal(calls.find(call => call.url.endsWith('/hidden-favorite/favorite')).method, 'DELETE');
      assert.ok(view.root.findAllByType('Text').some(node => text(node) === 'Bạn chưa lưu tin xe nào.'));
      await press(view, 'Trang chủ');
      assert.ok(view.root.findAllByType('Text').some(node => text(node) === 'Xe A'));
      assert.equal(view.root.findAllByType('Text').some(node => text(node) === 'Xe đã ẩn'), false);
    } finally {
      await dispose(view);
      storedToken = oldToken;
    }
  });

  await test('personal report history highlights the notification target and filters resolved reports', async () => {
    const open = { id: 10, listingTitle: 'Xe A', listingPublicId: 'vehicle-a', listingStatus: 'PUBLISHED',
      status: 'OPEN', reasonCode: 'WRONG_INFORMATION', details: 'Sai giá rao', evidenceUrl: 'https://example.test/a',
      createdAt: '2026-11-16T06:00:00Z' };
    const resolved = { ...open, id: 20, listingTitle: 'Xe B', listingPublicId: 'vehicle-b', listingStatus: 'SUSPENDED',
      status: 'RESOLVED', resolution: 'HIDE', resolutionNote: 'Đã xác minh và ẩn tin', evidenceUrl: 'javascript:alert(1)' };
    handle = async url => url === '/marketplace/reports/mine' ? [open, resolved] : {};
    let listingOpened;
    const tree = await render(MyReports, { token: 'customer', reportId: '20', openListing(id) { listingOpened = id; } });
    const displayed = tree.root.findAllByType('Text').map(text);
    assert.ok(displayed.indexOf('Xe B') < displayed.indexOf('Xe A'));
    assert.ok(displayed.includes('Đã xác minh và ẩn tin'));
    assert.equal(tree.root.findAllByType(Action).filter(node => node.props.title === 'Mở chứng cứ đã gửi').length, 1);
    await action(tree, 'Xem tin đăng');
    assert.equal(listingOpened, 'vehicle-a');
    await act(async () => {
      tree.root.findAllByType(Choices).find(node => node.props.label === 'Trạng thái báo cáo').props.onChange('RESOLVED');
      await flush();
    });
    assert.equal(tree.root.findAllByType('Text').some(node => text(node) === 'Xe A'), false);
    assert.equal(tree.root.findAllByType(Action).some(node => node.props.title === 'Xem tin đăng'), false);
    await dispose(tree);
  });

  await test('seller profiles keep public browsing and authenticated follows and reviews separate', async () => {
    const path = '/marketplace/sellers/2';
    const publicProfile = { id: 2, name: 'Người bán thử', avatarUrl: null, listingLocation: 'HCM',
      summary: { activeCount: 1, soldCount: 0, reviewCount: 0, averageRating: null, verified: true },
      following: false, followerCount: 0, listings: [{ publicId: 'car-of-seller', title: 'Xe của người bán', price: 30000000, status: 'PUBLISHED', province: 'HCM' }],
      reviews: [], reviewableTransactions: [] };
    let login = false;
    let opened = '';
    let submitted = false;
    handle = async (url, token, options) => {
      if (url === path + '/follow') return { following: options.method === 'PUT', followerCount: options.method === 'PUT' ? 1 : 0 };
      if (url === path + '/reviews') { submitted = true; return { created: true }; }
      if (submitted) throw new Error('Temporary refresh failure');
      return { ...publicProfile, reviewableTransactions: token ? [{ publicId: 'trade1', kind: 'SALE', listingTitle: 'Xe của người bán' }] : [] };
    };
    const guest = await render(SellerProfile, { sellerId: '2', onSignIn() { login = true; }, openListing(id) { opened = id; } });
    await press(guest, 'Xem Xe của người bán');
    assert.equal(opened, 'car-of-seller');
    await action(guest, 'Theo dõi người bán');
    assert.equal(login, true);
    assert.equal(calls.some(call => call.url.endsWith('/follow')), false);
    await dispose(guest);
    const buyer = await render(SellerProfile, { sellerId: '2', token: 'buyer', viewerId: 1, onSignIn() {}, openListing() {} });
    await action(buyer, 'Theo dõi người bán');
    await action(buyer, 'Bỏ theo dõi');
    assert.deepEqual(calls.filter(call => call.url === path + '/follow').map(call => call.method), ['PUT', 'DELETE']);
    await act(async () => {
      buyer.root.findAllByType(Choices).find(node => node.props.label === 'Giao dịch đã hoàn tất').props.onChange('SALE:trade1');
      await flush();
    });
    await input(buyer, 'Nhận xét (ít nhất 10 ký tự)', ' Xe đúng như mô tả ');
    await action(buyer, 'Gửi đánh giá');
    assert.deepEqual(calls.find(call => call.url === path + '/reviews').body,
      { transactionPublicId: 'trade1', kind: 'SALE', rating: 5, tag: undefined, comment: 'Xe đúng như mô tả' });
    assert.equal(buyer.root.findAllByType(Action).some(node => node.props.title === 'Gửi đánh giá'), false);
    await dispose(buyer);
  });

  await test('staff can inspect a disputed sale before making an audited cancellation decision', async () => {
    const id = 'staff-tx';
    const prefix = '/manager/marketplace/transactions';
    const row = { publicId: id, listingTitle: 'Xe có tranh chấp', status: 'DISPUTED', buyerId: 1, sellerId: 2 };
    handle = async url => {
      if (url === prefix) return [row];
      if (url === '/marketplace/transactions/' + id) return { ...row, refunds: [], evidence: [], disputes: [
        { publicId: 'dispute1', status: 'OPEN', description: 'Lỗi khi bàn giao' },
      ], history: [] };
      return {};
    };
    const participant = await render(StaffOperations, { token: 'staff-token', view: 'transactions', staffId: 1, onNavigate() {}, onListing() {} });
    assert.equal(participant.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel === 'Hủy và xử lý hoàn tiền Xe có tranh chấp'), false);
    await dispose(participant);
    const staff = await render(StaffOperations, { token: 'staff-token', view: 'transactions', staffId: 9, onNavigate() {}, onListing() {} });
    await action(staff, 'Xem chi tiết');
    assert.ok(staff.root.findAllByType('Text').some(node => text(node) === 'Lỗi khi bàn giao'));
    await press(staff, 'Hủy và xử lý hoàn tiền Xe có tranh chấp');
    await input(staff, 'Ghi chú xử lý', 'Đã xem hồ sơ bàn giao');
    await action(staff, 'Xác nhận');
    assert.deepEqual(calls.find(call => call.url === prefix + '/' + id + '/resolve-dispute').body,
      { action: 'CANCEL', reason: undefined, note: 'Đã xem hồ sơ bàn giao' });
    await dispose(staff);
  });

  await test('participant cancellation opens the refund flow only for the correct recipient', async () => {
    const base = '/marketplace/transactions/test-trade';
    const trade = { publicId: 'test-trade', transactionNumber: 'TX-42', listingTitle: 'Xe A',
      buyerId: 1, sellerId: 2, payerId: 1, payeeId: 2, status: 'DEPOSIT_PAID',
      cancellationRequestedBy: null, cancellationReason: null, disputes: [], refunds: [], history: [] };
    handle = async url => {
      if (url.endsWith('/cancellation/request')) {
        trade.status = 'CANCELLATION_REQUESTED';
        trade.cancellationRequestedBy = 1;
        trade.cancellationReason = 'Không còn nhu cầu';
        trade.history = [{ id: 22, type: 'CANCELLATION_REQUESTED', fromStatus: 'DEPOSIT_PAID',
          toStatus: trade.status, actor: 'buyer', note: trade.cancellationReason, createdAt: '2026-12-01T11:00:00Z' }];
      }
      if (url.endsWith('/cancellation/approve')) {
        trade.status = 'REFUND_PENDING';
        trade.refunds = [{ publicId: 'refund-1', paymentReference: 'PAY42', amount: 100, status: 'APPROVED' }];
      }
      if (url.endsWith('/refunds/refund-1/sent')) {
        trade.refunds[0].status = 'PROCESSING';
      }
      return structuredClone(trade);
    };
    const buyer = await render(TradeDetail, { id: 'test-trade', token: 'buyer', viewerId: 1 });
    await action(buyer, 'Yêu cầu hủy');
    await input(buyer, 'Lý do đề nghị hủy', ' Không còn nhu cầu ');
    await action(buyer, 'Gửi yêu cầu hủy');
    assert.deepEqual(calls.find(call => call.url === base + '/cancellation/request').body, { note: 'Không còn nhu cầu' });
    assert.ok(buyer.root.findAllByType('Text').some(node => text(node) === 'Gửi yêu cầu hủy giao dịch'));
    assert.equal(buyer.root.findAllByType(Action).some(node => node.props.title === 'Đồng ý hủy'), false);
    await dispose(buyer);

    const seller = await render(TradeDetail, { id: 'test-trade', token: 'seller', viewerId: 2 });
    await action(seller, 'Đồng ý hủy');
    assert.equal(calls.some(call => call.url === base + '/cancellation/approve'), false);
    await act(async () => { lastAlert[2].find(button => button.text === 'Xác nhận').onPress(); await flush(); });
    await input(seller, 'Mã chuyển hoàn', 'REF-42');
    await action(seller, 'Báo đã gửi tiền hoàn');
    assert.deepEqual(calls.find(call => call.url === base + '/refunds/refund-1/sent').body, { reference: 'REF-42' });
    assert.equal(seller.root.findAllByType(Action).some(node => node.props.title === 'Xác nhận đã nhận tiền hoàn'), false);
    await dispose(seller);
  });

  await test('manual payment waits for the payer report before the recipient confirms', async () => {
    const tx = { publicId: 'payment-tx', listingTitle: 'Xe trả góp', buyerId: 1, sellerId: 2,
      payerId: 1, payeeId: 2, agreedPrice: 100, depositAmount: 10,
      status: 'DEPOSIT_PENDING', paymentPublicId: 'pay1', paymentProvider: 'BANK_TRANSFER',
      paymentStage: 'DEPOSIT', paymentStatus: 'PENDING' };
    handle = async url => {
      if (url.endsWith('/offers/mine')) return [];
      if (url.endsWith('/transactions/mine')) return [{ ...tx }];
      if (url.endsWith('/sent')) tx.paymentStatus = 'PROCESSING';
      return {};
    };
    const seller = await render(Deals, { token: 'test', userId: 2, onExchanges() {} });
    assert.equal(seller.root.findAllByType(Action).some(node => node.props.title === 'Xác nhận đã nhận chuyển khoản'), false);
    await dispose(seller);
    const buyer = await render(Deals, { token: 'test', userId: 1, onExchanges() {} });
    await input(buyer, 'Mã giao dịch chuyển khoản', '  BANK-42  ');
    await action(buyer, 'Báo đã chuyển khoản');
    assert.deepEqual(calls.find(call => call.url === '/marketplace/payments/pay1/sent').body, { reference: 'BANK-42' });
    await dispose(buyer);
    const recipient = await render(Deals, { token: 'test', userId: 2, onExchanges() {} });
    await action(recipient, 'Xác nhận đã nhận chuyển khoản');
    assert.equal(calls.some(call => call.url === '/marketplace/payments/pay1/confirm'), false);
    await act(async () => { lastAlert[2].find(button => button.text === 'Đã nhận tiền').onPress(); await flush(); });
    assert.ok(calls.some(call => call.url === '/marketplace/payments/pay1/confirm'));
    await dispose(recipient);
  });

  await test('handover waits for explicit user confirmation before completing a transaction', async () => {
    const tx = { publicId: 'tx1', transactionNumber: 'TX1', listingTitle: 'Xe A', listingPublicId: 'vehicle-a', listingImageUrl: '/uploads/vehicle-a.jpg', buyerId: 1, sellerId: 2, agreedPrice: 100, depositAmount: 10, status: 'FULLY_PAID', handoverRevision: 4, handoverAt: '2030-01-10T10:00:00Z',
      handoverLocation: 'Showroom', buyerAgreedAt: '2030-01-09T08:00:00Z',
      sellerAgreedAt: '2030-01-09T09:00:00Z', handoverEvidenceCount: 1 };
    handle = async (url, _, options) => url.endsWith('/offers/mine') ? [{ publicId: 'offer1', listingTitle: 'Xe A', amount: 100, depositAmount: 10, status: 'ACCEPTED', sellerId: 2 }] : url.endsWith('/transactions/mine') ? [tx] : {};
    let opened;
    const tree = await render(Deals, { token: 'test', userId: 1, onExchanges() {}, onDetail(id) { opened = id; } });
    assert.equal(tree.root.findByType('Image').props.source.uri, '/uploads/vehicle-a.jpg');
    await press(tree, 'Xem xe Xe A'); assert.equal(opened, 'vehicle-a');
    await act(async () => { tree.root.findByType('Image').props.onError(); await flush(); });
    assert.equal(tree.root.findAllByType('Image').length, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Chưa có ảnh xe'));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Đã chấp nhận'));
    assert.ok(tree.root.findAllByType('Text').some(node => text(node) === 'Đã thanh toán đủ'));
    assert.equal(tree.root.findAllByType('Text').some(node => ['ACCEPTED', 'FULLY_PAID'].includes(text(node))), false);
    await action(tree, 'Xác nhận đã nhận xe');
    assert.equal(calls.some(call => call.url.endsWith('/handover/confirm')), false);
    await act(async () => { lastAlert[2].find(button => button.text === 'Xác nhận bàn giao').onPress(); await flush(); });
    assert.deepEqual(calls.find(call => call.url === '/marketplace/transactions/tx1/handover/confirm').body, { revision: 4 });
    await dispose(tree);
  });
})().catch(error => { console.error(error); process.exitCode = 1; });
