import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Car, Check, GitCompareArrows, LoaderCircle, MessageCircle, Plus, Search, Sparkles, X } from "lucide-react";
import { useAuth } from "@ebike/shared-code/hooks";
import { marketplaceAPI, formatMarketplacePrice as money, resolveMarketplaceMediaUrl, type MarketplaceListing } from "../services/marketplace";
import { listingComparisonAPI, comparisonUrl, conditionNames, fuelNames, transmissionNames, isListingId, type ComparisonAnalysis, type ComparisonPriority, type ListingComparison } from "../services/listingComparison";
import SavedComparison from "../components/SavedComparison";
import { useListingComparison } from "../components/ListingComparisonSelection";
import { advantageLabel, pairInsights, customerComparisonText } from "../services/comparisonPresentation";
import { comparisonSignature, readComparisonSession, saveComparisonSession } from "../services/comparisonSession";

const unknown = "Chưa cung cấp";
const number = (value?: number | null, unit = "") => value == null ? unknown : value.toLocaleString("vi-VN") + unit;
const rows: { label: string; value: (item: MarketplaceListing) => string; metric?: "price" | "mileageKm" | "manufactureYear"; higher?: boolean }[] = [
  { label: "Giá đăng bán", value: item => item.price > 0 ? money(item.price) : "Cần hỏi người bán", metric: "price" },
  { label: "Năm sản xuất", value: item => item.manufactureYear == null ? unknown : String(item.manufactureYear), metric: "manufactureYear", higher: true },
  { label: "Năm đăng ký", value: item => item.registrationYear == null ? unknown : String(item.registrationYear) },
  { label: "Số km đã đi", value: item => number(item.mileageKm, " km"), metric: "mileageKm" },
  { label: "Nhiên liệu", value: item => fuelNames[item.fuelType || ""] || item.fuelType || unknown },
  { label: "Hộp số", value: item => transmissionNames[item.transmission || ""] || item.transmission || unknown },
  { label: "Tình trạng", value: item => conditionNames[item.condition] || unknown },
  { label: "Dung tích động cơ", value: item => number(item.engineCapacityCc, " cc") },
  { label: "Tầm hoạt động công bố", value: item => number(item.rangeKm, " km") },
  { label: "Số chỗ", value: item => number(item.seats) },
  { label: "Số đời chủ", value: item => number(item.ownersCount) },
  { label: "Màu sắc", value: item => item.exteriorColor || unknown },
  { label: "Xuất xứ", value: item => item.origin || unknown },
  { label: "Khu vực", value: item => [item.district, item.province].filter(Boolean).join(", ") || unknown },
  { label: "Thương lượng / trao đổi", value: item => (item.negotiable ? "Có thương lượng" : "Giá cố định") + (item.exchangeAllowed ? " · Có trao đổi" : " · Không trao đổi") },
];
function VehicleImage({ listing }: { listing: Pick<MarketplaceListing, "imageUrl" | "title"> }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [listing.imageUrl]);
  return listing.imageUrl && !failed && !/\.(mp4|webm)(?:\?|$)/i.test(listing.imageUrl)
    ? <img src={resolveMarketplaceMediaUrl(listing.imageUrl)} alt={listing.title} onError={() => setFailed(true)} />
    : <div className="compare-image-placeholder"><Car size={38} /><span>{listing.imageUrl ? "Xem hình ảnh trong tin" : "Chưa có ảnh"}</span></div>;
}

