package com.example.trade;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final AnalysisService service;

    ApiController(AnalysisService service) {
        this.service = service;
    }

    @GetMapping("/cells")
    List<double[]> cells() {
        return service.cells();
    }

    @GetMapping("/analysis")
    AnalysisService.Report analysis(@RequestParam double lat, @RequestParam double lng, @RequestParam int radius, @RequestParam String category) {
        if (!(lat > 33 && lat < 39 && lng > 124 && lng < 132) || !List.of(300, 500, 1000).contains(radius) || !List.of(Seed.CATEGORIES).contains(category))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "분석 조건을 확인해 주세요.");
        return service.analyze(lat, lng, radius, category);
    }
}
