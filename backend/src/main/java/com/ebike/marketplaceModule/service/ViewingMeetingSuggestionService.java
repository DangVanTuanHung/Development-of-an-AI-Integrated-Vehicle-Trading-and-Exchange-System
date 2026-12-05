package com.ebike.marketplaceModule.service;

import com.ebike.marketplaceModule.dto.ViewingDtos.MeetingSuggestionInput;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ViewingMeetingSuggestionService {
    public record Point(double latitude,double longitude) {}
    public record Suggestion(String kind,Long locationId,String label,String address,Double latitude,Double longitude,
        Double buyerDistanceKm,Double sellerDistanceKm) {}
    public record Result(List<Suggestion> suggestions,String message) {}
    private record Place(String name,String address,Point point) {}
    private record Cached(List<Place> places,Instant expiresAt) {}

    private final ViewingStore store;
    private final ObjectMapper json;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final String geocoderUrl;
    private final Map<String,Cached> cache=new HashMap<>();
    private long nextCallAt;

    public ViewingMeetingSuggestionService(ViewingStore store,ObjectMapper json,
        @Value("${app.viewing.geocoder.base-url:https://nominatim.openstreetmap.org}") String geocoderUrl) {
        this.store=store;this.json=json;this.geocoderUrl=geocoderUrl.replaceAll("/+$","");
    }

    @SuppressWarnings("unchecked")
    public Result suggest(String username,UUID requestId,MeetingSuggestionInput input) {
        store.context(username,requestId); // Checks membership and that the request is still active.
        Map<String,Object> detail=store.detail(username,requestId);
        long buyerId=ViewingStore.num(detail,"buyerId"),sellerId=ViewingStore.num(detail,"sellerId");
        List<Map<String,Object>> locations=(List<Map<String,Object>>)detail.get("locations");
        Map<String,Object> buyer=selected(locations,input.buyerLocationId(),buyerId,"người mua","buyerAccepted");
        Map<String,Object> seller=selected(locations,input.sellerLocationId(),sellerId,"người bán","sellerAccepted");
        Point buyerStored=point(buyer),sellerStored=point(seller);
        Point buyerPoint=buyerStored,sellerPoint=sellerStored;
        try {
            if(buyerPoint==null)buyerPoint=geocode((String)buyer.get("address"));
            if(sellerPoint==null)sellerPoint=geocode((String)seller.get("address"));
        } catch(ResponseStatusException unavailable) {
            // Keep the participants' actual choices visible when geocoding is down.
        }
        if(buyerPoint==null||sellerPoint==null)
            return new Result(List.of(original("BUYER_CHOICE",buyer,buyerStored,buyerPoint,buyerPoint,sellerPoint),
                original("SELLER_CHOICE",seller,sellerStored,sellerPoint,buyerPoint,sellerPoint)),
                "Chưa định vị được một trong hai địa chỉ để tìm điểm giữa. Bạn vẫn có thể chọn điểm hai bên đã nhập hoặc cập nhật địa chỉ cụ thể hơn.");
        final Point buyerAt=buyerPoint,sellerAt=sellerPoint;

        List<Suggestion> suggestions=new ArrayList<>();
        suggestions.add(original("BUYER_CHOICE",buyer,buyerStored,buyerAt,buyerAt,sellerAt));
        suggestions.add(original("SELLER_CHOICE",seller,sellerStored,sellerAt,buyerAt,sellerAt));
        Point middle=midpoint(buyerAt,sellerAt);
        List<Place> venues=new ArrayList<>();
        String message="Khoảng cách đường thẳng được ước tính từ địa chỉ đã nhập. Hãy kiểm tra đúng điểm trên bản đồ và cùng xác nhận nơi gặp.";
        try {
            venues.addAll(publicVenues(middle));
            venues.addAll(publicVenues(buyerAt));
            venues.addAll(publicVenues(sellerAt));
        } catch(ResponseStatusException error) {
            message="Dịch vụ tìm địa điểm công cộng tạm thời không phản hồi. Bạn vẫn có thể chọn điểm của người mua hoặc người bán.";
        }
        Set<String> used=new HashSet<>();
        for(String kind:List.of("MIDDLE","NEAR_BUYER","NEAR_SELLER")) {
            Point target=switch(kind) {case "MIDDLE" -> middle;case "NEAR_BUYER" -> buyerAt;default -> sellerAt;};
            venues.stream().filter(place->distanceKm(place.point(),target)<=2.5)
                .filter(place->distanceKm(place.point(),buyerAt)>0.08 && distanceKm(place.point(),sellerAt)>0.08)
                .filter(place->!used.contains(place.address().toLowerCase(Locale.ROOT)))
                .min(Comparator.comparingDouble(place->"MIDDLE".equals(kind)
                    ? Math.max(distanceKm(place.point(),buyerAt),distanceKm(place.point(),sellerAt))
                    : distanceKm(place.point(),target)))
                .ifPresent(place->{
                    used.add(place.address().toLowerCase(Locale.ROOT));
                    suggestions.add(new Suggestion(kind,null,place.name(),place.address(),place.point().latitude(),place.point().longitude(),
                        rounded(distanceKm(place.point(),buyerAt)),rounded(distanceKm(place.point(),sellerAt))));
                });
        }
        if(suggestions.size()==2 && !message.startsWith("Dịch vụ"))
            message="Chưa tìm được quán cà phê công cộng phù hợp gần các điểm này. Hãy chọn điểm của một bên hoặc tự nhập điểm gặp khác.";
        return new Result(List.copyOf(suggestions),message);
    }

    private Map<String,Object> selected(List<Map<String,Object>> locations,Long id,long owner,String role,String consentField) {
        return locations.stream().filter(place->Objects.equals(((Number)place.get("id")).longValue(),id)
            && ViewingStore.num(place,"ownerId")==owner && Boolean.TRUE.equals(place.get(consentField)))
            .findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"Hãy chọn điểm gặp do "+role+" đề xuất."));
    }
    private Suggestion original(String kind,Map<String,Object> place,Point stored,Point at,Point buyer,Point seller) {
        return new Suggestion(kind,((Number)place.get("id")).longValue(),(String)place.get("label"),(String)place.get("address"),
            stored==null?null:stored.latitude(),stored==null?null:stored.longitude(),
            at==null||buyer==null?null:rounded(distanceKm(at,buyer)),
            at==null||seller==null?null:rounded(distanceKm(at,seller)));
    }
    private Point point(Map<String,Object> place) {
        Object lat=place.get("latitude"),lon=place.get("longitude");
        return lat instanceof Number a && lon instanceof Number b?new Point(a.doubleValue(),b.doubleValue()):null;
    }
    private Point geocode(String address) {
        for(String query:addressQueries(address)) {
            List<Place> results=lookup("address:"+query,"/search?format=jsonv2&limit=1&countrycodes=vn&q="+encode(query));
            if(!results.isEmpty())return results.get(0).point();
        }
        return null;
    }
    static List<String> addressQueries(String address) {
        String full=address.trim().replaceAll("\\s+"," ");
        String city=full.replaceAll("(?iu)\\bTP\\.?\\s*(?:HCM|Hồ\\s+Chí\\s+Minh)\\b","Hồ Chí Minh");
        String street=city.replaceFirst("(?u)^\\s*\\d+[\\p{L}]?(?:[/\\-]\\d+[\\p{L}]?)*\\s+","");
        LinkedHashSet<String> queries=new LinkedHashSet<>();
        if(!full.isBlank())queries.add(full);
        if(!city.isBlank())queries.add(city);
        if(!street.isBlank())queries.add(street);
        return List.copyOf(queries);
    }
    private List<Place> publicVenues(Point target) {
        double latRadius=1.8/111.0,lonRadius=1.8/(111.0*Math.max(0.2,Math.cos(Math.toRadians(target.latitude()))));
        String box=String.format(Locale.ROOT,"%.6f,%.6f,%.6f,%.6f",target.longitude()-lonRadius,target.latitude()+latRadius,
            target.longitude()+lonRadius,target.latitude()-latRadius);
        return lookup("cafe:"+box,"/search?format=jsonv2&limit=10&countrycodes=vn&bounded=1&q=%5Bcafe%5D&viewbox="+encode(box));
    }
    private synchronized List<Place> lookup(String key,String path) {
        Cached saved=cache.get(key);
        if(saved!=null && saved.expiresAt().isAfter(Instant.now()))return saved.places();
        long wait=nextCallAt-System.currentTimeMillis();
        if(wait>0)try {Thread.sleep(wait);}catch(InterruptedException error){Thread.currentThread().interrupt();throw unavailable();}
        nextCallAt=System.currentTimeMillis()+1100;
        try {
            HttpRequest request=HttpRequest.newBuilder(URI.create(geocoderUrl+path))
                .header("User-Agent","MOTIONX-viewing-suggestions/1.0 (+https://kineticstore.online)")
                .header("Accept-Language","vi").timeout(Duration.ofSeconds(7)).GET().build();
            HttpResponse<String> response=client.send(request,HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()!=200)throw unavailable();
            JsonNode body=json.readTree(response.body());
            if(!body.isArray())throw unavailable();
            List<Place> places=new ArrayList<>();
            for(JsonNode row:body) {
                double lat=Double.parseDouble(row.path("lat").asText()),lon=Double.parseDouble(row.path("lon").asText());
                if(!Double.isFinite(lat)||!Double.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)continue;
                String name=limit(row.path("name").asText(""),100),address=limit(row.path("display_name").asText(""),300);
                if(!address.isBlank())places.add(new Place(name.isBlank()?address.split(",")[0]:name,address,new Point(lat,lon)));
            }
            List<Place> result=List.copyOf(places);
            if(cache.size()>256)cache.clear();
            cache.put(key,new Cached(result,Instant.now().plus(Duration.ofHours(24))));
            return result;
        } catch(Exception error) {
            if(error instanceof InterruptedException)Thread.currentThread().interrupt();
            throw unavailable();
        }
    }
    static Point midpoint(Point a,Point b) {return new Point((a.latitude()+b.latitude())/2,(a.longitude()+b.longitude())/2);}
    static double distanceKm(Point a,Point b) {
        double lat=Math.toRadians(b.latitude()-a.latitude()),lon=Math.toRadians(b.longitude()-a.longitude());
        double value=Math.pow(Math.sin(lat/2),2)+Math.cos(Math.toRadians(a.latitude()))*Math.cos(Math.toRadians(b.latitude()))*Math.pow(Math.sin(lon/2),2);
        return 6371.0*2*Math.asin(Math.min(1,Math.sqrt(value)));
    }
    private static double rounded(double value) {return Math.round(value*10)/10.0;}
    private static String encode(String value) {return URLEncoder.encode(value,StandardCharsets.UTF_8);}
    private static String limit(String value,int max) {return value.length()<=max?value:value.substring(0,max);}
    private static ResponseStatusException unavailable() {return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Dịch vụ tìm địa điểm tạm thời không phản hồi. Hãy thử lại sau.");}
}
