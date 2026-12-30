package com.example.erp;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.annotations.*;

@Mapper
public interface ErpMapper {
    @Select("SELECT id, login, pw_hash AS hash, name, role FROM users WHERE login=#{login}")
    Map<String, Object> user(String login);

    @Select("SELECT id, name, type, manager, phone, terms_days AS terms FROM partner ORDER BY id")
    List<Map<String, Object>> partners();

    @Select("SELECT id, type, terms_days AS terms FROM partner WHERE id=#{id}")
    Map<String, Object> partner(long id);

    /** 가용 = 현재고 - 미출고 수주, 입고 예정 = 결재된 발주의 미입고 수량. */
    @Select("""
            SELECT i.id, i.code, i.name, i.spec, i.unit, i.cost, i.price, i.safety, i.on_hand AS onHand, i.supplier_id AS supplierId, p.name AS supplier,
              COALESCE((SELECT SUM(l.qty - l.done) FROM order_line l JOIN orders o ON o.id=l.order_id
                WHERE l.item_id=i.id AND o.kind='SALE' AND o.status IN ('OPEN','PARTIAL')), 0) AS reserved,
              COALESCE((SELECT SUM(l.qty - l.done) FROM order_line l JOIN orders o ON o.id=l.order_id
                WHERE l.item_id=i.id AND o.kind='PURCHASE' AND o.status IN ('OPEN','PARTIAL')), 0) AS incoming,
              COALESCE((SELECT SUM(l.qty) FROM order_line l JOIN orders o ON o.id=l.order_id
                WHERE l.item_id=i.id AND o.kind='PURCHASE' AND o.status='REQUESTED'), 0) AS requested
            FROM item i JOIN partner p ON p.id=i.supplier_id ORDER BY i.code""")
    List<Map<String, Object>> items();

    @Select("SELECT id, name, cost, price, on_hand AS onHand, supplier_id AS supplierId FROM item WHERE id=#{id}")
    Map<String, Object> item(long id);

    /** 결과가 음수면 갱신되지 않는다(0 반환). */
    @Update("UPDATE item SET on_hand = on_hand + #{qty} WHERE id=#{id} AND on_hand + #{qty} >= 0")
    int addStock(@Param("id") long id, @Param("qty") int qty);

    @Insert("""
            INSERT INTO stock_move(item_id, moved_on, kind, qty, balance, ref, worker)
            SELECT id, #{on}, #{kind}, #{qty}, on_hand, #{ref}, #{worker} FROM item WHERE id=#{item}""")
    void addMove(@Param("item") long item, @Param("on") LocalDate on, @Param("kind") String kind, @Param("qty") int qty,
            @Param("ref") String ref, @Param("worker") String worker);

    @Select("SELECT id, CAST(moved_on AS VARCHAR) AS movedOn, kind, qty, balance, ref, worker FROM stock_move WHERE item_id=#{id} ORDER BY id DESC LIMIT 30")
    List<Map<String, Object>> moves(long id);

    String ORDER = """
            SELECT o.id, o.no, o.kind, o.status, o.partner_id AS partnerId, p.name AS partner, CAST(o.order_date AS VARCHAR) AS orderDate,
              CAST(o.due_date AS VARCHAR) AS dueDate, o.created_by AS createdBy, o.approved_by AS approvedBy,
              SUM(l.qty * l.price) AS amount, SUM(l.qty) AS qty, SUM(l.done) AS done,
              CASE WHEN o.status IN ('OPEN','PARTIAL') AND o.due_date < CURRENT_DATE THEN TRUE ELSE FALSE END AS late
            FROM orders o JOIN partner p ON p.id=o.partner_id JOIN order_line l ON l.order_id=o.id """;

    @Select(ORDER + " WHERE o.kind=#{kind} GROUP BY o.id, p.name ORDER BY CASE o.status WHEN 'REQUESTED' THEN 0 WHEN 'PARTIAL' THEN 1 WHEN 'OPEN' THEN 1 ELSE 2 END, o.order_date DESC, o.id DESC")
    List<Map<String, Object>> orders(String kind);

    @Select(ORDER + " WHERE o.id=#{id} GROUP BY o.id, p.name")
    Map<String, Object> order(long id);

    @Select("SELECT id, no, kind, status, partner_id AS partnerId FROM orders WHERE id=#{id} FOR UPDATE")
    Map<String, Object> lockOrder(long id);

    @Select("""
            SELECT l.id, l.item_id AS itemId, i.code, i.name, i.unit, l.qty, l.done, l.price, i.on_hand AS onHand
            FROM order_line l JOIN item i ON i.id=l.item_id WHERE l.order_id=#{id} ORDER BY l.item_id""")
    List<Map<String, Object>> lines(long id);

