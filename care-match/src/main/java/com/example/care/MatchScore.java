package com.example.care;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** 조건별 배점: 돌봄 경험 40, 지역 20, 일급 20, 경력 10, 평점 10. */
public final class MatchScore {
    public record Need(String region, boolean night, String gender, int budget, Set<String> skills) {}
    public record Carer(String region, boolean night, String gender, int wage, int career, double rating, Set<String> skills) {}
    public record Part(String name, int score, int max, String reason) {}
    public record Result(int total, List<Part> parts) {}

    private static final Set<Set<String>> NEAR = Set.of(Set.of("강남구", "서초구"), Set.of("강남구", "송파구"), Set.of("송파구", "강동구"),
            Set.of("마포구", "서대문구"), Set.of("마포구", "영등포구"), Set.of("서초구", "동작구"), Set.of("영등포구", "동작구"));

    private MatchScore() {}

    /** 성별과 야간은 점수가 아니라 필수 조건이다. */
    public static boolean eligible(Need n, Carer c) {
        return (n.gender() == null || n.gender().equals(c.gender())) && (!n.night() || c.night());
    }

    public static Result of(Need n, Carer c) {
        var parts = new ArrayList<Part>();
        long hit = n.skills().stream().filter(c.skills()::contains).count();
        int size = n.skills().size();
        parts.add(new Part("돌봄 경험", size == 0 ? 40 : (int) Math.round(40.0 * hit / size), 40, size == 0 ? "필요한 돌봄 없음" : size + "개 중 " + hit + "개 가능"));
        boolean same = n.region().equals(c.region()), near = !same && NEAR.contains(Set.of(n.region(), c.region()));
        parts.add(new Part("지역", same ? 20 : near ? 12 : 4, 20, same ? "같은 구" : near ? "인접한 구" : "이동 거리 있음"));
        double over = Math.max(0, (double) (c.wage() - n.budget()) / n.budget());
        parts.add(new Part("일급", (int) Math.round(20 * Math.max(0, 1 - over / 0.3)), 20, over == 0 ? "예산 안" : "예산보다 " + Math.round(over * 100) + "% 높음"));
        parts.add(new Part("경력", Math.min(10, c.career()), 10, c.career() + "년"));
        parts.add(new Part("평점", (int) Math.round(Math.max(0, Math.min(1, (c.rating() - 3) / 2)) * 10), 10, c.rating() + "점"));
        return new Result(parts.stream().mapToInt(Part::score).sum(), parts);
    }
}
