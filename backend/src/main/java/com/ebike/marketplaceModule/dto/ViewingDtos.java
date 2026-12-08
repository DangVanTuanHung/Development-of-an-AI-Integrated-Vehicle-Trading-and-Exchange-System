package com.ebike.marketplaceModule.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class ViewingDtos {
    private ViewingDtos() {}
    public record SlotInput(@NotNull OffsetDateTime startsAt, @NotNull OffsetDateTime endsAt, boolean preferred) {}
    public record LocationInput(@NotBlank @Size(max=100) String label, @NotBlank @Size(max=300) String address,
        Double latitude, Double longitude) {}
    public record MeetingSuggestionInput(@NotNull Long buyerLocationId, @NotNull Long sellerLocationId) {}
    public record MeetingLocationInput(Long locationId, @Valid LocationInput location, @NotNull Long revision) {
        @AssertTrue(message="Chọn một địa điểm đã có hoặc gửi một địa điểm mới.")
        public boolean isValidSelection() { return (locationId==null)!=(location==null); }
    }
    public record AvailabilityInput(
        @NotNull @Size(min=1,max=12) List<@NotNull @Valid SlotInput> slots,
        @NotNull @Size(max=8) List<@NotNull @Valid LocationInput> locations,
        @NotNull @Size(max=16) List<@NotNull Long> acceptedLocationIds,
        @AssertTrue boolean shareLocations) {}
    public record CreateInput(@NotNull UUID listingId, @Min(15) @Max(180) int durationMinutes,
        @NotNull @Valid AvailabilityInput availability, @Size(max=1000) String note) {}
    public enum Decision { ACCEPT, REJECT }
    public enum Reason { TIME, TOO_FAR, UNEXPECTED, EARLIER, LOCATION, BOTH, STOP, OTHER }
    public record ResponseInput(@NotNull Decision decision, Reason reason, @Size(max=1000) String note) {}
    public enum Outcome { COMPLETED, NO_SHOW }
    public record OutcomeInput(@NotNull Outcome outcome, @Size(max=1000) String note) {}
    public record NoteInput(@NotBlank @Size(max=1000) String note) {}
    public enum NegotiationStrategy { BALANCED, NEXT_WEEK, NEXT_MONTH }
    public record NegotiationInput(@NotNull NegotiationStrategy strategy,@Size(max=500) String note) {}
    public record AdjustmentInput(@NotNull OffsetDateTime startsAt,@NotNull OffsetDateTime endsAt,@NotNull Long revision) {}
    public record ManualInput(@NotNull OffsetDateTime startsAt, @NotNull Long locationId) {}
}
