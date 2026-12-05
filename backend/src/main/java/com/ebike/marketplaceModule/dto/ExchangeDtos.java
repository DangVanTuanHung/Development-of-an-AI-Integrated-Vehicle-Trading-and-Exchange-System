package com.ebike.marketplaceModule.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.UUID;

public final class ExchangeDtos {
    private ExchangeDtos() {}

    public enum Payer { INITIATOR, RECIPIENT, NONE }
    public record Create(@NotNull UUID offeredListingId, @NotNull UUID requestedListingId,
        @NotNull Payer payer, @NotNull @DecimalMin("0") @Digits(integer=15,fraction=0) BigDecimal amount,
        @Size(max=1000) String message) {}
    public record Counter(@NotNull Payer payer,
        @NotNull @DecimalMin("0") @Digits(integer=15,fraction=0) BigDecimal amount,
        @Size(max=1000) String message) {}
    public enum Advance { START_VIEWING, START_INSPECTION }
    public record AdvanceInput(@NotNull Advance step) {}
    public enum Confirmation { INSPECTION, PAYMENT, HANDOVER }
    public record Confirm(@NotNull Confirmation kind) {}
    public record Note(@NotBlank @Size(max=1000) String reason) {}
    public record CancellationDecision(boolean accept) {}
}
