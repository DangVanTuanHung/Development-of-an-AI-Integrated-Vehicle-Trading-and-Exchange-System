package com.ebike.marketplaceModule.service;

import java.time.*;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
public class ViewingPlanner {
    public static final int MAX_SUGGESTIONS = 6;
    public record Slot(Instant start, Instant end, boolean preferred) {}
    public record Place(long id, String label) {}
    public record Busy(Instant start, Instant end) {}
    public record Rejected(Instant start, Instant end, long locationId, String reason) {}
    public record Context(UUID requestId, long revision, int round, int durationMinutes,
        List<Slot> buyer, List<Slot> seller, List<Place> places, List<Busy> busy, List<Rejected> rejected) {}
    public record Candidate(String id, Instant start, Instant end, long locationId, int score, List<String> reasonIds) {}
    public static final Map<String,String> REASONS = Map.of(
        "OVERLAP","Khung giờ này nằm trong thời gian rảnh của cả hai bên.",
        "DURATION","Đủ thời gian xem xe như yêu cầu.",
        "LOCATION","Địa điểm này đã được cả hai chấp nhận.",
        "PREFERRED_BOTH","Đây là khung giờ ưu tiên của cả hai bên.",
        "PREFERRED_ONE","Ít nhất một bên đánh dấu khung giờ này là ưu tiên.",
        "EARLIEST","Đây là một trong các thời điểm chung sớm nhất còn phù hợp.",
        "NO_CONFLICT","Chưa trùng với lịch xem xe đã xác nhận tại thời điểm đề xuất.",
        "ALTERNATIVE","Đã loại các phương án không phù hợp theo lý do từ chối trước.");