    @Insert("INSERT INTO orders(kind, partner_id, order_date, due_date, status, created_by) VALUES(#{kind}, #{partnerId}, #{on}, #{due}, #{status}, #{worker})")
    @Options(useGeneratedKeys = true, keyProperty = "id", keyColumn = "id")
    void addOrder(Map<String, Object> order);

    @Update("UPDATE orders SET no=#{no} WHERE id=#{id}")
    void setNo(@Param("id") long id, @Param("no") String no);

    @Insert("INSERT INTO order_line(order_id, item_id, qty, price) VALUES(#{order}, #{item}, #{qty}, #{price})")
    void addLine(@Param("order") long order, @Param("item") long item, @Param("qty") int qty, @Param("price") long price);

    @Update("UPDATE order_line SET done = done + #{qty} WHERE id=#{id} AND done + #{qty} <= qty")
    int addDone(@Param("id") long id, @Param("qty") int qty);

    @Update("UPDATE orders SET status=#{status} WHERE id=#{id}")
    void setStatus(@Param("id") long id, @Param("status") String status);

    @Update("UPDATE orders SET approved_by=#{name} WHERE id=#{id}")
    void setApprover(@Param("id") long id, @Param("name") String name);

    @Insert("INSERT INTO invoice(order_id, partner_id, kind, issued_on, due_on, supply, vat) VALUES(#{order}, #{partner}, #{kind}, #{on}, #{due}, #{supply}, #{vat})")
    void addInvoice(@Param("order") long order, @Param("partner") long partner, @Param("kind") String kind, @Param("on") LocalDate on,
            @Param("due") LocalDate due, @Param("supply") long supply, @Param("vat") long vat);

    @Select("""
            SELECT v.id, o.no, v.supply + v.vat AS total, v.settled, CAST(v.issued_on AS VARCHAR) AS issuedOn, CAST(v.due_on AS VARCHAR) AS dueOn,
              GREATEST(0, DATEDIFF(DAY, v.due_on, CURRENT_DATE)) AS lateDays
            FROM invoice v JOIN orders o ON o.id=v.order_id
            WHERE v.partner_id=#{partner} AND v.kind='SALE' AND v.settled < v.supply + v.vat ORDER BY v.due_on, v.id FOR UPDATE""")
    List<Map<String, Object>> unpaid(long partner);

    @Update("UPDATE invoice SET settled = settled + #{amount} WHERE id=#{id}")
    void settle(@Param("id") long id, @Param("amount") long amount);

    @Insert("INSERT INTO payment(partner_id, paid_on, amount, worker) VALUES(#{partner}, #{on}, #{amount}, #{worker})")
    void addPayment(@Param("partner") long partner, @Param("on") LocalDate on, @Param("amount") long amount, @Param("worker") String worker);

    @Select("""
            SELECT p.id, p.name, p.manager, p.phone, p.terms_days AS terms,
              COALESCE(SUM(v.supply + v.vat - v.settled), 0) AS balance,
              COALESCE(SUM(CASE WHEN v.due_on >= CURRENT_DATE THEN v.supply + v.vat - v.settled END), 0) AS notDue,
              COALESCE(SUM(CASE WHEN v.due_on < CURRENT_DATE AND v.due_on >= DATEADD(DAY, -30, CURRENT_DATE) THEN v.supply + v.vat - v.settled END), 0) AS late30,
              COALESCE(SUM(CASE WHEN v.due_on < DATEADD(DAY, -30, CURRENT_DATE) THEN v.supply + v.vat - v.settled END), 0) AS lateMore
            FROM partner p LEFT JOIN invoice v ON v.partner_id=p.id AND v.kind='SALE' WHERE p.type='CUSTOMER' GROUP BY p.id ORDER BY balance DESC""")
    List<Map<String, Object>> receivables();

    @Select("SELECT id, CAST(paid_on AS VARCHAR) AS paidOn, amount, worker FROM payment WHERE partner_id=#{partner} ORDER BY paid_on DESC, id DESC LIMIT 5")
    List<Map<String, Object>> payments(long partner);

    @Select("""
            SELECT FORMATDATETIME(issued_on, 'yyyy-MM') AS ym, SUM(CASE WHEN kind='SALE' THEN supply ELSE 0 END) AS sale,
              SUM(CASE WHEN kind='PURCHASE' THEN supply ELSE 0 END) AS purchase
            FROM invoice WHERE issued_on >= #{from} GROUP BY FORMATDATETIME(issued_on, 'yyyy-MM') ORDER BY ym""")
    List<Map<String, Object>> monthly(LocalDate from);
}
