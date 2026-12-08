package com.ebike.marketplaceModule.service;

import com.ebike.marketplaceModule.dto.ViewingDtos.MeetingSuggestionInput;
import com.ebike.marketplaceModule.service.ViewingMeetingSuggestionService.Point;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ViewingMeetingSuggestionServiceTest {
    private static final UUID REQUEST=UUID.randomUUID();
    private static Map<String,Object> location(long id,long owner,String name,double lat,double lon) {
        return Map.of("id",id,"ownerId",owner,"label",name,"address",name+", Việt Nam","latitude",lat,"longitude",lon,
            "buyerAccepted",owner==10,"sellerAccepted",owner==20);
    }
    private static ViewingStore store() {
        ViewingStore store=mock(ViewingStore.class);
        when(store.detail("buyer",REQUEST)).thenReturn(Map.of("buyerId",10L,"sellerId",20L,"locations",List.of(
            location(1,10,"Điểm người mua",10.0,106.0),location(2,20,"Điểm người bán",10.02,106.02))));
        return store;
    }
    private static ViewingStore storeWithoutCoordinates() {
        ViewingStore store=mock(ViewingStore.class);
        Map<String,Object> buyer=new HashMap<>(location(1,10,"Siêu thị Emart",10.0,106.0));
        buyer.remove("latitude");buyer.remove("longitude");buyer.put("address","455 Phan Huy Ích, Gò Vấp, TP Hồ Chí Minh");
        Map<String,Object> seller=new HashMap<>(location(2,20,"Quán cà phê Katinat",10.02,106.02));
        seller.remove("latitude");seller.remove("longitude");seller.put("address","235 Phan Văn Trị, Gò Vấp, TP HCM");
        when(store.detail("buyer",REQUEST)).thenReturn(Map.of("buyerId",10L,"sellerId",20L,"locations",List.of(buyer,seller)));
        return store;
    }
    @Test void midpointIsEquidistantFromNearbyEndpoints() {
        Point buyer=new Point(10.0,106.0),seller=new Point(10.02,106.02);
        Point middle=ViewingMeetingSuggestionService.midpoint(buyer,seller);
        assertEquals(10.01,middle.latitude(),0.000001);
        assertEquals(ViewingMeetingSuggestionService.distanceKm(buyer,middle),
            ViewingMeetingSuggestionService.distanceKm(seller,middle),0.001);
    }
    @Test void onlyLocationsOwnedByTheTwoParticipantsCanBeUsed() {
        var service=new ViewingMeetingSuggestionService(store(),new ObjectMapper(),"http://127.0.0.1:1");
        var error=assertThrows(ResponseStatusException.class,()->service.suggest("buyer",REQUEST,new MeetingSuggestionInput(2L,1L)));
        assertEquals(HttpStatus.BAD_REQUEST,error.getStatusCode());
    }
    @Test void retriesWithoutHouseNumberAndStillSuggestsPlaces() throws Exception {
        assertTrue(ViewingMeetingSuggestionService.addressQueries("455 Phan Huy Ích, Gò Vấp, TP Hồ Chí Minh")
            .contains("Phan Huy Ích, Gò Vấp, Hồ Chí Minh"));
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/search",exchange->{
            String query=URLDecoder.decode(exchange.getRequestURI().getRawQuery(),StandardCharsets.UTF_8);
            String body=query.contains("q=Phan Huy Ích")
                ? "[{\"name\":\"Phan Huy Ích\",\"display_name\":\"Phan Huy Ích, Gò Vấp\",\"lat\":\"10.0\",\"lon\":\"106.0\"}]"
                : query.contains("q=235 Phan Văn Trị")
                    ? "[{\"name\":\"Phan Văn Trị\",\"display_name\":\"Phan Văn Trị, Gò Vấp\",\"lat\":\"10.02\",\"lon\":\"106.02\"}]"
                    : query.contains("q=[cafe]")
                        ? "[{\"name\":\"Cafe giữa\",\"display_name\":\"Cafe giữa, Việt Nam\",\"lat\":\"10.01\",\"lon\":\"106.01\"}]"
                        : "[]";
            byte[] bytes=body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200,bytes.length);
            try(var output=exchange.getResponseBody()){output.write(bytes);}
        });
        server.start();
        try {
            var service=new ViewingMeetingSuggestionService(storeWithoutCoordinates(),new ObjectMapper(),"http://127.0.0.1:"+server.getAddress().getPort());
            var result=service.suggest("buyer",REQUEST,new MeetingSuggestionInput(1L,2L));
            assertTrue(result.suggestions().stream().anyMatch(item->item.kind().equals("MIDDLE")));
            assertNull(result.suggestions().get(0).latitude(),"An approximate street match must not replace the entered address on the map");
            assertNotNull(result.suggestions().get(0).sellerDistanceKm());
        } finally {server.stop(0);}
    }
    @Test void keepsOriginalChoicesWhenGeocodingIsUnavailable() {
        var service=new ViewingMeetingSuggestionService(storeWithoutCoordinates(),new ObjectMapper(),"http://127.0.0.1:1");
        var result=service.suggest("buyer",REQUEST,new MeetingSuggestionInput(1L,2L));
        assertEquals(List.of("BUYER_CHOICE","SELLER_CHOICE"),result.suggestions().stream().map(ViewingMeetingSuggestionService.Suggestion::kind).toList());
        assertNull(result.suggestions().get(0).sellerDistanceKm());
    }
    @Test void suggestsDistinctPublicPlacesNearMiddleAndEachParty() throws Exception {
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/search",exchange->{
            byte[] body="""
                [{"name":"Cafe giữa","display_name":"Cafe giữa, Việt Nam","lat":"10.01","lon":"106.01"},
                 {"name":"Cafe gần người mua","display_name":"Cafe gần người mua, Việt Nam","lat":"10.003","lon":"106.003"},
                 {"name":"Cafe gần người bán","display_name":"Cafe gần người bán, Việt Nam","lat":"10.017","lon":"106.017"}]
                """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type","application/json");
            exchange.sendResponseHeaders(200,body.length);
            try(var output=exchange.getResponseBody()){output.write(body);}
        });
        server.start();
        try {
            var service=new ViewingMeetingSuggestionService(store(),new ObjectMapper(),"http://127.0.0.1:"+server.getAddress().getPort());
            var result=service.suggest("buyer",REQUEST,new MeetingSuggestionInput(1L,2L));
            assertEquals(List.of("BUYER_CHOICE","SELLER_CHOICE","MIDDLE","NEAR_BUYER","NEAR_SELLER"),
                result.suggestions().stream().map(ViewingMeetingSuggestionService.Suggestion::kind).toList());
            assertEquals(5,result.suggestions().stream().map(ViewingMeetingSuggestionService.Suggestion::address).distinct().count());
        } finally {server.stop(0);}
    }
}
