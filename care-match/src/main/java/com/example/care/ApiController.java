package com.example.care;

import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final MatchService service;
    private final JdbcTemplate db;

    ApiController(MatchService service, JdbcTemplate db) {
        this.service = service;
        this.db = db;
    }

    @GetMapping("/requests")
    List<Map<String, Object>> requests() {
        return db.queryForList("""
                SELECT r.*, (SELECT COUNT(*) FROM offer o WHERE o.request_id=r.id) offers,
                (SELECT c.name FROM offer o JOIN caregiver c ON c.id=o.caregiver_id WHERE o.request_id=r.id AND o.status='ACCEPTED') matched FROM care_request r ORDER BY r.id DESC LIMIT 50""").stream().map(MatchService::view).toList();
    }

    @PostMapping("/requests")
    Map<String, Long> create(@RequestBody MatchService.NewRequest r) {
        return Map.of("id", service.create(r));
    }

    @GetMapping("/requests/{id}/matches")
    List<MatchService.Match> matches(@PathVariable long id) {
        return service.matches(id);
    }

    @PostMapping("/requests/{id}/offers/{caregiver}")
    void offer(@PathVariable long id, @PathVariable long caregiver) {
        service.offer(id, caregiver);
    }

    @GetMapping("/caregivers")
    List<Map<String, Object>> caregivers() {
        return db.queryForList("SELECT c.id, c.name, c.region, (SELECT COUNT(*) FROM offer o WHERE o.caregiver_id=c.id AND o.status='SENT') waiting FROM caregiver c WHERE verified ORDER BY waiting DESC, id").stream().map(MatchService::view).toList();
    }

    @GetMapping("/caregivers/{id}/offers")
    Map<String, Object> offers(@PathVariable long id) {
        return Map.of("offers", db.queryForList("""
                SELECT o.id offer_id, o.status offer_status, r.* FROM offer o JOIN care_request r ON r.id=o.request_id WHERE o.caregiver_id=? ORDER BY o.status='SENT' DESC, o.id DESC""", id).stream().map(MatchService::view).toList(),
                "days", db.queryForList("SELECT work_date FROM work_day WHERE caregiver_id=? AND work_date>=CURRENT_DATE ORDER BY 1", String.class, id));
    }

    @PostMapping("/caregivers/{id}/offers/{offer}/{answer}")
    void answer(@PathVariable long id, @PathVariable long offer, @PathVariable String answer) {
        if (!answer.equals("accept") && !answer.equals("decline")) throw MatchService.error(org.springframework.http.HttpStatus.NOT_FOUND, "없는 주소입니다.");
        if (answer.equals("accept")) service.accept(offer, id);
        else service.decline(offer, id);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> error(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message", String.valueOf(e.getReason())));
    }
}
