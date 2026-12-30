package com.example.court;

import org.springframework.stereotype.Component;

/** PG 연동 지점. 실제 PG를 붙일 때 이 인터페이스의 구현만 교체한다. */
public interface PaymentGateway {
    String pay(String method, int amount);

    void refund(String payKey, int amount);

    /** 시연용: 실제 결제 없이 항상 승인한다. */
    @Component
    class Demo implements PaymentGateway {
        public String pay(String method, int amount) {
            return "demo_" + java.util.UUID.randomUUID().toString().substring(0, 12);
        }

        public void refund(String payKey, int amount) {
        }
    }
}
