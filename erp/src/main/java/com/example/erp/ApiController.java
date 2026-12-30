package com.example.erp;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.context.annotation.Configuration;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@RestController
@RequestMapping("/api")
public class ApiController {
    record User(String name, String role) implements java.io.Serializable {
    }

    record Login(String login, String password) {
    }

    record NewOrder(String kind, Long partnerId, LocalDate due, List<ErpService.Line> lines) {
    }

    record Process(List<ErpService.Done> lines) {
    }

    record Adjust(Integer qty, String reason) {
    }

    record Pay(Long partnerId, Long amount) {
    }

    /** 로그인하지 않은 요청은 로그인 외의 모든 API에서 막는다. */
    @Configuration
    static class Security implements WebMvcConfigurer {
        @Override
        public void addInterceptors(InterceptorRegistry registry) {
            registry.addInterceptor(new HandlerInterceptor() {
                @Override
                public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
                    HttpSession s = req.getSession(false);
                    if (s == null || s.getAttribute("user") == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다.");
                    return true;
                }
            }).addPathPatterns("/api/**").excludePathPatterns("/api/login");
        }
    }

    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();
    private static final String NO_USER = BCRYPT.encode("no-such-user");
    private final ErpMapper db;
    private final ErpService service;

    ApiController(ErpMapper db, ErpService service) {
        this.db = db;
        this.service = service;
    }

    /** 관리자는 모든 권한을 가진다. */
    private static void allow(User u, String... roles) {
        if (!u.role().equals("ADMIN") && !List.of(roles).contains(u.role()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "이 작업을 할 권한이 없습니다.");
    }

    private static String roleOf(String kind) {
        if ("SALE".equals(kind)) return "SALES";
        if ("PURCHASE".equals(kind)) return "STOCK";
        throw ErpService.bad("주문 종류를 확인해 주세요.");
    }

    @PostMapping("/login")
    User login(@RequestBody Login l, HttpServletRequest req) {
        var u = l.login() == null ? null : db.user(l.login());
        boolean ok = BCRYPT.matches(l.password() == null ? "" : l.password(), u == null ? NO_USER : (String) u.get("hash"));
        if (u == null || !ok) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "아이디 또는 비밀번호가 맞지 않습니다.");
        var user = new User((String) u.get("name"), (String) u.get("role"));
        req.getSession(true);
        req.changeSessionId();
        req.getSession().setAttribute("user", user);
        return user;
    }

