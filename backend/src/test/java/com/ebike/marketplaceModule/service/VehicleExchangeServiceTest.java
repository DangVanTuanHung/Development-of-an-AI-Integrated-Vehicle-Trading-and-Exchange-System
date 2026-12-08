package com.ebike.marketplaceModule.service;

import com.ebike.authModule.entity.User;
import com.ebike.authModule.repository.UserRepository;
import com.ebike.marketplaceModule.dto.ExchangeDtos;
import com.ebike.notificationModule.service.NotificationStreamService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class VehicleExchangeServiceTest {
    @Test void payerIsChosenByPeopleNotCalculatedFromListingPrices() {
        assertNull(VehicleExchangeService.payer(ExchangeDtos.Payer.NONE,BigDecimal.ZERO,10,20));
        assertEquals(10L,VehicleExchangeService.payer(ExchangeDtos.Payer.INITIATOR,BigDecimal.valueOf(30_000_000),10,20));
        assertEquals(20L,VehicleExchangeService.payer(ExchangeDtos.Payer.RECIPIENT,BigDecimal.valueOf(50_000_000),10,20));
        assertThrows(ResponseStatusException.class,()->VehicleExchangeService.payer(ExchangeDtos.Payer.NONE,BigDecimal.ONE,10,20));
        assertThrows(ResponseStatusException.class,()->VehicleExchangeService.payer(ExchangeDtos.Payer.INITIATOR,BigDecimal.ZERO,10,20));
        assertThrows(ResponseStatusException.class,()->VehicleExchangeService.payer(ExchangeDtos.Payer.INITIATOR,BigDecimal.valueOf(-1),10,20));
    }
    @Test void paymentStageOnlyAppearsWhenCompensationIsPositive() {
        assertEquals("HANDOVER_PENDING",VehicleExchangeService.nextStatus(ExchangeDtos.Confirmation.INSPECTION,BigDecimal.ZERO));
        assertEquals("PAYMENT_PENDING",VehicleExchangeService.nextStatus(ExchangeDtos.Confirmation.INSPECTION,BigDecimal.valueOf(30_000_000)));
        assertEquals("HANDOVER_PENDING",VehicleExchangeService.nextStatus(ExchangeDtos.Confirmation.PAYMENT,BigDecimal.valueOf(30_000_000)));
        assertEquals("COMPLETED",VehicleExchangeService.nextStatus(ExchangeDtos.Confirmation.HANDOVER,BigDecimal.ZERO));
    }
    @Test void proposerCannotAcceptRejectOrCounterTheirOwnCurrentOffer() {
        JdbcTemplate jdbc=mock(JdbcTemplate.class);
        UserRepository users=mock(UserRepository.class);
        User initiator=new User();initiator.setId(10L);initiator.setActive(true);
        when(users.findByUsername("initiator")).thenReturn(Optional.of(initiator));
        when(jdbc.queryForList(startsWith("select * from marketplace.exchange_requests"),any(Object[].class)))
            .thenReturn(List.of(Map.of("id",1L,"initiator_id",10L,"recipient_id",20L,"current_offer_id",2L,"status","PENDING")));
        when(jdbc.queryForList(startsWith("select * from marketplace.exchange_offers"),any(Object[].class)))
            .thenReturn(List.of(Map.of("id",2L,"request_id",1L,"proposer_id",10L,"version",1)));
        VehicleExchangeService service=new VehicleExchangeService(jdbc,users,mock(NotificationStreamService.class));
        UUID id=UUID.randomUUID();
        assertEquals(HttpStatus.FORBIDDEN,assertThrows(ResponseStatusException.class,()->service.accept("initiator",id)).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN,assertThrows(ResponseStatusException.class,()->service.reject("initiator",id)).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN,assertThrows(ResponseStatusException.class,()->service.counter("initiator",id,
            new ExchangeDtos.Counter(ExchangeDtos.Payer.NONE,BigDecimal.ZERO,"Đề nghị lại"))).getStatusCode());
    }
}
