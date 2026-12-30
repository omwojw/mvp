package com.example.erp;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class ErpService {
    private final ErpMapper db;

    ErpService(ErpMapper db) {
        this.db = db;
    }

    record Line(Long itemId, Integer qty, Long price) {
    }

    record Done(Long lineId, Integer qty) {
    }

    /** 수주는 바로 접수되고, 발주는 결재를 받아야 입고할 수 있다. */
    long create(String kind, Long partnerId, LocalDate due, List<Line> lines, String worker, LocalDate on) {
        boolean sale = kind.equals("SALE");
        var partner = partnerId == null ? null : db.partner(partnerId);
        if (partner == null || !partner.get("type").equals(sale ? "CUSTOMER" : "SUPPLIER")) throw bad("거래처를 선택해 주세요.");
        if (due == null || due.isBefore(on)) throw bad(sale ? "납기일을 확인해 주세요." : "입고 예정일을 확인해 주세요.");
        if (lines == null || lines.isEmpty()) throw bad("품목을 한 개 이상 넣어 주세요.");
        var order = new HashMap<String, Object>(Map.of("kind", kind, "partnerId", partnerId, "on", on, "due", due,
                "status", sale ? "OPEN" : "REQUESTED", "worker", worker));
        db.addOrder(order);
        long id = num(order, "id");
        db.setNo(id, (sale ? "SO-" : "PO-") + on.format(DateTimeFormatter.ofPattern("yyMM")) + "-" + String.format("%04d", id));
        var seen = new java.util.HashSet<Long>();
        for (var l : lines) {
            var item = l == null || l.itemId() == null ? null : db.item(l.itemId());
            if (item == null || l.qty() == null || l.qty() < 1 || l.qty() > 100_000) throw bad("품목과 수량을 확인해 주세요.");
            if (!seen.add(l.itemId())) throw bad("같은 품목이 두 번 들어 있습니다.");
            if (!sale && num(item, "supplierId") != partnerId) throw bad(item.get("name") + "은(는) 이 공급처의 품목이 아닙니다.");
            long price = l.price() != null ? l.price() : num(item, sale ? "price" : "cost");
            if (price < 0 || price > 1_000_000_000) throw bad("단가를 확인해 주세요.");
            db.addLine(id, l.itemId(), l.qty(), price);
        }
        return id;
    }

    void decide(long id, boolean approve, String approver) {
        var o = lock(id);
        if (!o.get("status").equals("REQUESTED")) throw conflict("이미 처리된 결재입니다.");
        db.setApprover(id, approver);
        db.setStatus(id, approve ? "OPEN" : "REJECTED");
    }

    void cancel(long id) {
        var o = lock(id);
        if (!List.of("OPEN", "REQUESTED").contains(o.get("status"))) throw conflict("출고나 입고가 시작된 주문은 취소할 수 없습니다.");
        db.setStatus(id, "CANCELLED");
    }

    /** 출고 또는 입고. 재고, 수불부, 매출·매입 전표가 한 트랜잭션으로 함께 바뀐다. */
    void process(long id, List<Done> request, String worker, LocalDate on) {
        var o = lock(id);
        boolean sale = o.get("kind").equals("SALE");
        if (!List.of("OPEN", "PARTIAL").contains(o.get("status"))) throw conflict("처리할 수 없는 상태입니다.");
        var amounts = new TreeMap<Long, Integer>();
        if (request != null) for (var d : request) {
            if (d == null || d.lineId() == null || d.qty() == null || d.qty() < 0) throw bad("수량을 확인해 주세요.");
            if (d.qty() > 0 && amounts.put(d.lineId(), d.qty()) != null) throw bad("같은 품목이 두 번 들어 있습니다.");
        }
        if (amounts.isEmpty()) throw bad("처리할 수량을 입력해 주세요.");
        long supply = 0;
        int count = 0;
        // lines()가 품목 번호순이라 여러 출고가 겹쳐도 항상 같은 순서로 잠근다.
        for (var l : db.lines(id)) {
            Integer qty = amounts.get(num(l, "id"));
            if (qty == null) continue;
            count++;
            if (db.addDone(num(l, "id"), qty) == 0) throw conflict(l.get("name") + "의 남은 수량보다 많습니다.");
            if (db.addStock(num(l, "itemId"), sale ? -qty : qty) == 0) throw conflict(l.get("name") + "의 재고가 부족합니다.");
            db.addMove(num(l, "itemId"), on, sale ? "OUT" : "IN", sale ? -qty : qty, (String) o.get("no"), worker);
            supply += num(l, "price") * qty;
        }
        if (count != amounts.size()) throw bad("이 주문의 품목이 아닙니다.");
        long partner = num(o, "partnerId");
        db.addInvoice(id, partner, sale ? "SALE" : "PURCHASE", on, on.plusDays(num(db.partner(partner), "terms")), supply, supply / 10);
        boolean all = db.lines(id).stream().allMatch(l -> Objects.equals(num(l, "qty"), num(l, "done")));
        db.setStatus(id, all ? "DONE" : "PARTIAL");
    }

    void adjust(long item, Integer qty, String reason, String worker, LocalDate on) {
        if (qty == null || qty == 0 || Math.abs((long) qty) > 100_000 || reason == null || reason.isBlank() || reason.length() > 100)
            throw bad("조정 수량과 사유를 입력해 주세요.");
        if (db.item(item) == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "품목을 찾을 수 없습니다.");
        if (db.addStock(item, qty) == 0) throw conflict("재고보다 많이 뺄 수 없습니다.");
        db.addMove(item, on, "ADJUST", qty, reason, worker);
    }

    /** 입금액을 기한이 빠른 전표부터 차례로 채운다. */
    void pay(Long partner, Long amount, String worker, LocalDate on) {
        if (partner == null || amount == null || amount <= 0) throw bad("입금액을 확인해 주세요.");
        var unpaid = db.unpaid(partner);
        long balance = unpaid.stream().mapToLong(v -> num(v, "total") - num(v, "settled")).sum();
        if (amount > balance) throw bad("미수금보다 큰 금액은 등록할 수 없습니다.");
        long left = amount;
        for (var v : unpaid) {
            long part = Math.min(left, num(v, "total") - num(v, "settled"));
            if (part == 0) break;
            db.settle(num(v, "id"), part);
            left -= part;
        }
        db.addPayment(partner, on, amount, worker);
    }

    private Map<String, Object> lock(long id) {
        var o = db.lockOrder(id);
        if (o == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "주문을 찾을 수 없습니다.");
        return o;
    }

    static long num(Map<String, Object> m, String k) {
        return ((Number) m.get(k)).longValue();
    }

    static ResponseStatusException bad(String m) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, m);
    }

    static ResponseStatusException conflict(String m) {
        return new ResponseStatusException(HttpStatus.CONFLICT, m);
    }
}
