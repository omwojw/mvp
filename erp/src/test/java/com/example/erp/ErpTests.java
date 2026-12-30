package com.example.erp;

import static com.example.erp.ErpService.num;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.*;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:erp;DB_CLOSE_DELAY=-1;DATABASE_TO_UPPER=FALSE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;LOCK_TIMEOUT=10000")
@AutoConfigureMockMvc
class ErpTests {
    @Autowired ErpService service;
    @Autowired ErpMapper db;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    final LocalDate today = LocalDate.now();

    long newItem(long id, int stock) {
        jdbc.update("INSERT INTO item(id,code,name,spec,unit,supplier_id,cost,price,safety) VALUES(?,?,'시험','-','EA',1,1000,2000,0)", id, "T-" + id);
        if (stock > 0) service.adjust(id, stock, "시험", "시험", today);
        return id;
    }

    long sale(long item, int qty) {
        return service.create("SALE", 11L, today, List.of(new ErpService.Line(item, qty, null)), "시험", today);
    }

    void ship(long order, int qty) {
        service.process(order, List.of(new ErpService.Done(num(db.lines(order).get(0), "id"), qty)), "시험", today);
    }

    int stock(long item) {
        return (int) num(db.item(item), "onHand");
    }

    /** 모든 작업을 동시에 시작하고 성공한 개수를 센다. */
    long race(List<Runnable> jobs) throws Exception {
        var pool = Executors.newFixedThreadPool(jobs.size());
        var start = new CountDownLatch(1);
        var results = jobs.stream().map(j -> pool.submit(() -> {
            start.await();
            try {
                j.run();
                return true;
            } catch (ResponseStatusException e) {
                assertEquals(409, e.getStatusCode().value());
                return false;
            }
        })).toList();
        start.countDown();
        long ok = 0;
        for (var r : results) if (r.get(30, TimeUnit.SECONDS)) ok++;
        pool.shutdown();
        return ok;
    }

    @Test
    void 재고_10개에_30건을_동시에_출고하면_10건만_성공한다() throws Exception {
        long item = newItem(101, 10);
        var orders = IntStream.range(0, 30).mapToObj(i -> sale(item, 1)).toList();
        long ok = race(orders.stream().map(o -> (Runnable) () -> ship(o, 1)).toList());
        System.out.println("재고 10개, 동시 출고 30건 → 성공 " + ok + ", 거절 " + (30 - ok));
        assertEquals(10, ok);
        assertEquals(0, stock(item));
    }

    @Test
    void 같은_출고를_동시에_눌러도_전표는_한_장이다() throws Exception {
        long item = newItem(102, 100), order = sale(item, 5);
        assertEquals(1, race(IntStream.range(0, 10).mapToObj(i -> (Runnable) () -> ship(order, 5)).toList()));
        assertEquals(95, stock(item));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM invoice WHERE order_id=?", Integer.class, order));
    }

    @Test
    void 한_품목이라도_모자라면_재고와_전표가_모두_그대로다() {
        long a = newItem(103, 10), b = newItem(104, 1);
        long order = service.create("SALE", 11L, today, List.of(new ErpService.Line(a, 5, null), new ErpService.Line(b, 5, null)), "시험", today);
        var all = db.lines(order).stream().map(l -> new ErpService.Done(num(l, "id"), 5)).toList();
        assertThrows(ResponseStatusException.class, () -> service.process(order, all, "시험", today));
        assertEquals(10, stock(a));
        assertEquals("OPEN", db.order(order).get("status"));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM invoice WHERE order_id=?", Integer.class, order));
    }

    @Test
    void 부분_출고와_부가세() {
        long item = newItem(105, 10), order = sale(item, 8);
        ship(order, 3);
        assertEquals("PARTIAL", db.order(order).get("status"));
        assertThrows(ResponseStatusException.class, () -> ship(order, 6));
        assertThrows(ResponseStatusException.class, () -> service.cancel(order));
        ship(order, 5);
        assertEquals("DONE", db.order(order).get("status"));
        assertEquals(17600, jdbc.queryForObject("SELECT SUM(supply+vat) FROM invoice WHERE order_id=?", Long.class, order));
    }

    @Test
    void 결재_전에는_입고할_수_없다() {
        long item = newItem(106, 0);
        long order = service.create("PURCHASE", 1L, today, List.of(new ErpService.Line(item, 7, null)), "시험", today);
        assertThrows(ResponseStatusException.class, () -> ship(order, 7));
        service.decide(order, true, "관리자");
        ship(order, 7);
        assertEquals(7, stock(item));
        assertThrows(ResponseStatusException.class, () -> service.decide(order, false, "관리자"));
    }

    @Test
    void 입금은_기한이_빠른_전표부터_채운다() {
        jdbc.update("INSERT INTO partner VALUES(99,'시험처','CUSTOMER','-','-',30)");
        long item = newItem(107, 10);
        for (int d : new int[] { 0, 40 }) {
            long o = service.create("SALE", 99L, today, List.of(new ErpService.Line(item, 1, null)), "시험", today);
            service.process(o, List.of(new ErpService.Done(num(db.lines(o).get(0), "id"), 1)), "시험", today.minusDays(d));
        }
        service.pay(99L, 3000L, "시험", today);
        var left = db.unpaid(99);
        assertEquals(1, left.size());
        assertEquals(today.toString(), left.get(0).get("issuedOn"));
        assertEquals(800, num(left.get(0), "settled"));
        assertThrows(ResponseStatusException.class, () -> service.pay(99L, 1401L, "시험", today));
    }

    @Test
    void 수불부_합계는_현재고와_같다() {
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM item i WHERE on_hand <> (SELECT COALESCE(SUM(qty),0) FROM stock_move m WHERE m.item_id=i.id)", Integer.class));
    }

    MockHttpSession login(String id) throws Exception {
        return (MockHttpSession) mvc.perform(post("/api/login").contentType("application/json").content("{\"login\":\"" + id + "\",\"password\":\"demo1234\"}"))
                .andExpect(status().isOk()).andReturn().getRequest().getSession();
    }

    @Test
    void 로그인과_역할별_권한() throws Exception {
        mvc.perform(get("/api/items")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/login").contentType("application/json").content("{\"login\":\"admin\",\"password\":\"x\"}")).andExpect(status().isUnauthorized());
        long po = service.create("PURCHASE", 1L, today, List.of(new ErpService.Line(1L, 1, null)), "시험", today);
        var stock = login("stock");
        mvc.perform(get("/api/items").session(stock)).andExpect(status().isOk());
        mvc.perform(post("/api/orders/" + po + "/approve").session(stock)).andExpect(status().isForbidden());
        mvc.perform(post("/api/items/1/adjust").session(login("sales")).contentType("application/json").content("{\"qty\":1,\"reason\":\"x\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/orders/" + po + "/approve").session(login("admin"))).andExpect(status().isOk());
    }

    @Test
    void 엑셀_수식으로_시작하는_값은_막는다() {
        assertEquals("\"'=1+1\"", ApiController.cell("=1+1"));
        assertEquals("-5", ApiController.cell(-5));
    }
}