    @PostMapping("/logout")
    Map<String, Object> logout(HttpSession s) {
        s.invalidate();
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    User me(@SessionAttribute User user) {
        return user;
    }

    @GetMapping("/dashboard")
    Map<String, Object> dashboard() {
        return Map.of("monthly", db.monthly(LocalDate.now().withDayOfMonth(1).minusMonths(5)), "items", db.items(),
                "receivables", db.receivables(), "sales", db.orders("SALE").stream().filter(ApiController::pending).toList(),
                "purchases", db.orders("PURCHASE").stream().filter(ApiController::pending).toList());
    }

    private static boolean pending(Map<String, Object> o) {
        return List.of("OPEN", "PARTIAL", "REQUESTED").contains(o.get("status"));
    }

    @GetMapping("/partners")
    List<Map<String, Object>> partners() {
        return db.partners();
    }

    @GetMapping("/items")
    List<Map<String, Object>> items() {
        return db.items();
    }

    @GetMapping("/items/{id}/moves")
    List<Map<String, Object>> moves(@PathVariable long id) {
        return db.moves(id);
    }

    @PostMapping("/items/{id}/adjust")
    Map<String, Object> adjust(@PathVariable long id, @RequestBody Adjust a, @SessionAttribute User user) {
        allow(user, "STOCK");
        service.adjust(id, a.qty(), a.reason(), user.name(), LocalDate.now());
        return Map.of("ok", true);
    }

    @GetMapping("/orders")
    List<Map<String, Object>> orders(@RequestParam String kind) {
        return db.orders(kind);
    }

    @GetMapping("/orders/{id}")
    Map<String, Object> order(@PathVariable long id) {
        var o = db.order(id);
        if (o == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "주문을 찾을 수 없습니다.");
        o.put("lines", db.lines(id));
        return o;
    }

    @PostMapping("/orders")
    Map<String, Object> create(@RequestBody NewOrder o, @SessionAttribute User user) {
        allow(user, roleOf(o.kind()));
        return Map.of("id", service.create(o.kind(), o.partnerId(), o.due(), o.lines(), user.name(), LocalDate.now()));
    }

    /** 출고와 입고는 모두 창고 담당자가 처리한다. */
    @PostMapping("/orders/{id}/process")
    Map<String, Object> process(@PathVariable long id, @RequestBody Process p, @SessionAttribute User user) {
        allow(user, "STOCK");
        service.process(id, p.lines(), user.name(), LocalDate.now());
        return Map.of("ok", true);
    }

    @PostMapping("/orders/{id}/{action:approve|reject}")
    Map<String, Object> decide(@PathVariable long id, @PathVariable String action, @SessionAttribute User user) {
        allow(user);
        service.decide(id, action.equals("approve"), user.name());
        return Map.of("ok", true);
    }

    @PostMapping("/orders/{id}/cancel")
    Map<String, Object> cancel(@PathVariable long id, @SessionAttribute User user) {
        allow(user, roleOf((String) order(id).get("kind")));
        service.cancel(id);
        return Map.of("ok", true);
    }

    @GetMapping("/receivables")
    List<Map<String, Object>> receivables() {
        return db.receivables();
    }

    @GetMapping("/receivables/{partner}")
    Map<String, Object> receivable(@PathVariable long partner) {
        return Map.of("invoices", db.unpaid(partner), "payments", db.payments(partner));
    }

    @PostMapping("/payments")
    Map<String, Object> pay(@RequestBody Pay p, @SessionAttribute User user) {
        allow(user, "SALES");
        service.pay(p.partnerId(), p.amount(), user.name(), LocalDate.now());
        return Map.of("ok", true);
    }

    @GetMapping("/export/{name}")
    ResponseEntity<byte[]> export(@PathVariable String name) {
        return switch (name) {
            case "sale" -> csv("수주목록", db.orders("SALE"), "no:수주번호", "partner:거래처", "orderDate:수주일", "dueDate:납기일", "qty:수량", "done:출고", "amount:공급가액", "status:상태");
            case "purchase" -> csv("발주목록", db.orders("PURCHASE"), "no:발주번호", "partner:공급처", "orderDate:발주일", "dueDate:입고예정일", "qty:수량", "done:입고", "amount:공급가액", "status:상태");
            case "items" -> csv("재고현황", db.items(), "code:품목코드", "name:품목명", "spec:규격", "unit:단위", "onHand:현재고", "reserved:출고예정", "incoming:입고예정", "safety:안전재고");
            case "receivables" -> csv("미수금", db.receivables(), "name:거래처", "balance:미수금", "notDue:기한전", "late30:30일이내연체", "lateMore:30일초과연체");
            default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND, "없는 자료입니다.");
        };
    }

    private static final Map<String, String> STATUS = Map.of("REQUESTED", "결재 대기", "OPEN", "진행", "PARTIAL", "부분 처리", "DONE", "완료", "CANCELLED", "취소", "REJECTED", "반려");

    /** 엑셀에서 한글이 깨지지 않도록 BOM을 붙인다. */
    private static ResponseEntity<byte[]> csv(String file, List<Map<String, Object>> rows, String... columns) {
        var out = new StringBuilder("\uFEFF").append(List.of(columns).stream().map(c -> c.split(":")[1]).collect(Collectors.joining(","))).append("\r\n");
        for (var r : rows)
            out.append(List.of(columns).stream().map(c -> c.split(":")[0]).map(k -> cell(k.equals("status") ? STATUS.get(r.get(k)) : r.get(k)))
                    .collect(Collectors.joining(","))).append("\r\n");
        return ResponseEntity.ok().header("Content-Type", "text/csv; charset=UTF-8")
                .header("Content-Disposition", "attachment; filename*=UTF-8''" + java.net.URLEncoder.encode(file, StandardCharsets.UTF_8) + ".csv")
                .body(out.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** 문자열이 =, +, -, @ 로 시작하면 엑셀이 수식으로 실행하지 않게 막는다. */
    static String cell(Object v) {
        if (v == null) return "";
        if (v instanceof Number) return v.toString();
        String s = v.toString();
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return '"' + s.replace("\"", "\"\"") + '"';
    }

    @RestControllerAdvice
    static class Errors {
        @ExceptionHandler(ResponseStatusException.class)
        ResponseEntity<Map<String, String>> known(ResponseStatusException e) {
            return ResponseEntity.status(e.getStatusCode()).body(Map.of("message", String.valueOf(e.getReason())));
        }

        @ExceptionHandler(ConcurrencyFailureException.class)
        ResponseEntity<Map<String, String>> busy(ConcurrencyFailureException e) {
            return ResponseEntity.status(409).body(Map.of("message", "다른 사용자가 처리 중입니다. 잠시 후 다시 시도해 주세요."));
        }
    }
}
