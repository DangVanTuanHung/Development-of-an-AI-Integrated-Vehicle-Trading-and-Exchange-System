package com.ebike.chatbotModule.service;

import java.util.regex.Pattern;

final class ChatbotScope {
    static final String REFUSAL = "Mình là ChatBox AI MOTIONX. Mình chỉ trả lời các câu hỏi về phương tiện và các chức năng trên MOTIONX.";

    private static final Pattern VEHICLE = phrases(
        "xe|o to|oto|phuong tien|xe co|motorbike|motorcycle|scooter|bicycle|car|truck|phu tung"
        + "|tay ga|xe so|dong co|hop so|ac quy|phanh abs|ly hop|lop xe|dung tich xy lanh|tieu hao nhien lieu"
        + "|tai trong|cho hang nang|tram sac|pin lfp|pin lithium|tam hoat dong"
        + "|honda|yamaha|vinfast|toyota|mazda|hyundai|kia|suzuki|thaco|isuzu|ford|mercedes|bmw|tesla|byd|dat bike"
        + "|air blade|vision|lead 125|exciter|evo ?\\d+|vf ?\\d+|weaver|santa fe|corolla|yadea|vespa"
    );
    private static final Pattern WEBSITE = phrases(
        "motionx|marketplace|dang tin|tin dang|kiem duyet|tim tin xe|dat lich xem|lich hen xem"
        + "|nguoi ban|nguoi mua|de nghi dat coc|bao cao tin|trang tin|tin cua toi|luu tin|danh sach yeu thich"
        + "|dang nhap|dang ky tai khoan|ho so ca nhan|doi mat khau|thong bao giao dich"
    );
    private static final Pattern ADVICE = phrases(
        "(?:tu van|goi y|tim|can mua|chon).{0,55}(?:di lam|di hoc|cho hang|di chuyen|chay giao hang)"
        + "|(?:di lam|di hoc|di chuyen).{0,55}(?:\\d+\\s*km|ngan sach|\\d+\\s*trieu)"
    );
    // Some broad words such as "xe", "pin", "hotline" or "tư vấn" occur in unrelated requests.
    private static final Pattern UNRELATED = phrases(
        "tong thong|thu tuong|bau cu|chinh tri|thu do|quoc ky|thoi tiet|du bao mua|bong da|world cup|doi bong"
        + "|giai toan|giai phuong trinh|viet tho|lam tho|ke chuyen cuoi|viet code|lap trinh"
        + "|nau an|cong thuc nau|don thuoc|chung khoan|tien ao|pin dien thoai|dang nhap facebook|doi mat khau gmail|xe giay|xe vai"
    );
    private static final Pattern LISTING_FOLLOWUP = Pattern.compile(
        "^(?:cho (?:toi|minh|em) (?:xem|biet) )?(?:gia bao nhieu|bao nhieu tien|bao nhieu|con khong|o dau"
        + "|di duoc bao xa|hinh anh|anh them|thong so|chi tiet|vi sao|tai sao|ly do|pin con tot khong|sac mat bao lau"
        + "|(?:co )?(?:mau nao )?(?:re hon|gia thap hon)(?: khong)?"
        + "|(?:ngan sach )?(?:(?:duoi|toi da|khong qua|tam|khoang) )?[0-9][0-9.,]* ?(?:trieu|ty|tr|vnd|dong)"
        + "|(?:mau|chiec|tin|cai) (?:thu )?(?:dau tien|dau|nhat|mot|hai|ba|[1-9]))[?!. ]*$"
    );

    private ChatbotScope() {}

    static boolean clearlyUnrelated(String text) {
        return UNRELATED.matcher(text).find();
    }

    static boolean hasTopic(String text) {
        return hasVehicleTopic(text) || WEBSITE.matcher(text).find();
    }

    static boolean hasVehicleTopic(String text) {
        return VEHICLE.matcher(text).find() || ADVICE.matcher(text).find();
    }

    static boolean isWebsiteHelpQuestion(String text) {
        boolean asksForHelp = ChatText.has(text, "huong dan", "lam sao", "o dau", "cach", "ho tro", "co chuc nang",
            "xu ly", "khong thay", "bi loi", "bao loi", "khong duoc", "khong phan hoi", "chua phan hoi", "khong tra loi", "khong gui duoc");
        boolean aboutFeature = ChatText.has(text, "tin nhan", "tai khoan", "dang nhap", "kiem duyet", "thong bao",
            "giao dich", "dat coc", "thanh toan", "lich hen", "lich xem xe", "yeu thich", "bao cao tin", "ho so");
        boolean onMotionx = ChatText.has(text, "motionx", "trang web nay", "website nay", "nen tang nay");
        return asksForHelp && (aboutFeature || onMotionx && !hasVehicleTopic(text));
    }

    static boolean isListingFollowUp(String text) {
        return LISTING_FOLLOWUP.matcher(text).matches();
    }

    private static Pattern phrases(String alternatives) {
        return Pattern.compile("(?<![a-z0-9])(?:" + alternatives + ")(?![a-z0-9])");
    }
}
