package com.ebike.chatbotModule.service;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Locale;
import java.util.regex.Pattern;

final class ChatText {
    private ChatText() {}

    static String normalize(String value) {
        return value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replace('đ', 'd')
            .replaceAll("[–—]", "-").replaceAll("\\s+", " ").trim();
    }

    static boolean has(String text, String... phrases) {
        return Arrays.stream(phrases).anyMatch(phrase -> Pattern.compile(
            "(?<![a-z0-9])" + Pattern.quote(phrase) + "(?![a-z0-9])").matcher(text).find());
    }
}
