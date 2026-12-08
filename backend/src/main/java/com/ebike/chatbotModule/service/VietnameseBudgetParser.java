package com.ebike.chatbotModule.service;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class VietnameseBudgetParser {
    private static final String NUMBER = "\\d+(?:[.,]\\d+)*";
    private static final String UNIT = "trieu|tr|ty|ti|cu|vnd|dong|d|m|k";
    private static final Pattern RANGE = Pattern.compile("(?<![\\w.,])(" + NUMBER + ")\\s*(" + UNIT + ")?\\s*(?:-|den|toi)\\s*(" + NUMBER + ")\\s*(" + UNIT + ")(?![a-z])");
    private static final Pattern SINGLE = Pattern.compile("(?<![\\w.,])(" + NUMBER + ")\\s*(" + UNIT + ")(\\d+)?(?![a-z0-9])");
    private static final Pattern FULL_DONG = Pattern.compile("(?<![\\w.,])(\\d{1,3}(?:[.,]\\d{3}){2,}|\\d{6,})(?![\\w.,])");

    private VietnameseBudgetParser() {}

    static MarketplaceChatAdvisor.Budget parse(String input) {
        String text = ChatText.normalize(input);
        Matcher range = RANGE.matcher(text);
        if (range.find()) {
            String firstUnit = range.group(2) == null ? range.group(4) : range.group(2);
            return new MarketplaceChatAdvisor.Budget(amount(range.group(1), firstUnit), amount(range.group(3), range.group(4)), false, false);
        }
        Matcher single = SINGLE.matcher(text);
        BigDecimal value;
        int start;
        if (single.find()) {
            start = single.start();
            String unit = single.group(2);
            value = amount(single.group(1), unit);
            if (single.group(3) != null && multiplier(unit).compareTo(BigDecimal.ONE) > 0) {
                value = value.add(new BigDecimal("0." + single.group(3)).multiply(multiplier(unit)));
            } else {
                int end = single.end();
                if (single.find() && text.substring(end, single.start()).isBlank()
                    && multiplier(unit).compareTo(multiplier(single.group(2))) > 0) {
                    value = value.add(amount(single.group(1), single.group(2)));
                }
            }
        } else {
            Matcher dong = FULL_DONG.matcher(text);
            if (!ChatText.has(text, "ngan sach", "gia", "toi da", "duoi", "tren", "khong qua") || !dong.find()) return null;
            value = amount(dong.group(1), "dong");
            start = dong.start();
        }
        String prefix = text.substring(Math.max(0, start - 45), start).trim();
        if (prefix.matches(".*(?:khong duoi|it nhat|toi thieu|tu)\\s*$")) return new MarketplaceChatAdvisor.Budget(value, null, false, false);
        if (prefix.matches(".*(?:khong qua|khong vuot qua|toi da|tro xuong)\\s*$")) return new MarketplaceChatAdvisor.Budget(null, value, false, false);
        if (prefix.matches(".*(?:tren|nhieu hon|lon hon)\\s*$")) return new MarketplaceChatAdvisor.Budget(value, null, true, false);
        return new MarketplaceChatAdvisor.Budget(null, value, false, prefix.matches(".*(?:duoi|it hon|nho hon)\\s*$"));
    }

    private static BigDecimal amount(String number, String unit) {
        String cleaned = number.matches("\\d{1,3}(?:[.,]\\d{3})+")
            ? number.replaceAll("[.,]", "") : number.replace(',', '.');
        try { return new BigDecimal(cleaned).multiply(multiplier(unit)); }
        catch (NumberFormatException exception) { return BigDecimal.ZERO; }
    }

    private static BigDecimal multiplier(String unit) {
        return BigDecimal.valueOf(switch (unit) {
            case "ty", "ti" -> 1_000_000_000L;
            case "trieu", "tr", "cu", "m" -> 1_000_000L;
            case "k" -> 1_000L;
            default -> 1L;
        });
    }
}
