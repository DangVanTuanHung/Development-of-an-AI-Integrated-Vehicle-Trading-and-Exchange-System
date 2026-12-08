import { useState } from "react";
import { Text, View } from "react-native";
import { marketplaceSellerReviewTags, type MarketplaceSellerProfile, type MarketplaceSellerReviewInput } from "../../shared-code/src/utils/marketplaceSellerProfile";
import { Action, Choices, Input, ui } from "./ui";

type Props = {
  profile: MarketplaceSellerProfile;
  busy: boolean;
  submit: (review: MarketplaceSellerReviewInput) => Promise<boolean>;
};

const ratings = [5, 4, 3, 2, 1].map(value => ({ value: String(value), label: value + " sao" }));

export default function SellerProfileReviews({ profile, busy, submit }: Props) {
  const [transaction, setTransaction] = useState("");
  const [rating, setRating] = useState("5");
  const [tag, setTag] = useState("");
  const [comment, setComment] = useState("");
  const [filter, setFilter] = useState("");
  const selected = profile.reviewableTransactions.find(item => item.kind + ":" + item.publicId === transaction);
  const reviews = profile.reviews.filter(review => !filter || String(review.rating) === filter);

  const send = async () => {
    if (!selected || comment.trim().length < 10) return;
    if (await submit({ transactionPublicId: selected.publicId, kind: selected.kind, rating: Number(rating), tag: tag || undefined, comment: comment.trim() })) {
      setTransaction("");
      setRating("5");
      setTag("");
      setComment("");
      setFilter("");
    }
  };
  return <>
    <Text style={ui.heading}>Đánh giá người bán</Text>
    {profile.reviewableTransactions.length > 0 && <View style={ui.card}>
      <Choices label="Giao dịch đã hoàn tất" value={transaction} onChange={setTransaction} options={profile.reviewableTransactions.map(item => ({
        value: item.kind + ":" + item.publicId,
        label: (item.kind === "EXCHANGE" ? "Đổi xe · " : "Mua xe · ") + item.listingTitle,
      }))} />
      <Choices label="Số sao" value={rating} onChange={setRating} options={ratings} />
      <Choices label="Nhãn nhận xét" value={tag} onChange={setTag} options={[{ value: "", label: "Không chọn" }, ...marketplaceSellerReviewTags.map(value => ({ value, label: value }))]} />
      <Input label="Nhận xét (ít nhất 10 ký tự)" value={comment} multiline maxLength={2000} onChangeText={setComment} />
      <Action title="Gửi đánh giá" disabled={busy || !selected || comment.trim().length < 10} onPress={() => void send()} />
    </View>}
    {profile.reviews.length > 0 && <Choices label="Lọc đánh giá" value={filter} onChange={setFilter} options={[{ value: "", label: "Tất cả" }, ...ratings]} />}
    {reviews.map(review => <View key={review.publicId} style={ui.card}>
      <Text style={ui.label}>{review.reviewerName} · {review.rating}/5 sao</Text>
      <Text style={ui.muted}>{[review.listingTitle, review.tag, new Date(review.createdAt).toLocaleDateString("vi-VN")].filter(Boolean).join(" · ")}</Text>
      {!!review.comment && <Text style={ui.text}>{review.comment}</Text>}
    </View>)}
    {!reviews.length && <Text style={ui.muted}>{profile.reviews.length ? "Không có đánh giá phù hợp." : "Chưa có đánh giá."}</Text>}
  </>;
}