export default function CompareListingsPage() {
  const [params, setParams] = useSearchParams();
  const { selected, replace, remove: removeStored, clear } = useListingComparison();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const accountScope = isAuthenticated ? String(user?.id || "pending") : "guest";
  const rawIds = params.has("ids") ? params.get("ids") || "" : selected.map(item => item.publicId).join(",");
  const ids = rawIds.split(",").map(id => id.trim()).filter(Boolean);
  const idsKey = ids.join(",");
  const invalidIds = ids.length > 3 || new Set(ids).size !== ids.length || ids.some(id => !isListingId(id));
  const [initialSession] = useState(() => readComparisonSession(idsKey, accountScope));
  const [sessionKey, setSessionKey] = useState(accountScope + "|" + idsKey);
  const restoreScroll = useRef<number | null>(null);
  const [comparison, setComparison] = useState<ListingComparison | null>(null);
  const [single, setSingle] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [budget, setBudget] = useState(initialSession?.budget || "");
  const [needs, setNeeds] = useState(initialSession?.needs || "");
  const [priority, setPriority] = useState<ComparisonPriority>(initialSession?.priority || "BALANCED");
  const [analysis, setAnalysis] = useState<ComparisonAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [contactId, setContactId] = useState("");
  const [contactError, setContactError] = useState("");
  const analysisRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const saved = readComparisonSession(idsKey, accountScope);
    setSessionKey(accountScope + "|" + idsKey);
    setBudget(saved?.budget || ""); setNeeds(saved?.needs || ""); setPriority(saved?.priority || "BALANCED");
    setAnalysis(null); setAnalysisError(""); setAnalyzing(false);
    restoreScroll.current = saved?.scrollTop ?? null;
    setComparison(null); setSingle([]); setError(""); setContactError("");
    if (invalidIds || ids.length === 0) { setLoading(false); return; }
    setLoading(true);
    const load = ids.length >= 2
      ? listingComparisonAPI.compare(ids, controller.signal).then(data => {
          if (active) {
            setComparison(data); replace(data.listings);
            if (saved?.analysis && comparisonSignature(saved.analysis.comparison) === comparisonSignature(data)) {
              setAnalysis({ ...saved.analysis, comparison: data });
            }
          }
        })
      : marketplaceAPI.detail(ids[0]).then(item => {
          if (item.status !== "PUBLISHED") throw new Error("Tin đăng không còn công khai.");
          if (active) { setSingle([item]); replace([item]); }
        });
    void load.catch(err => { if (active) setError(err instanceof Error ? err.message : "Không thể tải các tin đã chọn."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
    // Query IDs define the comparison; metadata updates must not refetch it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, invalidIds, reload, accountScope]);

  useEffect(() => {
    return () => { analysisRequest.current?.abort(); };
  }, [idsKey, accountScope]);

  useEffect(() => {
    if (sessionKey !== accountScope + "|" + idsKey || !comparison || loading || invalidIds) return;
    const persist = () => saveComparisonSession(idsKey, {
      budget, needs, priority, analysis, scrollTop: restoreScroll.current ?? window.scrollY,
    }, accountScope);
    persist();
    window.addEventListener("scroll", persist, { passive: true });
    return () => window.removeEventListener("scroll", persist);
  }, [idsKey, sessionKey, comparison, loading, invalidIds, budget, needs, priority, analysis, accountScope]);

  useEffect(() => {
    if (loading || !comparison || restoreScroll.current === null) return;
    const top = restoreScroll.current;
    const frame = window.requestAnimationFrame(() => {
      restoreScroll.current = null;
      window.scrollTo({ top, behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, comparison]);

  const clearAnalysis = () => {
    analysisRequest.current?.abort();
    setAnalysis(null); setAnalysisError(""); setAnalyzing(false);
  };

  const items = comparison?.listings || single;
  const setIds = (next: string[]) => setParams({ ids: next.join(",") });
  const remove = (id: string) => { removeStored(id); setIds(ids.filter(value => value !== id)); };
  const reset = () => { clear(); setIds([]); };
  const analyze = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!comparison || analyzing) return;
    const parsedBudget = budget ? Number(budget) : undefined;
    if (parsedBudget !== undefined && (!Number.isFinite(parsedBudget) || parsedBudget < 1 || parsedBudget > 999999999999999)) {
      setAnalysisError("Vui lòng nhập ngân sách hợp lệ bằng đồng."); return;
    }
    const controller = new AbortController();
    analysisRequest.current?.abort(); analysisRequest.current = controller;
    setAnalyzing(true); setAnalysis(null); setAnalysisError("");
    try {
      const result = await listingComparisonAPI.analyze({ listingIds: ids, budget: parsedBudget, needs: needs.trim(), priority }, controller.signal);
      if (!controller.signal.aborted) { setComparison(result.comparison); setAnalysis(result); replace(result.comparison.listings); }
    } catch (err) {
      if (!controller.signal.aborted) setAnalysisError(err instanceof Error ? err.message : "Chưa nhận được phân tích. Hãy thử lại.");
    } finally { if (!controller.signal.aborted) setAnalyzing(false); }
  };
  const contact = async (item: MarketplaceListing) => {
    if (!isAuthenticated) { navigate("/auth", { state: { from: comparisonUrl(ids) } }); return; }
    setContactId(item.publicId); setContactError("");
    try {
      const conversation = await marketplaceAPI.openConversation(item.publicId);
      navigate("/messages?conversation=" + encodeURIComponent(conversation.publicId));
    } catch (err) { setContactError(err instanceof Error ? err.message : "Chưa thể liên hệ người bán."); }
    finally { setContactId(""); }
  };
  const recommended = items.find(item => item.publicId === analysis?.recommendedPublicId);
  const recommendedAssessment = analysis?.assessments.find(item => item.publicId === recommended?.publicId);
  const priorityNames: Record<ComparisonPriority, string> = {
    BALANCED: "Cân bằng giá mua, số km đã đi và năm sản xuất",
    PRICE: "Giá mua thấp", MILEAGE: "Số km đã đi ít", YEAR: "Xe sản xuất mới hơn", RANGE: "Đi xa hơn sau mỗi lần sạc/tiếp nhiên liệu"
  };


  return <div className="listing-comparison-page">
    {isAuthenticated && <SavedComparison disabled={loading || invalidIds || analyzing} key={user?.id} onRestore={items => {
      replace(items);
      setParams(items.length ? { ids: items.map(item => item.publicId).join(",") } : {});
    }} />}
    <div className="listing-comparison-shell">
      <Link to="/products" className="compare-back"><ArrowLeft size={16} />Khám phá phương tiện</Link>
      <header className="compare-heading">
        <div><span className="compare-eyebrow"><GitCompareArrows size={15} />MOTIONX · SO SÁNH XE TÍCH HỢP AI</span>
          <h1>So sánh xe, chọn dễ hơn.</h1><p>Đối chiếu thông số và để AI phân tích xe phù hợp với ngân sách, nhu cầu của bạn.</p></div>
        <div className="compare-heading__actions"><button type="button" className="compare-secondary" onClick={() => setChooserOpen(true)} disabled={ids.length >= 3}><Plus size={17} />Thêm xe ({ids.length}/3)</button>
          {ids.length > 0 && <button type="button" className="compare-text-button" onClick={reset}>Bỏ tất cả</button>}</div>
      </header>

      {invalidIds ? <div role="alert" className="compare-alert">Liên kết cần chứa tối đa 3 ID tin đăng hợp lệ, không trùng nhau. <button onClick={reset} className="compare-text-button">Chọn lại xe</button></div>
        : error ? <div role="alert" className="compare-alert"><p>{error} Tin có thể đã được bán, ẩn hoặc ngừng giao dịch.</p>
          <div className="compare-inline-actions"><button onClick={() => setReload(value => value + 1)} className="compare-secondary">Thử lại</button><button onClick={reset} className="compare-text-button">Chọn lại xe</button></div></div>
        : loading ? <div className="compare-empty" role="status"><LoaderCircle className="compare-spinner" /><p>Đang lấy thông tin mới nhất của các tin đăng...</p></div>
        : <>
          {items.length === 0 ? <section className="compare-empty"><GitCompareArrows size={44} /><h2>Bạn đang cân nhắc những chiếc xe nào?</h2><p>Chọn 2–3 tin đăng thực tế để bắt đầu so sánh.</p>
            <button type="button" className="compare-primary" onClick={() => setChooserOpen(true)}><Plus size={18} />Chọn xe để so sánh</button></section>
          : <section className="compare-table-section" aria-label="Bảng so sánh thông số">
            <div className="compare-section-title"><h2>So sánh từng tiêu chí</h2><span>{items.length} xe · Thông tin do người bán cung cấp</span></div>
            <div className="compare-legend"><span><Check size={19} />Ô xanh có dấu ✓ = có lợi hơn ở tiêu chí này</span><p>Ví dụ: giá thấp hơn, số km ít hơn hoặc năm sản xuất mới hơn. Đây chưa phải kết luận xe có chất lượng tốt hơn.</p></div>
            <p className="compare-scroll-hint">Vuốt ngang để xem các xe cạnh nhau.</p>
            <div className="compare-table-scroll" role="region" aria-label="Bảng thông số phương tiện, có thể cuộn ngang" tabIndex={0}>
              <table className="listing-compare-table" style={{ minWidth: items.length === 3 ? 1200 : 900 }}>
                <caption className="sr-only">Thông số và giá đăng bán của các phương tiện đã chọn. Ô xanh đánh dấu giá hoặc số km thấp hơn, năm sản xuất mới hơn.</caption>
                <thead><tr><th scope="col" className="compare-table-label"><GitCompareArrows size={28} /><p>Tiêu chí<br />so sánh</p><span>Đọc theo từng hàng để thấy khác biệt giữa các xe.</span></th>
                  {items.map((item, index) => <th scope="col" key={item.publicId} className={item.publicId === recommended?.publicId ? "compare-column-recommended" : ""}><div className="compare-vehicle">
                    <div className="compare-vehicle__labels"><span className="compare-vehicle__number">Xe {index + 1}</span>
                    {item.publicId === recommended?.publicId && <span className="compare-recommended-badge"><Check size={15} />{analysis?.aiUsed ? "AI gợi ý lựa chọn" : "Gợi ý theo ưu tiên"}</span>}</div>
                    <button className="compare-remove" type="button" aria-label={"Bỏ " + item.title + " khỏi bảng so sánh"} onClick={() => remove(item.publicId)}><X size={17} /></button>
                    <Link to={"/listing/" + item.publicId} className="compare-vehicle__image"><VehicleImage listing={item} /></Link>
                    <p className="compare-vehicle__condition">{conditionNames[item.condition]}</p>
                    <Link to={"/listing/" + item.publicId} className="compare-vehicle__title">{item.title}</Link>
                    <strong className="compare-vehicle__price">{item.price > 0 ? money(item.price) : "Giá thỏa thuận"}</strong>
                    <div className="compare-vehicle__actions"><Link to={"/listing/" + item.publicId}>Xem tin<ArrowRight size={17} /></Link>
                      <button type="button" onClick={() => void contact(item)} disabled={!!contactId}><MessageCircle size={17} />{contactId === item.publicId ? "Đang mở..." : "Liên hệ"}</button></div>
                  </div></th>)}</tr></thead>
                <tbody>{rows.map(row => <tr key={row.label}><th scope="row">{row.label}</th>
                  {items.map(item => {
                    const benefit = advantageLabel(row.metric, item, items);
                    const value = row.value(item);
                    return <td key={item.publicId} className={benefit ? "compare-cell-advantage" : value === unknown ? "compare-cell-unknown" : ""}>
                      <span className="compare-cell-value">{value}</span>
                      {benefit && <span className="compare-benefit-label"><Check size={17} aria-hidden="true" />{benefit}</span>}
                    </td>;
                  })}</tr>)}</tbody>
              </table>
            </div>
            {contactError && <p role="alert" className="compare-alert">{contactError}</p>}
          </section>}

          {items.length === 1 && <div className="compare-add-banner"><Plus size={22} /><div><strong>Thêm ít nhất một xe nữa</strong><p>Bảng sẽ hiển thị chênh lệch và mở tư vấn AI khi có 2–3 tin.</p></div><button className="compare-secondary" onClick={() => setChooserOpen(true)}>Chọn thêm xe</button></div>}
          {comparison && <>
            <section className="compare-quick-summary" aria-label="Chênh lệch được tính từ tin đăng">
              <div className="compare-section-title"><h2>Nhìn nhanh: xe nào có lợi thế?</h2><span>Chênh lệch tính từ các xe bạn chọn</span></div>
              <div className="compare-differences">{comparison.differences.map(pair => <article key={pair.leftId + pair.rightId}>
                <h3>Xe {items.findIndex(item => item.publicId === pair.leftId) + 1} và xe {items.findIndex(item => item.publicId === pair.rightId) + 1}</h3>
                <dl>{pairInsights(pair, items).map(insight => <div key={insight.key} className={insight.winnerId && pair.sameCategory ? "compare-insight-winner" : ""}>
                  <dt>{insight.label}</dt><dd>{insight.winnerId && pair.sameCategory && <Check size={19} />}<strong>{insight.value}</strong></dd>
                  <p>{insight.winnerId ? <><span className="compare-insight-vehicle">Xe {items.findIndex(item => item.publicId === insight.winnerId) + 1}</span>{insight.detail}</> : insight.detail}</p>
                </div>)}</dl>
                {!pair.sameCategory && <p>Các xe thuộc loại khác nhau. Hãy cân nhắc mục đích sử dụng trước khi chọn.</p>}
              </article>)}</div>
            </section>
            <section className="compare-ai" aria-labelledby="compare-ai-title">
              <div className="compare-ai__intro"><span className="compare-ai__icon"><Sparkles size={25} /></span><div><span className="compare-eyebrow">TƯ VẤN LỰA CHỌN BẰNG AI</span><h2 id="compare-ai-title">AI phân tích và gợi ý xe phù hợp</h2><p>Cho AI biết điều bạn ưu tiên. Giá thấp hơn chưa chắc là lựa chọn phù hợp nhất.</p></div></div>
              <form onSubmit={analyze} className="compare-ai__form">
                <div className="compare-ai__fields"><label>Ngân sách tối đa (đồng)<input type="number" inputMode="numeric" min="1" max="999999999999999" step="1" value={budget} onChange={event => { clearAnalysis(); setBudget(event.target.value); }} placeholder="Ví dụ: 450000000" disabled={analyzing} /></label>
                  <label>Ưu tiên của bạn<select value={priority} onChange={event => { clearAnalysis(); setPriority(event.target.value as ComparisonPriority); }} disabled={analyzing}>
                    <option value="BALANCED">Cân bằng giá, số km và đời xe</option><option value="PRICE">Chi phí mua ban đầu</option><option value="MILEAGE">Số km đã đi thấp</option><option value="YEAR">Năm sản xuất mới hơn</option><option value="RANGE">Tầm hoạt động công bố</option>
                  </select></label></div>
                <label>Bạn dự định sử dụng xe như thế nào?<textarea rows={3} maxLength={1500} value={needs} onChange={event => { clearAnalysis(); setNeeds(event.target.value); }} placeholder="Ví dụ: Đi làm trong thành phố, thường đi 2 người và muốn tiết kiệm chi phí mua ban đầu." disabled={analyzing} /></label>
                <div className="compare-ai__submit"><p>Gợi ý dựa trên thông tin người bán cung cấp. Những điểm chưa rõ sẽ được nhắc để bạn kiểm tra trước khi mua.</p>
                  <button type="submit" className="compare-primary" disabled={analyzing}>{analyzing ? <LoaderCircle size={18} className="compare-spinner" /> : <Sparkles size={18} />}{analyzing ? "AI đang phân tích..." : analysis ? "Phân tích lại bằng AI" : "Phân tích bằng AI"}</button></div>
              </form>
            </section>
            {analyzing && <p role="status" className="compare-loading-analysis"><LoaderCircle className="compare-spinner" size={18} />AI đang phân tích thông số và nhu cầu của bạn...</p>}
            {analysisError && <p role="alert" className="compare-alert">{analysisError} Bạn vẫn có thể xem bảng thông số và thử phân tích lại.</p>}
            {analysis && <section className="compare-analysis" aria-label="Kết quả phân tích" aria-live="polite">
              <div className={"compare-analysis__status " + (analysis.aiUsed ? "is-ai" : "is-fallback")}><Sparkles size={22} /><p><strong>{analysis.aiUsed ? "AI đã so sánh xong các xe của bạn" : "Gợi ý từ thông tin so sánh"}</strong>{analysis.aiUsed ? "Dưới đây là xe được gợi ý, lý do lựa chọn và những điểm bạn cần kiểm tra trước khi mua." : "AI tạm thời chưa kết nối. Gợi ý dưới đây chỉ dựa trên ưu tiên bạn chọn, chưa xét nội dung mô tả nhu cầu."}</p></div>
              <article className={"compare-recommendation " + (recommended ? "has-recommendation" : "")}>
                <div className="compare-recommendation__heading"><span className="compare-recommendation__icon">{recommended ? <Check size={28} /> : <Search size={28} />}</span>
                  <div><p>{recommended ? analysis.aiUsed ? "AI gợi ý bạn ưu tiên xem chiếc xe này" : "Xe đáng cân nhắc theo ưu tiên bạn chọn" : "Chưa đủ cơ sở để chọn một xe"}</p>
                    <h2>{recommended?.title || "Hãy xác nhận thêm thông tin trước khi quyết định"}</h2></div></div>
                <p className="compare-recommendation__context">Bạn ưu tiên: <strong>{priorityNames[priority]}</strong>{budget ? <> · Ngân sách: <strong>{money(Number(budget))}</strong></> : null}</p>
                {needs.trim() && <p className="compare-recommendation__needs"><strong>Nhu cầu của bạn:</strong> {needs.trim()}</p>}
                <div className="compare-recommendation__body">
                  {recommended && <div className="compare-recommendation__vehicle"><VehicleImage listing={recommended} /><strong>{recommended.price > 0 ? money(recommended.price) : "Cần hỏi giá người bán"}</strong>
                    <span>Giá người bán đang chào</span></div>}
                  <div className="compare-recommendation__reasons"><h3>{recommended ? "Vì sao nên cân nhắc xe này?" : "Bạn cần cân nhắc thêm điều gì?"}</h3>
                    <TextList values={analysis.recommendationReasons} />
                    {recommendedAssessment && <div className="compare-recommendation__check"><h3>Trước khi mua, hãy hỏi người bán về:</h3><TextList values={recommendedAssessment.missingData} /></div>}
                    {recommended && <div className="compare-recommendation__actions"><Link to={"/listing/" + recommended.publicId} className="compare-primary">Xem chi tiết xe này<ArrowRight size={18} /></Link>
                      <button type="button" className="compare-secondary" onClick={() => void contact(recommended)} disabled={!!contactId}><MessageCircle size={18} />Liên hệ người bán</button></div>}
                    {contactError && <p role="alert" className="compare-alert">{contactError}</p>}
                  </div>
                </div>
              </article>
              <div className="compare-assessments">{analysis.assessments.map(item => <article key={item.publicId} className={item.publicId === recommended?.publicId ? "compare-assessment-recommended" : ""}>
                <span className="compare-assessment-number">Xe {items.findIndex(listing => listing.publicId === item.publicId) + 1}</span>
                {item.publicId === recommended?.publicId && <span className="compare-recommended-badge"><Check size={16} />Xe được gợi ý</span>}
                <h3>{items.find(listing => listing.publicId === item.publicId)?.title}</h3>
                <h4 className="compare-pro-label"><Check size={19} />Điểm có lợi cho bạn</h4><TextList values={item.advantages} empty="Chưa có lợi thế nổi bật từ dữ liệu hiện có." />
                <h4 className="compare-con-label">Điểm cần cân nhắc</h4><TextList values={item.limitations} empty="Chưa thấy điểm bất lợi từ thông tin hiện có. Bạn vẫn cần kiểm tra xe thực tế." />
                <div className="compare-missing"><h4>Cần hỏi thêm người bán</h4><TextList values={item.missingData} /></div>
              </article>)}</div>
              <div className="compare-caveats"><h3>Nhớ kiểm tra trước khi chốt mua</h3><TextList values={analysis.caveats} /></div>
            </section>}

          </>}
        </>}
      {chooserOpen && <ListingChooser ids={ids} onClose={() => setChooserOpen(false)} onAdd={item => {
        if (ids.length >= 3 || ids.includes(item.publicId)) return;
        setIds([...ids, item.publicId]); setChooserOpen(false);
      }} />}
    </div>
  </div>;
}

function TextList({ values, empty }: { values: string[]; empty?: string }) {
  return values.length ? <ul>{values.map(text => <li key={text}>{customerComparisonText(text)}</li>)}</ul> : empty ? <p className="compare-muted">{empty}</p> : null;
}
function ListingChooser({ ids, onClose, onAdd }: { ids: string[]; onClose: () => void; onAdd: (item: MarketplaceListing) => void }) {
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    let active = true;
    void marketplaceAPI.listings().then(items => { if (active) setListings(items); })
      .catch(() => { if (active) setError("Không tải được danh sách xe. Hãy đóng và thử lại."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; element?.close(); };
  }, []);
  const keyword = search.toLocaleLowerCase("vi-VN").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const visible = listings.filter(item => !ids.includes(item.publicId) && (item.title + " " + item.province).toLocaleLowerCase("vi-VN").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").includes(keyword));
  return <dialog ref={dialog} className="compare-chooser" aria-labelledby="comparison-chooser-title" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="compare-chooser__header"><div><span className="compare-eyebrow">CHỌN TỪ TIN ĐĂNG THỰC TẾ</span><h2 id="comparison-chooser-title">Thêm xe để so sánh</h2></div><button type="button" onClick={onClose} aria-label="Đóng chọn xe"><X size={22} /></button></div>
    <label className="compare-chooser__search"><Search size={19} /><input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Tìm theo tên xe, khu vực..." aria-label="Tìm xe để so sánh" /></label>
    {loading ? <p role="status" className="compare-empty">Đang tải tin đăng...</p> : error ? <p role="alert" className="compare-alert">{error}</p>
      : <div className="compare-chooser__list">{visible.map(item => <button key={item.publicId} type="button" onClick={() => onAdd(item)} disabled={ids.length >= 3}><VehicleImage listing={item} />
        <span><strong>{item.title}</strong><small>{item.province}</small><b>{item.price > 0 ? money(item.price) : "Giá thỏa thuận"}</b></span><Plus size={20} /></button>)}
        {visible.length === 0 && <p className="compare-empty">Không có tin đăng phù hợp.</p>}</div>}
  </dialog>;
}
