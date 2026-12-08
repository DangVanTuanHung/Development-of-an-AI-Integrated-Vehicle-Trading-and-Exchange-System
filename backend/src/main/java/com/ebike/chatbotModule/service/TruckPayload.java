package com.ebike.chatbotModule.service;

import com.ebike.marketplaceModule.dto.ListingResponse;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class TruckPayload {
    private static final String WEIGHT = "(\\d+(?:[.,]\\d+)*)\\s*(kg|ki lo gam|tan)(?![a-z0-9])";
    private static final Pattern WEIGHTS = Pattern.compile("(?<![a-z0-9.,])" + WEIGHT);
    private static final Pattern DECLARATION = Pattern.compile(
        "\\b(?:tai trong(?: (?:hang hoa|hang chuyen cho|cho phep|thiet ke))*"
        + "|khoi luong hang(?: hoa)? chuyen cho(?: cho phep)?)\\s*(?:la\\s*|[:=]\\s*)?" + WEIGHT);
    private static final BigDecimal TRUCK_HINT_KG = BigDecimal.valueOf(500);

    private TruckPayload() {}

    static BigDecimal requestedKg(String text) {
        if (!Pattern.compile("\\b(?:cho|hang nang|van chuyen|tai trong|xe tai|xe ben)\\b").matcher(text).find()) return null;
        Matcher match = WEIGHTS.matcher(text);
        return match.find() ? kg(match) : null;
    }

    static boolean suggestsTruck(String text, BigDecimal requestedKg) {
        return (requestedKg != null && requestedKg.compareTo(TRUCK_HINT_KG) >= 0)
            || Pattern.compile("\\b(?:cho hang nang|van chuyen hang nang|cho hang hoa nang)\\b").matcher(text).find();
    }

    static String withoutWeights(String text) {
        return WEIGHTS.matcher(text).replaceAll(" ");
    }

    static BigDecimal declaredKg(ListingResponse item) {
        String text = MarketplaceChatAdvisor.normalize(item.description()) + "; " + MarketplaceChatAdvisor.normalize(item.title());
        Matcher match = DECLARATION.matcher(text);
        BigDecimal capacity = null;
        while (match.find()) {
            BigDecimal declared = kg(match);
            if (declared != null) capacity = capacity == null ? declared : capacity.min(declared);
        }
        return capacity;
    }

    static String label(BigDecimal kg) {
        return NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN")).format(kg) + " kg";
    }

    private static BigDecimal kg(Matcher match) {
        String number = match.group(1);
        boolean tons = "tan".equals(match.group(2));
        if (!tons && number.matches("\\d{1,3}(?:[.,]\\d{3})+")) number = number.replaceAll("[.,]", "");
        else number = number.replace(',', '.');
        try {
            BigDecimal value = new BigDecimal(number);
            return value.signum() <= 0 ? null : tons ? value.movePointRight(3) : value;
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
