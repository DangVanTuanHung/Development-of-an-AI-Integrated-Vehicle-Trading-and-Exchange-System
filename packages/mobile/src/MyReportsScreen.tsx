import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import {
  listingReportEvidenceUrl, listingReportReasonLabels, listingReportResolutionLabels, listingReportStatusLabels,
  type MarketplaceListingReport,
} from "../../shared-code/src/utils/marketplaceListingReport";
import { request } from "./api";
import { Action, Choices, ErrorNotice, Loading, Screen, errorMessage, ui } from "./ui";

const publicStatuses = new Set(["PUBLISHED", "RESERVED", "SOLD", "EXCHANGED"]);

export default function MyReportsScreen({ token, reportId, openListing }: { token: string; reportId?: string; openListing: (id: string) => void }) {
  const [reports, setReports] = useState<MarketplaceListingReport[]>([]);
  const [status, setStatus] = useState("");
  const [highlight, setHighlight] = useState(reportId);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void request<MarketplaceListingReport[]>("/marketplace/reports/mine", token, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setReports(data); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, version]);

  const selected = reports.find(report => String(report.id) === highlight);
  const others = reports.filter(report => report !== selected && (!status || report.status === status));
  const shown = selected ? [selected, ...others] : others;
  const missing = highlight && !loading && !error && !selected;
  return <Screen title="Báo cáo của tôi">
    <Choices label="Trạng thái báo cáo" value={status} onChange={value => { setStatus(value); setHighlight(undefined); }}
      options={[{ value: "", label: "Tất cả" }, ...Object.entries(listingReportStatusLabels).map(([value, label]) => ({ value, label }))]} />
    <Action title="Làm mới báo cáo" secondary disabled={loading} onPress={() => setVersion(value => value + 1)} />
    <ErrorNotice text={error} />
    {loading && <Loading text="Đang tải báo cáo..." />}
    {missing ? <Text style={ui.muted}>Không tìm thấy báo cáo trong tài khoản này.</Text> : null}
    {!loading && !error && !shown.length && <Text style={ui.muted}>{reports.length ? "Không có báo cáo theo trạng thái đã chọn." : "Bạn chưa gửi báo cáo nào."}</Text>}
    {shown.map(report => {
      const evidence = listingReportEvidenceUrl(report.evidenceUrl);
      return <View key={report.id} style={ui.card}>
        {report === selected && <Text style={ui.label}>Báo cáo đang xem</Text>}
        <Text style={ui.heading}>{report.listingTitle}</Text>
        <Text style={ui.muted}>#{report.id} · {new Date(report.createdAt).toLocaleString("vi-VN")} · {listingReportStatusLabels[report.status]}</Text>
        <Text style={ui.label}>{listingReportReasonLabels[report.reasonCode] || "Lý do khác"}</Text>
        <Text style={ui.text}>{report.details}</Text>
        {report.status !== "OPEN" && <>
          <Text style={ui.label}>{report.resolution ? listingReportResolutionLabels[report.resolution] : "Kết quả xử lý"}</Text>
          {!!report.resolutionNote && <Text style={ui.text}>{report.resolutionNote}</Text>}
          {!!report.resolvedAt && <Text style={ui.muted}>Xử lý lúc {new Date(report.resolvedAt).toLocaleString("vi-VN")}</Text>}
        </>}
        {evidence && <Action title="Mở chứng cứ đã gửi" secondary onPress={() => void Linking.openURL(evidence).catch(() => setError("Không mở được liên kết bằng chứng."))} />}
        {publicStatuses.has(report.listingStatus) && <Action title="Xem tin đăng" secondary onPress={() => openListing(report.listingPublicId)} />}
      </View>;
    })}
  </Screen>;
}
