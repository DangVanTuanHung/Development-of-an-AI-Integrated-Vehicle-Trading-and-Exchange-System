package com.ebike.marketplaceModule.dto;

import java.time.Instant;

public record SellerSummaryResponse(
    boolean verified,
    long soldCount,
    long activeCount,
    Integer responseRate,
    long responseSampleSize,
    Instant lastReplyAt,
    Double averageRating,
    long reviewCount
) {}
