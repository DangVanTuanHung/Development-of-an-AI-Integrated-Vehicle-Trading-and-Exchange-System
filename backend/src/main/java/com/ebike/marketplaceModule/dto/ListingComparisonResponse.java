package com.ebike.marketplaceModule.dto;

import com.ebike.marketplaceModule.service.ListingValuationService.Valuation;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record ListingComparisonResponse(
    List<ListingResponse> listings,
    List<Difference> differences,
    List<MarketPrice> marketPrices
) {
    // Differences are right minus left; null means a value was not provided.
    public record Difference(UUID leftId, UUID rightId, BigDecimal priceDifference,
        Long mileageDifference, Integer yearDifference, boolean sameCategory) {}
    public record MarketPrice(UUID publicId, Valuation valuation) {}
    public record Assessment(UUID publicId, List<String> advantages, List<String> limitations,
        List<String> missingData) {}
    public record Analysis(ListingComparisonResponse comparison, boolean aiUsed, String statusMessage,
        UUID recommendedPublicId, List<String> recommendationReasons, List<Assessment> assessments,
        List<String> highlights, List<String> caveats) {}
}
