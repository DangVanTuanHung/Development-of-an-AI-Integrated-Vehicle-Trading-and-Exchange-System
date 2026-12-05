package com.ebike.marketplaceModule.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ListingReportRequest(
    @NotBlank String reasonCode,
    @NotBlank @Size(min = 10, max = 2000) String details,
    @Size(max = 1000) String evidenceUrl
) {}
