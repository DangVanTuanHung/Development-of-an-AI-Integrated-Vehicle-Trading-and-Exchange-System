package com.ebike.marketplaceModule.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record SellerProfileResponse(
    long id,
    String name,
    String avatarUrl,
    LocalDate memberSince,
    String listingLocation,
    SellerSummaryResponse summary,
    boolean following,
    long followerCount,
    List<ListingCard> listings,
    List<ReviewCard> reviews,
    List<ReviewableTransaction> reviewableTransactions
) {
    public record ListingCard(UUID publicId, String title, BigDecimal price, String status,
                              String imageUrl, String province, String district, Instant publishedAt) {}
    public record ReviewCard(UUID publicId, String reviewerName, String reviewerAvatarUrl,
                             int rating, String tag, String comment, String listingTitle, Instant createdAt) {}
    public record ReviewableTransaction(UUID publicId, String kind, String listingTitle) {}
}
