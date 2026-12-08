package com.ebike.marketplaceModule.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record ListingComparisonRequest(
    @NotNull @Size(min = 2, max = 3) List<@NotNull UUID> listingIds,
    @DecimalMin("1") @Digits(integer = 15, fraction = 2) BigDecimal budget,
    @Size(max = 1500) String needs,
    Priority priority
) {
    public enum Priority { BALANCED, PRICE, MILEAGE, YEAR, RANGE }
}
