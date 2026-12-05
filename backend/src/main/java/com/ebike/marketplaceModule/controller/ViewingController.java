package com.ebike.marketplaceModule.controller;

import com.ebike.marketplaceModule.dto.ViewingDtos.*;
import com.ebike.marketplaceModule.service.*;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/marketplace")
public class ViewingController {
    private final ViewingStore store;
    private final ViewingSchedulingService scheduling;
    private final ViewingMeetingSuggestionService meetingSuggestions;
    private final MarketplaceConversationService conversations;
    private final ViewingPdfService pdf;
    public ViewingController(ViewingStore store,ViewingSchedulingService scheduling,ViewingMeetingSuggestionService meetingSuggestions,MarketplaceConversationService conversations,ViewingPdfService pdf) {
        this.store=store;this.scheduling=scheduling;this.meetingSuggestions=meetingSuggestions;this.conversations=conversations;this.pdf=pdf;
    }
    @PostMapping("/viewing-requests") @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> create(Authentication auth,@Valid @RequestBody CreateInput input) {return store.create(auth.getName(),input);}
    @GetMapping("/viewing-requests")
    public List<Map<String,Object>> list(Authentication auth) {return store.list(auth.getName());}
    @GetMapping("/viewing-requests/{id}")
    public Map<String,Object> detail(Authentication auth,@PathVariable UUID id) {return store.detail(auth.getName(),id);}
    @GetMapping(value="/viewing-requests/{id}/pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> pdf(Authentication auth,@PathVariable UUID id) {
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=motionx-lich-xem-xe-"+id+".pdf")
            .header(HttpHeaders.CACHE_CONTROL,"no-store")
            .contentType(MediaType.APPLICATION_PDF)
            .body(pdf.create(auth.getName(),id));
    }
    @PostMapping("/viewing-requests/{id}/meeting-suggestions")
    public ViewingMeetingSuggestionService.Result meetingSuggestions(Authentication auth,@PathVariable UUID id,@Valid @RequestBody MeetingSuggestionInput input) {
        return meetingSuggestions.suggest(auth.getName(),id,input);
    }
    @PostMapping("/viewing-requests/{id}/availability")
    public Map<String,Object> availability(Authentication auth,@PathVariable UUID id,@Valid @RequestBody AvailabilityInput input) {return scheduling.availability(auth.getName(),id,input);}
    @PostMapping("/viewing-requests/{id}/meeting-location")
    public Map<String,Object> proposeLocation(Authentication auth,@PathVariable UUID id,@Valid @RequestBody MeetingLocationInput input) {
        return scheduling.proposeLocation(auth.getName(),id,input);
    }
    @PostMapping("/viewing-requests/{id}/suggest")
    public Map<String,Object> suggest(Authentication auth,@PathVariable UUID id,@Valid @RequestBody(required=false) NegotiationInput input) {return scheduling.suggest(auth.getName(),id,input);}
    @PostMapping("/viewing-requests/{id}/time-adjustment")
    public Map<String,Object> acceptAdjustment(Authentication auth,@PathVariable UUID id,@Valid @RequestBody AdjustmentInput input) {return scheduling.acceptAdjustment(auth.getName(),id,input);}
    @PostMapping("/viewing-requests/{id}/manual-proposal")
    public Map<String,Object> manual(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ManualInput input) {return store.manual(auth.getName(),id,input);}
    @PostMapping("/appointment-proposals/{id}/respond")
    public Map<String,Object> respond(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ResponseInput input) {return scheduling.respond(auth.getName(),id,input);}
    @PostMapping("/viewing-requests/{id}/cancel")
    public Map<String,Object> cancel(Authentication auth,@PathVariable UUID id,@Valid @RequestBody NoteInput input) {return store.change(auth.getName(),id,input.note(),true);}
    @PostMapping("/viewing-requests/{id}/reschedule")
    public Map<String,Object> reschedule(Authentication auth,@PathVariable UUID id,@Valid @RequestBody NoteInput input) {return store.change(auth.getName(),id,input.note(),false);}
    @PostMapping("/viewing-requests/{id}/outcome")
    public Map<String,Object> outcome(Authentication auth,@PathVariable UUID id,@Valid @RequestBody OutcomeInput input) {return store.outcome(auth.getName(),id,input);}
    @GetMapping("/viewing-appointments")
    public List<Map<String,Object>> appointments(Authentication auth) {
        return store.list(auth.getName()).stream().filter(row->"CONFIRMED".equals(row.get("status"))).toList();
    }
    @PostMapping("/viewing-requests/{id}/conversation")
    public Map<String,Object> conversation(Authentication auth,@PathVariable UUID id) {return store.conversation(auth.getName(),id,conversations);}
}
