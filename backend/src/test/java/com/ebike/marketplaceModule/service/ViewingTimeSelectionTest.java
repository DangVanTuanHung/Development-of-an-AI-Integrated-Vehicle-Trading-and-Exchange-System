package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.ViewingDtos.AdjustmentInput;
import com.ebike.marketplaceModule.dto.ViewingDtos.MeetingLocationInput;
import com.ebike.marketplaceModule.dto.ViewingDtos.LocationInput;
import com.ebike.marketplaceModule.service.ViewingPlanner.Slot;
import com.ebike.marketplaceModule.service.ViewingPlanner.Busy;
import com.ebike.notificationModule.service.NotificationStreamService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;

class ViewingTimeSelectionTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final UserRepository users = mock(UserRepository.class);
    private final ViewingStore store = spy(new ViewingStore(jdbc, users, mock(NotificationStreamService.class)));
    private final UUID id = UUID.randomUUID();
    private final Instant start = Instant.now().plus(Duration.ofDays(2)).truncatedTo(java.time.temporal.ChronoUnit.MINUTES);
    private final Instant end = start.plus(Duration.ofHours(1));
    private final Map<String,Object> row = new HashMap<>();

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setup() {
        User buyer = new User(); buyer.setId(1L); buyer.setActive(true);
        when(users.findByUsername("buyer")).thenReturn(Optional.of(buyer));
        row.putAll(Map.of("id",10L,"public_id",id,"buyer_id",1L,"seller_id",2L,"listing_id",20L,
            "status","RENEGOTIATING","revision",3L,"duration_minutes",60L,"expires_at",Timestamp.from(start.plus(Duration.ofDays(1)))));
        when(jdbc.queryForList(contains("where public_id=? for update"),eq(id))).thenReturn(List.of(row));
        when(jdbc.queryForObject(startsWith("select status"),eq(String.class),eq(20L))).thenReturn("PUBLISHED");
        doReturn(List.of(new Slot(start,end,true))).when(jdbc).query(startsWith("select starts_at,ends_at,preferred"),any(RowMapper.class),eq(10L),anyLong());
        doReturn(Map.of("revision",4L)).when(store).detail("buyer",id);
    }

    private void negotiation(String reason) throws Exception {
        row.put("negotiation",new ObjectMapper().writeValueAsString(Map.of("reason",reason,"suggestion",
            Map.of("timeOptions",List.of(Map.of("startsAt",start.toString(),"endsAt",end.toString()))))));
    }
    private AdjustmentInput input(Instant at,long revision) {
        return new AdjustmentInput(at.atOffset(ZoneOffset.UTC),at.plus(Duration.ofHours(1)).atOffset(ZoneOffset.UTC),revision);
    }

    @ParameterizedTest
    @ValueSource(strings={"LOCATION_NOT_AGREED","TIME_ADJUSTMENT_REQUIRED"})
    void selectsAnExistingSuggestedTimeBeforeTheMeetingPlaceIsAgreed(String reason) throws Exception {
        negotiation(reason);
        assertEquals(4L,store.acceptAdjustment("buyer",id,input(start,3)).get("revision"));
        verify(jdbc).update(startsWith("update marketplace.viewing_requests set negotiation"),contains("selectedTime"),eq(10L));
        verify(jdbc,never()).update(startsWith("insert into marketplace.viewing_appointments"),any(Object[].class));
    }

    @Test void rejectsTimesNotInTheCurrentSuggestions() throws Exception {
        negotiation("LOCATION_NOT_AGREED");
        var error=assertThrows(ResponseStatusException.class,()->store.acceptAdjustment("buyer",id,input(start.plusSeconds(7200),3)));
        assertEquals(400,error.getStatusCode().value());
    }
    @Test void rejectsAnOutdatedRevision() throws Exception {
        negotiation("LOCATION_NOT_AGREED");
        assertEquals(409,assertThrows(ResponseStatusException.class,()->store.acceptAdjustment("buyer",id,input(start,2))).getStatusCode().value());
    }
    @Test void waitsForBothParticipantsBeforeSelecting() throws Exception {
        negotiation("WAITING_PARTICIPANT");
        assertEquals(409,assertThrows(ResponseStatusException.class,()->store.acceptAdjustment("buyer",id,input(start,3))).getStatusCode().value());
    }
    @Test @SuppressWarnings("unchecked") void rejectsATimeThatBecameBusy() throws Exception {
        negotiation("LOCATION_NOT_AGREED");
        doReturn(List.of(new Busy(start,end))).when(jdbc).query(
            contains("select scheduled_at, scheduled_at + interval '1 hour' from marketplace.appointments"),
            any(RowMapper.class), eq(1L), eq(2L), eq(1L), eq(2L), eq(1L), eq(2L), eq(1L), eq(2L));
        assertEquals(409,assertThrows(ResponseStatusException.class,()->store.acceptAdjustment("buyer",id,input(start,3))).getStatusCode().value());
    }
    @Test void proposingAPlaceDoesNotResubmitOrDeleteExistingAvailability() {
        when(jdbc.queryForList(startsWith("select id,label,address from marketplace.meeting_locations"),eq(22L),eq(10L)))
            .thenReturn(List.of(Map.of("id",22L,"label","Cafe","address","HCM")));
        assertEquals(4L,store.proposeLocation("buyer",id,new MeetingLocationInput(22L,null,3L)).get("revision"));
        verify(jdbc).update("update marketplace.meeting_locations set buyer_accepted=(id=?) where request_id=?",22L,10L);
        verify(jdbc,never()).update(contains("user_availability"),any(Object[].class));
        verify(jdbc).update(startsWith("insert into ebike_user.notifications"),eq(2L),eq("Có đề xuất điểm gặp mới"),contains("Cafe"),eq("/viewings?request="+id));
    }
    @Test void rejectsAStalePlaceProposalBeforeChangingConsent() {
        assertEquals(409,assertThrows(ResponseStatusException.class,()->store.proposeLocation("buyer",id,new MeetingLocationInput(22L,null,2L))).getStatusCode().value());
        verify(jdbc,never()).update(anyString(),any(Object[].class));
    }
    @Test void rejectsAPlaceFromAnotherViewingRequest() {
        assertEquals(404,assertThrows(ResponseStatusException.class,()->store.proposeLocation("buyer",id,new MeetingLocationInput(99L,null,3L))).getStatusCode().value());
        verify(jdbc,never()).update(anyString(),any(Object[].class));
    }
    @Test void rejectsNewPlacesWithoutValidCoordinates() {
        assertEquals(400,assertThrows(ResponseStatusException.class,()->store.proposeLocation("buyer",id,
            new MeetingLocationInput(null,new LocationInput("Cafe","HCM",null,null),3L))).getStatusCode().value());
    }
}
