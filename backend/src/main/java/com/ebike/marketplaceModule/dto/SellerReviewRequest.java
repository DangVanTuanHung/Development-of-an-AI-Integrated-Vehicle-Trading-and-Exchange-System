package com.ebike.marketplaceModule.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record SellerReviewRequest(
    @NotNull UUID transactionPublicId,
    @NotBlank String kind,
    @Min(1) @Max(5) int rating,
    String tag,
    @NotBlank @Size(min = 10, max = 2000) String comment
) {}
