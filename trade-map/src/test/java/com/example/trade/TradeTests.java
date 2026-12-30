package com.example.trade;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class TradeTests {
    @Autowired AnalysisService service;
    @Autowired ApiController api;
    static final double LAT = 37.5446, LNG = 127.0559;

    @Test
    void 거리_계산() {
        assertEquals(111_195, AnalysisService.meters(37, 127, 38, 127), 50);
        assertEquals(0, AnalysisService.meters(LAT, LNG, LAT, LNG));
    }

    @Test
    void 반경_안의_경쟁점만_센다() {
        var r = service.analyze(LAT, LNG, 500, "카페");
        assertTrue(r.rivals() > 0);
        assertEquals(r.rivals(), r.rivalSpots().size());
        assertEquals(r.rivals(), r.byCategory().get("카페"));
        assertTrue(r.rivalSpots().stream().allMatch(p -> AnalysisService.meters(LAT, LNG, p[0], p[1]) <= 500));
        assertEquals(r.stores(), r.byCategory().values().stream().mapToInt(i -> i).sum());
    }

    @Test
    void 반경이_넓을수록_점포와_유동인구가_늘어난다() {
        var a = service.analyze(LAT, LNG, 300, "카페");
        var b = service.analyze(LAT, LNG, 1000, "카페");
        assertTrue(a.stores() < b.stores() && a.people() < b.people());
    }

    @Test
    void 점수는_항목별_가중합이다() {
        var r = service.analyze(LAT, LNG, 500, "음식점");
        assertEquals(100, r.parts().stream().mapToInt(AnalysisService.Part::weight).sum());
        assertEquals(Math.round(r.parts().stream().mapToDouble(p -> p.score() * p.weight() / 100d).sum()), r.score());
    }

    @Test
    void 데이터가_없는_곳과_잘못된_조건() {
        assertEquals(0, service.analyze(35.1, 129.0, 500, "카페").score());
        assertThrows(ResponseStatusException.class, () -> api.analysis(LAT, LNG, 99999, "카페"));
        assertThrows(ResponseStatusException.class, () -> api.analysis(Double.NaN, LNG, 500, "카페"));
    }
}