    public static boolean overlaps(Instant start, Instant end, Instant otherStart, Instant otherEnd) {
        return start.isBefore(otherEnd) && end.isAfter(otherStart);
    }
    public static boolean available(List<Slot> slots, Instant start, Instant end) {
        return slots.stream().anyMatch(slot -> !start.isBefore(slot.start()) && !end.isAfter(slot.end()));
    }
    public List<Candidate> candidates(Context context, Instant now) {
        Map<String,Candidate> unique = new LinkedHashMap<>();
        long seconds = context.durationMinutes() * 60L;
        for (Slot buyer : context.buyer()) for (Slot seller : context.seller()) {
            Instant start = buyer.start().isAfter(seller.start()) ? buyer.start() : seller.start();
            Instant end = buyer.end().isBefore(seller.end()) ? buyer.end() : seller.end();
            for (Instant at = start; !at.plusSeconds(seconds).isAfter(end); at = at.plusSeconds(1800)) {
                Instant finish = at.plusSeconds(seconds);
                Instant candidateStart = at;
                if (!at.isAfter(now) || context.busy().stream().anyMatch(b -> overlaps(candidateStart,finish,b.start(),b.end()))) continue;
                for (Place place : context.places()) {
                    if (context.rejected().stream().anyMatch(r -> rejected(r,candidateStart,finish,place.id()))) continue;
                    List<String> reasons = new ArrayList<>(List.of("OVERLAP","DURATION","LOCATION","NO_CONFLICT"));
                    int score = (buyer.preferred()?2:0) + (seller.preferred()?2:0);
                    if (buyer.preferred() && seller.preferred()) reasons.add("PREFERRED_BOTH");
                    else if (buyer.preferred() || seller.preferred()) reasons.add("PREFERRED_ONE");
                    if (!context.rejected().isEmpty()) reasons.add("ALTERNATIVE");
                    String key = at + ":" + place.id();
                    Candidate previous = unique.get(key);
                    if (previous == null || previous.score() < score)
                        unique.put(key,new Candidate(key,at,finish,place.id(),score,List.copyOf(reasons)));
                }
            }
        }
        // Use chronological order as a stable tie-breaker, with user preferences first.
        List<Candidate> sorted = new ArrayList<>(unique.values());
        sorted.sort(Comparator.comparingInt(Candidate::score).reversed().thenComparing(Candidate::start).thenComparingLong(Candidate::locationId));
        List<Candidate> result = new ArrayList<>();
        for (int i=0;i<Math.min(8,sorted.size());i++) {
            Candidate c=sorted.get(i);
            List<String> reasons=new ArrayList<>(c.reasonIds());
            if (sorted.stream().noneMatch(other -> other.start().isBefore(c.start()))) reasons.add("EARLIEST");
            result.add(new Candidate("slot-"+i,c.start(),c.end(),c.locationId(),c.score(),List.copyOf(reasons)));
        }
        return List.copyOf(result);
    }
    // Time matching must work before a meeting location has been agreed.
    public List<Candidate> timeCandidates(Context c, Instant now) {
        var timeRejections=c.rejected().stream().filter(r -> Set.of("TIME","BOTH","UNEXPECTED","EARLIER").contains(r.reason())).toList();
        Context timeContext=new Context(c.requestId(),c.revision(),c.round(),c.durationMinutes(),
            c.buyer(),c.seller(),List.of(new Place(0,"")),c.busy(),timeRejections);
        return candidates(timeContext,now).stream().map(item -> new Candidate(item.id(),item.start(),item.end(),0,item.score(),
            item.reasonIds().stream().filter(reason -> !"LOCATION".equals(reason)).toList())).toList();
    }
    public record Adjustment(String id,Instant start,Instant end,boolean buyerAvailable,boolean sellerAvailable,long buyerShiftMinutes,long sellerShiftMinutes) {}
    public List<Adjustment> adjustments(Context c,Instant now) { return adjustments(c,now,"BALANCED"); }
    public List<Adjustment> adjustments(Context c,Instant now,String strategy) {
        if(!"BALANCED".equals(strategy)) return laterAdjustments(c,now,strategy);
        long seconds=c.durationMinutes()*60L;
        Set<Instant> starts=new TreeSet<>();
        for(Slot slot:java.util.stream.Stream.concat(c.buyer().stream(),c.seller().stream()).toList()) {
            starts.add(slot.start()); starts.add(slot.end().minusSeconds(seconds));
        }
        // Known appointments can explain why existing availability was unusable.
        // Their end is an optional new time, never a claim that either participant is free.
        for(Busy b:c.busy()) starts.add(b.end());
        List<Adjustment> options=new ArrayList<>();
        for(Instant at:starts) {
            Instant end=at.plusSeconds(seconds);
            if(!at.isAfter(now)||end.isAfter(now.plus(Duration.ofDays(60)))) continue;
            if(c.busy().stream().anyMatch(b->overlaps(at,end,b.start(),b.end()))) continue;
            if(c.rejected().stream().anyMatch(r->Set.of("TIME","BOTH","UNEXPECTED","EARLIER").contains(r.reason())&&rejected(r,at,end,0))) continue;
            boolean buyerFree=available(c.buyer(),at,end),sellerFree=available(c.seller(),at,end);
            options.add(new Adjustment("",at,end,buyerFree,sellerFree,shift(c.buyer(),at,end),shift(c.seller(),at,end)));
        }
        options.sort(Comparator.comparingLong((Adjustment a)->a.buyerShiftMinutes()+a.sellerShiftMinutes()).thenComparing(Adjustment::start));
        // If all recorded dates are past/rejected/busy, offer fresh daytime slots requiring consent.
        if(options.isEmpty()) {
            var tomorrow=now.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate().plusDays(1).atTime(9,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
            for(int day=0;day<59&&options.size()<MAX_SUGGESTIONS;day++) {
                Instant at=tomorrow.plusDays(day).toInstant(),end=at.plusSeconds(seconds);
                if(c.busy().stream().anyMatch(b->overlaps(at,end,b.start(),b.end()))) continue;
                if(c.rejected().stream().anyMatch(r->Set.of("TIME","BOTH","UNEXPECTED","EARLIER").contains(r.reason())&&rejected(r,at,end,0))) continue;
                options.add(new Adjustment("",at,end,available(c.buyer(),at,end),available(c.seller(),at,end),shift(c.buyer(),at,end),shift(c.seller(),at,end)));
            }
        }
        List<Adjustment> result=new ArrayList<>();
        // Keep at least one option from each party when both have non-overlapping availability.
        for(boolean preferBuyer:List.of(true,false)) {
            options.stream().filter(a->preferBuyer?a.buyerAvailable():a.sellerAvailable()).findFirst().ifPresent(a->{if(!result.contains(a))result.add(a);});
        }
        for(Adjustment a:options) if(!result.contains(a)&&result.size()<6)result.add(a);
        for(String later:List.of("NEXT_WEEK","NEXT_MONTH")) {
            var alternatives=laterAdjustments(c,now,later);
            if(!alternatives.isEmpty()) {
                var a=alternatives.get(0);
                if(result.stream().noneMatch(b->b.start().equals(a.start())))result.add(a);
            }
        }
        List<Adjustment> named=new ArrayList<>();
        for(int i=0;i<result.size();i++) { var a=result.get(i);named.add(new Adjustment("adjust-"+i,a.start(),a.end(),a.buyerAvailable(),a.sellerAvailable(),a.buyerShiftMinutes(),a.sellerShiftMinutes())); }
        return List.copyOf(named);
    }
    private List<Adjustment> laterAdjustments(Context c,Instant now,String strategy) {
        ZoneId zone=ZoneId.of("Asia/Ho_Chi_Minh");
        LocalDate today=now.atZone(zone).toLocalDate();
        LocalDate base="NEXT_MONTH".equals(strategy)?today.withDayOfMonth(1).plusMonths(1):today.plusWeeks(1);
        int hour=java.util.stream.Stream.concat(c.buyer().stream(),c.seller().stream()).filter(s->s.start().isAfter(now))
            .findFirst().map(s->s.start().atZone(zone).getHour()).orElse(9);
        List<Adjustment> result=new ArrayList<>();
        for(int offset=0;offset<("NEXT_MONTH".equals(strategy)?base.lengthOfMonth():7);offset++) {
            LocalDate date=base.plusDays(offset);
            if("NEXT_MONTH".equals(strategy)&&date.getMonth()!=base.getMonth())break;
            Instant start=date.atTime(hour,0).atZone(zone).toInstant(),end=start.plusSeconds(c.durationMinutes()*60L);
            if(!start.isAfter(now)||end.isAfter(now.plus(Duration.ofDays(60))))continue;
            if(c.busy().stream().anyMatch(b->overlaps(start,end,b.start(),b.end())))continue;
            if(c.rejected().stream().anyMatch(r->Set.of("TIME","BOTH","UNEXPECTED","EARLIER").contains(r.reason())&&rejected(r,start,end,0)))continue;
            result.add(new Adjustment("later-"+strategy+"-"+result.size(),start,end,available(c.buyer(),start,end),available(c.seller(),start,end),shift(c.buyer(),start,end),shift(c.seller(),start,end)));
        }
        return List.copyOf(result);
    }
    private static long shift(List<Slot> slots,Instant start,Instant end) {
        return slots.stream().mapToLong(s->Math.max(0,Duration.between(start,s.start()).toMinutes())+Math.max(0,Duration.between(s.end(),end).toMinutes())).min().orElse(1440);
    }
    private static boolean rejected(Rejected rejection, Instant start, Instant end, long location) {
        return switch (rejection.reason()) {
            case "TIME","UNEXPECTED","BOTH" -> overlaps(start,end,rejection.start(),rejection.end());
            case "TOO_FAR","LOCATION" -> location == rejection.locationId();
            case "EARLIER" -> !start.isBefore(rejection.start());
            default -> start.equals(rejection.start()) && location==rejection.locationId();
        };
    }
}
