package com.ebike.marketplaceModule.controller;

import com.ebike.marketplaceModule.dto.ExchangeDtos;
import com.ebike.marketplaceModule.service.VehicleExchangeService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/marketplace/exchanges")
public class VehicleExchangeController {
    private final VehicleExchangeService service;
    public VehicleExchangeController(VehicleExchangeService service) { this.service=service; }

    @GetMapping public List<Map<String,Object>> list(Authentication auth) { return service.list(auth.getName()); }
    @GetMapping("/{id}") public Map<String,Object> detail(Authentication auth,@PathVariable UUID id) { return service.detail(auth.getName(),id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Object> create(Authentication auth,@Valid @RequestBody ExchangeDtos.Create input) { return service.create(auth.getName(),input); }
    @PostMapping("/{id}/counter") public Map<String,Object> counter(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ExchangeDtos.Counter input) { return service.counter(auth.getName(),id,input); }
    @PostMapping("/{id}/accept") public Map<String,Object> accept(Authentication auth,@PathVariable UUID id) { return service.accept(auth.getName(),id); }
    @PostMapping("/{id}/reject") public Map<String,Object> reject(Authentication auth,@PathVariable UUID id) { return service.reject(auth.getName(),id); }
    @PostMapping("/{id}/withdraw") public Map<String,Object> withdraw(Authentication auth,@PathVariable UUID id) { return service.withdraw(auth.getName(),id); }
    @PostMapping("/{id}/advance") public Map<String,Object> advance(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ExchangeDtos.AdvanceInput input) { return service.advance(auth.getName(),id,input.step()); }
    @PostMapping("/{id}/confirm") public Map<String,Object> confirm(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ExchangeDtos.Confirm input) { return service.confirm(auth.getName(),id,input.kind()); }
    @PostMapping("/{id}/cancel") public Map<String,Object> cancel(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ExchangeDtos.Note input) { return service.cancel(auth.getName(),id,input.reason()); }
    @PostMapping("/{id}/cancel/respond") public Map<String,Object> respondCancellation(Authentication auth,@PathVariable UUID id,@Valid @RequestBody ExchangeDtos.CancellationDecision input) { return service.respondCancellation(auth.getName(),id,input.accept()); }
}
