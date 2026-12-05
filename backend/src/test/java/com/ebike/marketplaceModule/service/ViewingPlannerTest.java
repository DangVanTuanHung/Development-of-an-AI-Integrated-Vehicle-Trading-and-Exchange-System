package com.ebike.marketplaceModule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.ebike.chatbotModule.service.GeminiChatClient;
import com.ebike.marketplaceModule.service.ViewingPlanner.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class ViewingPlannerTest {
    private final ViewingPlanner planner=new ViewingPlanner();
    private final Instant now=Instant.parse("2026-11-10T00:00:00Z");
    private Instant at(int hour){return now.plus(Duration.ofDays(1)).plus(Duration.ofHours(hour));}
    private Context context(List<Slot> buyer,List<Slot> seller,List<Place> places,List<Busy> busy,List<Rejected> rejected) {
        return new Context(UUID.randomUUID(),1,0,60,buyer,seller,places,busy,rejected);
    }
    private Context standard() {
        return context(List.of(new Slot(at(1),at(5),true)),List.of(new Slot(at(2),at(4),true)),
            List.of(new Place(1,"Café"),new Place(2,"Showroom")),List.of(),List.of());
    }
    @Test void findsActualIntersectionAndNeverExtendsOutsideAvailability() {
        var c=standard();var result=planner.candidates(c,now);
        assertEquals(6,result.size());
        assertTrue(result.stream().allMatch(p->!p.start().isBefore(at(2))&&!p.end().isAfter(at(4))));
        assertTrue(result.stream().allMatch(p->Duration.between(p.start(),p.end()).toMinutes()==60));
        assertTrue(result.get(0).reasonIds().contains("PREFERRED_BOTH"));
    }
    @Test void returnsNoInventedTimeOrPlaceWhenInputsDoNotIntersect() {
        assertTrue(planner.candidates(context(List.of(new Slot(at(1),at(2),false)),List.of(new Slot(at(3),at(4),false)),List.of(new Place(1,"A")),List.of(),List.of()),now).isEmpty());
        assertTrue(planner.candidates(context(standard().buyer(),standard().seller(),List.of(),List.of(),List.of()),now).isEmpty());
        assertTrue(planner.candidates(context(List.of(),standard().seller(),standard().places(),List.of(),List.of()),now).isEmpty());
    }
    @Test void excludesBusyIntervalsButAllowsAdjacentAppointments() {
        var c=standard();
        var result=planner.candidates(context(c.buyer(),c.seller(),c.places(),List.of(new Busy(at(2),at(3))),List.of()),now);
        assertTrue(result.stream().allMatch(p->!p.start().isBefore(at(3))));
        assertFalse(ViewingPlanner.overlaps(at(1),at(2),at(2),at(3)));
        assertTrue(ViewingPlanner.overlaps(at(1),at(3),at(2),at(4)));
    }
    @Test void declinesForTimeExcludeAllLocationsOfThatTime() {
        var c=standard();
        var result=planner.candidates(context(c.buyer(),c.seller(),c.places(),List.of(),List.of(new Rejected(at(2),at(3),1,"TIME"))),now);
        assertTrue(result.stream().allMatch(p->!p.start().isBefore(at(3))));
    }
    @Test void declinesForLocationKeepSameTimeAtAnotherAcceptedPlace() {
        var c=standard();
        var result=planner.candidates(context(c.buyer(),c.seller(),c.places(),List.of(),List.of(new Rejected(at(2),at(3),1,"TOO_FAR"))),now);
        assertTrue(result.stream().allMatch(p->p.locationId()==2));
        assertEquals(at(2),result.get(0).start());
    }
    @Test void earlierRequestOnlyKeepsEarlierOptionsAndPastIsNeverSuggested() {
        var c=standard();
        var result=planner.candidates(context(c.buyer(),c.seller(),c.places(),List.of(),List.of(new Rejected(at(3),at(4),1,"EARLIER"))),now);
        assertTrue(result.stream().allMatch(p->p.start().isBefore(at(3))));
        assertTrue(planner.candidates(c,at(5)).isEmpty());
    }
    @Test void duplicateAvailabilityDoesNotDuplicateCandidatesAndOnlyEightGoToAI() {
        var c=standard();
        var slots=new ArrayList<>(c.buyer());slots.addAll(c.buyer());
        var result=planner.candidates(context(slots,c.seller(),c.places(),List.of(),List.of()),now);
        assertEquals(6,result.size());
        var many=planner.candidates(context(List.of(new Slot(at(0),at(12),false)),List.of(new Slot(at(0),at(12),false)),c.places(),List.of(),List.of()),now);
        assertEquals(8,many.size());assertEquals(8,many.stream().map(Candidate::id).distinct().count());
    }
    @Test void priorityAffectsOrderWithoutInventingAvailability() {
        var c=context(List.of(new Slot(at(1),at(2),false),new Slot(at(4),at(5),true)),
            List.of(new Slot(at(1),at(5),true)),List.of(new Place(1,"A")),List.of(),List.of());
        assertEquals(at(4),planner.candidates(c,now).get(0).start());
    }
    @Test void timezoneOffsetsRepresentTheSameInstant() {
        assertEquals(OffsetDateTime.parse("2026-11-11T09:00:00+07:00").toInstant(),OffsetDateTime.parse("2026-11-11T02:00:00Z").toInstant());
    }
    @Test void availabilityAndSuggestionsMayCrossVietnamCalendarDays() {
        Instant start=Instant.parse("2026-11-14T16:30:00Z"); // 23:30 in Vietnam
        Context c=context(List.of(new Slot(start,start.plusSeconds(10800),false)),
            List.of(new Slot(start,start.plusSeconds(10800),false)),List.of(new Place(1,"A")),List.of(),List.of());
        var candidates=planner.candidates(c,now);
        assertTrue(candidates.stream().anyMatch(p->p.start().equals(start) && p.end().equals(start.plusSeconds(3600))));
        assertTrue(planner.adjustments(c,now).stream().anyMatch(p->p.start().equals(start) && p.end().equals(start.plusSeconds(3600))));
    }

    private ViewingSchedulingService aiService(GeminiChatClient ai,ViewingStore store) {
        return new ViewingSchedulingService(store,planner,ai,new ObjectMapper().findAndRegisterModules());
    }
    @Test void AISelectionMustUseExistingCandidatesAndReasons() throws Exception {
        var service=aiService(mock(GeminiChatClient.class),mock(ViewingStore.class));var candidates=planner.candidates(standard(),now);
        var ranked=service.validate("{\"orderedCandidateIds\":[\"slot-1\"],\"reasons\":[{\"candidateId\":\"slot-1\",\"evidenceIds\":[\"LOCATION\"]}]}",candidates);
        assertEquals(candidates.get(1).start(),ranked.get(0).start());
        assertTrue(ranked.get(0).reasonIds().containsAll(List.of("OVERLAP","DURATION","LOCATION","NO_CONFLICT")));
        for(String invalid:List.of(
            "{\"orderedCandidateIds\":[\"made-up\"],\"reasons\":[]}",
            "{\"orderedCandidateIds\":[\"slot-0\",\"slot-0\"],\"reasons\":[]}",
            "{\"orderedCandidateIds\":[\"slot-0\"],\"reasons\":[{\"candidateId\":\"slot-0\",\"evidenceIds\":[\"INVENTED_DISTANCE\"]}]}",
            "{\"orderedCandidateIds\":[],\"reasons\":[]}", "null","{invalid"))
            assertThrows(Exception.class,()->service.validate(invalid,candidates));
    }
    @Test void providerFailureOnlyPublishesValidSuggestionsAndCannotConfirm() {
        var store=mock(ViewingStore.class);var ai=mock(GeminiChatClient.class);UUID id=UUID.randomUUID();
        Context c=new Context(id,2,0,60,List.of(new Slot(Instant.now().plusSeconds(3600),Instant.now().plusSeconds(18000),false)),
            List.of(new Slot(Instant.now().plusSeconds(3600),Instant.now().plusSeconds(18000),false)),List.of(new Place(1,"A")),List.of(),List.of());
        when(store.detail("buyer",id)).thenReturn(Map.of("status","PENDING_AVAILABILITY","locations",List.of(Map.of("buyerAccepted",true,"sellerAccepted",true))));
        when(store.context("buyer",id)).thenReturn(c);when(ai.isConfigured()).thenReturn(true);
        when(ai.generateSchedulingJson(anyString(),anyString())).thenThrow(new RuntimeException("provider unavailable"));
        when(store.publish(eq("buyer"),eq(c),anyList(),eq(false),anyString())).thenReturn(Map.of("status","PROPOSED"));
        assertEquals("PROPOSED",aiService(ai,store).suggest("buyer",id).get("status"));
        verify(store).publish(eq("buyer"),eq(c),argThat(list->!list.isEmpty()),eq(false),anyString());
        verify(store,never()).respond(anyString(),any(),any());
    }
    @Test void shortAiRankingStillOffersSixValidAppointments() {
        var store=mock(ViewingStore.class);var ai=mock(GeminiChatClient.class);UUID id=UUID.randomUUID();
        Instant start=Instant.now().plusSeconds(86400);
        Context c=new Context(id,2,0,60,List.of(new Slot(start,start.plusSeconds(14400),false)),
            List.of(new Slot(start,start.plusSeconds(14400),false)),List.of(new Place(1,"A")),List.of(),List.of());
        when(store.detail("buyer",id)).thenReturn(Map.of("status","PENDING_AVAILABILITY","locations",List.of(Map.of("buyerAccepted",true,"sellerAccepted",true))));
        when(store.context("buyer",id)).thenReturn(c);when(ai.isConfigured()).thenReturn(true);
        when(ai.generateSchedulingJson(anyString(),anyString())).thenReturn("{\"orderedCandidateIds\":[\"slot-2\"],\"reasons\":[{\"candidateId\":\"slot-2\",\"evidenceIds\":[\"OVERLAP\"]}]}");
        when(store.publish(eq("buyer"),eq(c),anyList(),eq(true),anyString())).thenReturn(Map.of("status","PROPOSED"));
        assertEquals("PROPOSED",aiService(ai,store).suggest("buyer",id).get("status"));
        verify(store).publish(eq("buyer"),eq(c),argThat(items->items.size()==ViewingPlanner.MAX_SUGGESTIONS && items.get(0).id().equals("slot-2")
            && items.stream().map(Candidate::id).distinct().count()==ViewingPlanner.MAX_SUGGESTIONS),eq(true),anyString());
    }
    @Test void automaticSuggestionContinuesAfterPreviousRounds() {
        var store=mock(ViewingStore.class);var ai=mock(GeminiChatClient.class);UUID id=UUID.randomUUID();
        Instant start=Instant.now().plusSeconds(86400);
        Context c=new Context(id,3,3,60,List.of(new Slot(start,start.plusSeconds(7200),false)),
            List.of(new Slot(start,start.plusSeconds(7200),false)),List.of(new Place(1,"A")),List.of(),List.of());
        when(store.detail("buyer",id)).thenReturn(Map.of("status","RENEGOTIATING","locations",List.of(Map.of("buyerAccepted",true,"sellerAccepted",true))));
        when(store.context("buyer",id)).thenReturn(c);
        when(store.publish(eq("buyer"),eq(c),anyList(),eq(false),anyString())).thenReturn(Map.of("status","PROPOSED"));
        assertEquals("PROPOSED",aiService(ai,store).suggest("buyer",id).get("status"));
        verify(store).publish(eq("buyer"),eq(c),argThat(items->!items.isEmpty()),eq(false),anyString());
    }

    @Test void matchesTimesBeforeLocationsHaveBeenAgreedWithoutClaimingLocationConsent() {
        var c=standard();
        var pending=context(c.buyer(),c.seller(),List.of(),List.of(),List.of());
        var result=planner.timeCandidates(pending,now);
        assertFalse(result.isEmpty());
        assertEquals(at(2),result.get(0).start());
        assertTrue(result.stream().allMatch(p->p.locationId()==0 && !p.reasonIds().contains("LOCATION")));
        assertTrue(planner.candidates(pending,now).isEmpty(),"Time previews must never become confirmable proposals");
    }
    @Test void locationRejectionKeepsCommonTimeButBothRejectionRemovesRejectedTime() {
        var c=standard();
        var locationOnly=context(c.buyer(),c.seller(),List.of(),List.of(),List.of(new Rejected(at(2),at(3),1,"LOCATION")));
        assertEquals(at(2),planner.timeCandidates(locationOnly,now).get(0).start());
        var both=context(c.buyer(),c.seller(),List.of(),List.of(),List.of(new Rejected(at(2),at(3),1,"BOTH")));
        assertTrue(planner.timeCandidates(both,now).stream().allMatch(p->!p.start().isBefore(at(3))));
    }
    @Test void timeOnlyRankingCannotInventLocationEvidence() throws Exception {
        var c=standard();
        var candidates=planner.timeCandidates(context(c.buyer(),c.seller(),List.of(),List.of(),List.of()),now);
        var service=aiService(mock(GeminiChatClient.class),mock(ViewingStore.class));
        var valid=service.validate("{\"orderedCandidateIds\":[\"slot-0\"],\"reasons\":[{\"candidateId\":\"slot-0\",\"evidenceIds\":[\"OVERLAP\"]}]}",candidates);
        assertFalse(valid.get(0).reasonIds().contains("LOCATION"));
        assertThrows(Exception.class,()->service.validate("{\"orderedCandidateIds\":[\"slot-0\"],\"reasons\":[{\"candidateId\":\"slot-0\",\"evidenceIds\":[\"LOCATION\"]}]}",candidates));
    }

    @Test void proposesSpecificAlternativesFromEachPartyWhenAvailabilityDoesNotOverlap() {
        var c=context(List.of(new Slot(at(1),at(2),false)),List.of(new Slot(at(4),at(5),false)),List.of(),List.of(),List.of());
        var result=planner.adjustments(c,now);
        assertFalse(result.isEmpty());
        assertTrue(result.stream().anyMatch(Adjustment::buyerAvailable));
        assertTrue(result.stream().anyMatch(Adjustment::sellerAvailable));
        assertTrue(result.stream().noneMatch(a->a.buyerAvailable()&&a.sellerAvailable()));
        assertTrue(result.stream().allMatch(a->Duration.between(a.start(),a.end()).toMinutes()==60));
    }
    @Test void adjustmentOptionsNeverClaimBusyOrRejectedTimesAreUsable() {
        var c=context(List.of(new Slot(at(1),at(3),false)),List.of(new Slot(at(4),at(6),false)),List.of(),
            List.of(new Busy(at(1),at(2))),List.of(new Rejected(at(4),at(5),0,"TIME")));
        var result=planner.adjustments(c,now);
        assertFalse(result.isEmpty());
        assertTrue(result.stream().noneMatch(a->ViewingPlanner.overlaps(a.start(),a.end(),at(1),at(2))));
        assertTrue(result.stream().noneMatch(a->ViewingPlanner.overlaps(a.start(),a.end(),at(4),at(5))));
    }
    @Test void emptyOrPastAvailabilityStillProducesExplicitUnconfirmedFutureOptions() {
        var c=context(List.of(),List.of(),List.of(),List.of(),List.of());
        var result=planner.adjustments(c,now);
        assertFalse(result.isEmpty());
        assertTrue(result.stream().allMatch(a->a.start().isAfter(now)&&!a.buyerAvailable()&&!a.sellerAvailable()));
    }
    @Test void AIRankingForAdjustmentsCannotInventTimesOrDuplicateIds() throws Exception {
        var c=context(List.of(new Slot(at(1),at(2),false)),List.of(new Slot(at(4),at(5),false)),List.of(),List.of(),List.of());
        var options=planner.adjustments(c,now);
        var service=aiService(mock(GeminiChatClient.class),mock(ViewingStore.class));
        assertEquals(options.get(0),service.validateAdjustments("{\"orderedCandidateIds\":[\"adjust-0\"]}",options).get(0));
        assertTrue(options.size()>3);
        assertEquals(4,service.validateAdjustments("{\"orderedCandidateIds\":[\"adjust-0\",\"adjust-1\",\"adjust-2\",\"adjust-3\"]}",options).size());
        assertThrows(Exception.class,()->service.validateAdjustments("{\"orderedCandidateIds\":[\"invented\"]}",options));
        assertThrows(Exception.class,()->service.validateAdjustments("{\"orderedCandidateIds\":[\"adjust-0\",\"adjust-0\"]}",options));
    }

    @Test void nextMonthSuggestionsStayInRequestedMonthAndDoNotClaimUnconfirmedAvailability() {
        var c=standard();
        var next=YearMonth.from(now.atZone(ZoneId.of("Asia/Ho_Chi_Minh"))).plusMonths(1);
        var options=planner.adjustments(c,now,"NEXT_MONTH");
        assertFalse(options.isEmpty());
        assertTrue(options.stream().allMatch(a->YearMonth.from(a.start().atZone(ZoneId.of("Asia/Ho_Chi_Minh"))).equals(next)));
        assertTrue(options.stream().allMatch(a->!a.buyerAvailable()&&!a.sellerAvailable()));
    }
    @Test void nextWeekSuggestionsAreFutureAndExcludeExistingAppointments() {
        var c=standard();
        var initial=planner.adjustments(c,now,"NEXT_WEEK");
        var first=initial.get(0);
        var busy=context(c.buyer(),c.seller(),c.places(),List.of(new Busy(first.start(),first.end())),List.of());
        var options=planner.adjustments(busy,now,"NEXT_WEEK");
        assertFalse(options.isEmpty());
        assertTrue(options.stream().noneMatch(a->ViewingPlanner.overlaps(a.start(),a.end(),first.start(),first.end())));
        assertTrue(options.stream().allMatch(a->a.start().isAfter(now.plus(Duration.ofDays(6)))));
    }
    @Test void AIWaitsForBothPartiesBeforeNegotiating() {
        var store=mock(ViewingStore.class);var ai=mock(GeminiChatClient.class);var c=standard();
        var waiting=context(c.buyer(),List.of(),c.places(),List.of(),List.of());
        when(store.detail("buyer",waiting.requestId())).thenReturn(Map.of("status","PENDING_AVAILABILITY","locations",List.of(Map.of("buyerAccepted",true))));
        when(store.context("buyer",waiting.requestId())).thenReturn(waiting);
        aiService(ai,store).suggest("buyer",waiting.requestId());
        verifyNoInteractions(ai);
        verify(store).publishNegotiation(eq("buyer"),eq(waiting),eq(List.of()),eq(false),eq("WAITING_PARTICIPANT"),anyString());
    }
}
